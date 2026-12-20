import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVoiceStore } from './voiceStore';

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

// voiceActions is pulled into the store's import graph by useWebSocket /
// useLiveKit; provide the named exports they touch plus a spy for the AFK
// resume call under test.
const { resumeAfkMedia } = vi.hoisted(() => ({ resumeAfkMedia: vi.fn() }));

vi.mock('../utils/voiceActions', () => ({
  resumeAfkMedia,
  turnCameraOnInDmCall: vi.fn(),
  queueCameraUpdate: vi.fn(),
  stopCamera: vi.fn(),
  CAMERA_TRACK_NAME: 'camera',
}));

beforeEach(() => {
  resumeAfkMedia.mockClear();
});

afterEach(() => {
  localStorage.removeItem('backspace-voice-settings');
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
});

function enterAfk(): void {
  useVoiceStore.setState({ currentVoiceChannelId: 'voice' });
  useVoiceStore.getState().toggleAfk();
}

describe('AFK-exit media resume', () => {
  it.each([
    ['clearing the channel', () => useVoiceStore.getState().setCurrentVoiceChannel(null)],
    ['leaving voice', () => useVoiceStore.getState().leaveVoice()],
    ['force disconnect', () => useVoiceStore.getState().handleForceDisconnect()],
    ['resetting the session', () => useVoiceStore.getState().resetSession()],
  ])('restores audio intent without resuming media when %s', (_label, disconnect) => {
    useVoiceStore.getState().setMuted(true);
    enterAfk();
    disconnect();
    expect(useVoiceStore.getState()).toMatchObject({
      currentVoiceChannelId: null,
      afkPreviousAudio: null,
      isMuted: true,
      isDeafened: false,
    });
    expect(resumeAfkMedia).not.toHaveBeenCalled();
  });

  it('resumes paused media when setMuted(false) exits AFK', () => {
    enterAfk();
    expect(useVoiceStore.getState().afkPreviousAudio).not.toBeNull();

    useVoiceStore.getState().setMuted(false);
    expect(useVoiceStore.getState().afkPreviousAudio).toBeNull();
    expect(resumeAfkMedia).toHaveBeenCalledTimes(1);
  });

  it('does not resume when setMuted(true) only records the mute inside AFK', () => {
    enterAfk();
    useVoiceStore.getState().setMuted(true);
    expect(useVoiceStore.getState().afkPreviousAudio).not.toBeNull();
    expect(resumeAfkMedia).not.toHaveBeenCalled();
  });

  it('resumes when toggleMic unmuting while deafened exits AFK', () => {
    enterAfk();
    useVoiceStore.getState().toggleMic();
    expect(useVoiceStore.getState().afkPreviousAudio).toBeNull();
    expect(resumeAfkMedia).toHaveBeenCalledTimes(1);
  });

  it('does not resume when toggleMic only re-mutes inside AFK', () => {
    // Inside AFK with isDeafened false, a mute→unmute toggle keeps AFK active
    // (the store only clears it on the un-deafen branch), so no exit fires.
    useVoiceStore.setState({
      currentVoiceChannelId: 'voice',
      afkPreviousAudio: { isMuted: false, isDeafened: false },
      isMuted: true,
      isDeafened: false,
    });
    useVoiceStore.getState().toggleMic();
    expect(useVoiceStore.getState().afkPreviousAudio).not.toBeNull();
    expect(resumeAfkMedia).not.toHaveBeenCalled();
  });

  it('resumes when toggleDeafen undeafening exits AFK', () => {
    enterAfk();
    useVoiceStore.getState().toggleDeafen();
    expect(useVoiceStore.getState().afkPreviousAudio).toBeNull();
    expect(resumeAfkMedia).toHaveBeenCalledTimes(1);
  });

  it('does not resume when toggleDeafen is a no-op outside AFK', () => {
    useVoiceStore.setState({ currentVoiceChannelId: 'voice' });
    useVoiceStore.getState().toggleDeafen();
    useVoiceStore.getState().toggleDeafen();
    expect(resumeAfkMedia).not.toHaveBeenCalled();
  });

  it('resumes once per toggleAfk exit, not when entering AFK', () => {
    enterAfk();
    expect(resumeAfkMedia).not.toHaveBeenCalled();
    useVoiceStore.getState().toggleAfk();
    expect(resumeAfkMedia).toHaveBeenCalledTimes(1);
    // Re-enter and exit again.
    useVoiceStore.setState({ afkPreviousAudio: { isMuted: true, isDeafened: true } });
    useVoiceStore.getState().toggleAfk();
    expect(resumeAfkMedia).toHaveBeenCalledTimes(2);
  });

  it('does not resume on record-only paths', () => {
    expect(resumeAfkMedia).not.toHaveBeenCalled();
    // No AFK state: toggling mute/deafen is a plain toggle.
    useVoiceStore.setState({ currentVoiceChannelId: 'voice' });
    useVoiceStore.getState().toggleMic();
    useVoiceStore.getState().toggleDeafen();
    expect(resumeAfkMedia).not.toHaveBeenCalled();
  });
});
