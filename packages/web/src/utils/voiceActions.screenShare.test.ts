import { Track } from 'livekit-client';
import { describe, it, expect, beforeEach, vi } from 'vitest';

// Stub heavy / side-effectful imports pulled in transitively by utils/voice.
vi.mock('../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));
vi.mock('../hooks/useWebSocket', () => ({
  wsSend: vi.fn(),
}));
vi.mock('../stores/instanceStore', async () => {
  const { create } = await import('zustand');
  const store = create<{ instances: unknown[] }>()(() => ({ instances: [] }));
  return { useInstanceStore: store };
});
const room = { localParticipant: { getTrackPublication: vi.fn() } };
vi.mock('../hooks/useLiveKit', () => ({
  getActiveRoom: vi.fn(() => room),
  handleScreenSharePauseAction: vi.fn(async () => {}),
}));
vi.mock('./voice', () => ({
  broadcastVoiceStatus: vi.fn(),
  broadcastDeafenViaLiveKit: vi.fn(),
}));
vi.mock('./screenShare', () => ({
  CAMERA_PRESET: { resolution: { width: 1280, height: 720 }, encoding: { maxBitrate: 1, maxFramerate: 30 }, codec: 'h264' },
  stopScreenShare: vi.fn(async () => {}),
}));

import { CAMERA_TRACK_NAME, handleAfkAction, handleCameraPauseAction, handleDeafenAction, handleMuteAction, handleScreenShareAction } from './voiceActions';
import { stopScreenShare } from './screenShare';
import { broadcastVoiceStatus } from './voice';
import { getActiveRoom, handleScreenSharePauseAction } from '../hooks/useLiveKit';
import { useVoiceStore } from '../stores/voiceStore';
import { useScreenShareSetupStore } from '../stores/screenShareSetupStore';

describe('handleScreenShareAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getActiveRoom).mockReturnValue(room as never);
    useVoiceStore.setState({ isScreenSharing: false });
    useScreenShareSetupStore.setState({ isOpen: false });
  });

  it('opens the setup screen instead of capturing when idle', async () => {
    await handleScreenShareAction();
    expect(useScreenShareSetupStore.getState().isOpen).toBe(true);
    expect(stopScreenShare).not.toHaveBeenCalled();
    expect(broadcastVoiceStatus).not.toHaveBeenCalled();
  });

  it('delegates the stop when live, leaving the broadcast to stopScreenShare', async () => {
    useVoiceStore.setState({ isScreenSharing: true });
    await handleScreenShareAction();
    expect(stopScreenShare).toHaveBeenCalledWith(room);
    expect(useScreenShareSetupStore.getState().isOpen).toBe(false);
    // stopScreenShare owns the voice_status broadcast so that every stop path
    // gets it, not just this one; see screenShare.stopPaths.test.ts.
    expect(broadcastVoiceStatus).not.toHaveBeenCalled();
  });

  it('does nothing without a room', async () => {
    vi.mocked(getActiveRoom).mockReturnValue(null);
    await handleScreenShareAction();
    expect(useScreenShareSetupStore.getState().isOpen).toBe(false);
    expect(stopScreenShare).not.toHaveBeenCalled();
  });
});

describe('handleAfkAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    room.localParticipant.getTrackPublication.mockReset();
    vi.mocked(getActiveRoom).mockReturnValue(room as never);
    useVoiceStore.setState({
      ...useVoiceStore.getInitialState(),
      currentVoiceChannelId: 'voice-channel',
    });
  });

  it('restores audio and resumes only the media paused through the AFK button', async () => {
    const camera = {
      trackName: CAMERA_TRACK_NAME,
      track: {},
      isMuted: false,
      mute: vi.fn(async () => { camera.isMuted = true; }),
      unmute: vi.fn(async () => { camera.isMuted = false; }),
    };
    const screen = { isMuted: false, track: { mediaStreamTrack: {} } };
    room.localParticipant.getTrackPublication.mockImplementation(
      (source) => source === Track.Source.Camera ? camera : screen,
    );
    useVoiceStore.setState({ isMuted: true, isCameraOn: true, isScreenSharing: true });

    await handleAfkAction();

    expect(useVoiceStore.getState()).toMatchObject({
      afkPreviousAudio: { isMuted: true, isDeafened: false },
      isMuted: true,
      isDeafened: true,
      isCameraOn: true,
      isScreenSharing: true,
    });
    expect(camera.mute).toHaveBeenCalledOnce();
    expect(handleScreenSharePauseAction).toHaveBeenCalledExactlyOnceWith(true);
    await handleCameraPauseAction(false);
    expect(camera.unmute).not.toHaveBeenCalled();

    await handleAfkAction();

    expect(useVoiceStore.getState()).toMatchObject({ afkPreviousAudio: null, isMuted: true, isDeafened: false });
    expect(camera.unmute).toHaveBeenCalledOnce();
    expect(handleScreenSharePauseAction).toHaveBeenCalledTimes(2);
    expect(handleScreenSharePauseAction).toHaveBeenLastCalledWith(false);
    expect(broadcastVoiceStatus).toHaveBeenCalledTimes(2);
  });

  it('restores the camera if AFK is turned off before its pause finishes', async () => {
    let finishPause!: () => void;
    const camera = {
      trackName: CAMERA_TRACK_NAME,
      track: {},
      isMuted: false,
      mute: vi.fn(() => new Promise<void>((resolve) => {
        finishPause = () => {
          camera.isMuted = true;
          resolve();
        };
      })),
      unmute: vi.fn(async () => { camera.isMuted = false; }),
    };
    room.localParticipant.getTrackPublication.mockImplementation(
      (source) => source === Track.Source.Camera ? camera : undefined,
    );
    useVoiceStore.setState({ isCameraOn: true });

    const enter = handleAfkAction();
    const leave = handleAfkAction();
    expect(camera.unmute).not.toHaveBeenCalled();

    finishPause();
    await Promise.all([enter, leave]);

    expect(camera.isMuted).toBe(false);
    expect(camera.unmute).toHaveBeenCalledOnce();
  });

  it('leaves already paused media paused after AFK', async () => {
    const camera = { trackName: CAMERA_TRACK_NAME, track: {}, isMuted: true, unmute: vi.fn() };
    const screen = { isMuted: true, track: { mediaStreamTrack: {} } };
    room.localParticipant.getTrackPublication.mockImplementation(
      (source) => source === Track.Source.Camera ? camera : screen,
    );
    useVoiceStore.setState({ isCameraOn: true, isScreenSharing: true });

    await handleAfkAction();
    await handleAfkAction();

    expect(camera.unmute).not.toHaveBeenCalled();
    expect(handleScreenSharePauseAction).not.toHaveBeenCalledWith(false);
  });

  it('does not resume a removed camera or a different screen capture', async () => {
    const camera = { trackName: CAMERA_TRACK_NAME, track: {}, isMuted: false, mute: vi.fn(), unmute: vi.fn() };
    const screen = { isMuted: false, track: { mediaStreamTrack: {} } };
    room.localParticipant.getTrackPublication.mockImplementation(
      (source) => source === Track.Source.Camera ? camera : screen,
    );
    useVoiceStore.setState({ isCameraOn: true, isScreenSharing: true });
    await handleAfkAction();

    room.localParticipant.getTrackPublication.mockImplementation(
      (source) => source === Track.Source.Camera ? undefined : { ...screen, track: { mediaStreamTrack: {} } },
    );
    await handleAfkAction();

    expect(camera.unmute).not.toHaveBeenCalled();
    expect(handleScreenSharePauseAction).not.toHaveBeenCalledWith(false);
  });

  it.each([
    ['unmuting', () => handleMuteAction(false, false)],
    ['undeafening', () => handleDeafenAction(false)],
  ])('clears AFK when %s', async (_label, unmute) => {
    await handleAfkAction();
    unmute();
    expect(useVoiceStore.getState()).toMatchObject({ afkPreviousAudio: null, isMuted: false, isDeafened: false });
  });

  it('clears AFK and restores audio intent on leaving the voice channel', async () => {
    await handleAfkAction();
    useVoiceStore.getState().leaveVoice();
    expect(useVoiceStore.getState()).toMatchObject({ currentVoiceChannelId: null, afkPreviousAudio: null, isMuted: false, isDeafened: false });
  });
});
