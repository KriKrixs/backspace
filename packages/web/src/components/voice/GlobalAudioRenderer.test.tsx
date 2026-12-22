import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GlobalAudioRenderer } from './GlobalAudioRenderer';
import { useVoiceStore } from '../../stores/voiceStore';
import type { ParticipantInfo } from '../../hooks/useLiveKit';

interface PlayerArgs {
  track: MediaStreamTrack | null;
  volume: number;
  muted: boolean;
  bus?: 'voice' | 'stream';
}

const mocks = vi.hoisted(() => ({
  useAudioTrackPlayer: vi.fn(() => () => {}),
}));

vi.mock('../../hooks/useAudioTrackPlayer', () => ({
  useAudioTrackPlayer: mocks.useAudioTrackPlayer,
}));

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

vi.mock('../../stores/spaceStore', () => {
  const useSpaceStore = Object.assign(
    (selector: (state: { channelToSpaceMap: Map<string, string> }) => unknown) =>
      selector({ channelToSpaceMap: new Map() }),
    { getState: () => ({ channelToSpaceMap: new Map() }) },
  );
  return {
    useSpaceStore,
    getChannelOrigin: () => '',
    getMyUserIdForOrigin: () => 'me',
  };
});

const STORAGE_KEY = 'backspace-voice-settings';
const fakeTrack = {} as unknown as MediaStreamTrack;

function participant(overrides: Partial<ParticipantInfo>): ParticipantInfo {
  return {
    identity: 'remote-1',
    userId: 'remote-user',
    username: 'Remote',
    homeUserId: null,
    isMuted: false,
    isDeafened: false,
    isCameraOn: false,
    isScreenSharing: true,
    isLocal: false,
    audioTrack: null,
    videoTrack: null,
    screenTrack: null,
    screenAudioTrack: null,
    lkVideoTrack: null,
    lkScreenTrack: null,
    cachedUser: null,
    ...overrides,
  };
}

function playerCallFor(bus: 'voice' | 'stream'): PlayerArgs | undefined {
  return mocks.useAudioTrackPlayer.mock.calls.find((call) => call[0].bus === bus)?.[0];
}

beforeEach(() => {
  localStorage.removeItem(STORAGE_KEY);
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(STORAGE_KEY);
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
});

describe('GlobalAudioRenderer stream volume', () => {
  it('keeps streams at the stored output volume when no streamOutputVolume was ever saved', async () => {
    const version = useVoiceStore.persist.getOptions().version;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { outputVolume: 20 }, version }),
    );

    await useVoiceStore.persist.rehydrate();
    expect(useVoiceStore.getState().streamOutputVolume).toBe(100);

    useVoiceStore.setState({
      participants: [participant({ screenAudioTrack: fakeTrack })],
      watchingStreams: new Set(['remote-user']),
    });
    render(<GlobalAudioRenderer />);

    expect(playerCallFor('stream')?.volume).toBeCloseTo(0.2);
  });

  it('multiplies the global output volume by the stream volume for screen-share tracks', () => {
    useVoiceStore.setState({
      outputVolume: 20,
      streamOutputVolume: 50,
      participants: [participant({ audioTrack: fakeTrack, screenAudioTrack: fakeTrack })],
      watchingStreams: new Set(['remote-user']),
    });
    render(<GlobalAudioRenderer />);

    expect(playerCallFor('voice')?.volume).toBeCloseTo(0.2);
    expect(playerCallFor('stream')?.volume).toBeCloseTo(0.1);
  });

  it('still applies the per-stream volume on top of the global multiplier', () => {
    useVoiceStore.setState({
      outputVolume: 20,
      streamOutputVolume: 100,
      streamVolumes: new Map([['remote-user', 50]]),
      participants: [participant({ screenAudioTrack: fakeTrack })],
      watchingStreams: new Set(['remote-user']),
    });
    render(<GlobalAudioRenderer />);

    expect(playerCallFor('stream')?.volume).toBeCloseTo(0.1);
  });
});
