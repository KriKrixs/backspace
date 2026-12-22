import { afterEach, describe, expect, it, vi } from 'vitest';
import { useVoiceStore } from './voiceStore';
import { STREAM_OUTPUT_FOLLOW_VOICE } from '../utils/outputDeviceIds';

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

const STORAGE_KEY = 'backspace-voice-settings';

afterEach(() => {
  localStorage.removeItem(STORAGE_KEY);
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
});

function storedState(): Record<string, unknown> {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) throw new Error('voice settings were not persisted');
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || parsed === null || !('state' in parsed)) {
    throw new Error('unexpected persisted shape');
  }
  return (parsed as { state: Record<string, unknown> }).state;
}

describe('voiceStore stream output device', () => {
  it('defaults to following the voice output device', () => {
    expect(useVoiceStore.getInitialState().streamOutputDeviceId).toBe(STREAM_OUTPUT_FOLLOW_VOICE);
  });

  it('resets to following the voice output device', () => {
    useVoiceStore.getState().setStreamOutputDevice('stream-speakers');
    useVoiceStore.getState().reset();
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe(STREAM_OUTPUT_FOLLOW_VOICE);
  });

  it('persists the stream output device independently of the voice output device', () => {
    useVoiceStore.getState().setOutputDevice('voice-speakers');
    useVoiceStore.getState().setStreamOutputDevice('stream-speakers');

    expect(useVoiceStore.getState().outputDeviceId).toBe('voice-speakers');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe('stream-speakers');
    expect(storedState().outputDeviceId).toBe('voice-speakers');
    expect(storedState().streamOutputDeviceId).toBe('stream-speakers');
  });

  it('falls back to following the voice output when a stored state predates the key', async () => {
    const version = useVoiceStore.persist.getOptions().version;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { outputDeviceId: 'voice-speakers' }, version }),
    );

    await useVoiceStore.persist.rehydrate();

    expect(useVoiceStore.getState().outputDeviceId).toBe('voice-speakers');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe(STREAM_OUTPUT_FOLLOW_VOICE);
  });

  it('prunes a stale stream output device without touching the voice one', async () => {
    useVoiceStore.setState({ outputDeviceId: 'voice-speakers', streamOutputDeviceId: 'gone' });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'audiooutput', deviceId: 'voice-speakers' },
        ]),
      },
    });

    await useVoiceStore.getState().pruneStaleDevices();

    expect(useVoiceStore.getState().outputDeviceId).toBe('voice-speakers');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe(STREAM_OUTPUT_FOLLOW_VOICE);
    vi.unstubAllGlobals();
  });

  it('keeps following the voice output when pruning, even if the voice device is gone', async () => {
    useVoiceStore.setState({ outputDeviceId: 'gone', streamOutputDeviceId: STREAM_OUTPUT_FOLLOW_VOICE });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'audiooutput', deviceId: 'other-speakers' },
        ]),
      },
    });

    await useVoiceStore.getState().pruneStaleDevices();

    expect(useVoiceStore.getState().outputDeviceId).toBe('default');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe(STREAM_OUTPUT_FOLLOW_VOICE);
    vi.unstubAllGlobals();
  });

  it('defaults the stream output volume to 100 and persists it independently', () => {
    expect(useVoiceStore.getInitialState().streamOutputVolume).toBe(100);

    useVoiceStore.getState().setOutputVolume(150);
    useVoiceStore.getState().setStreamOutputVolume(60);

    expect(useVoiceStore.getState().outputVolume).toBe(150);
    expect(useVoiceStore.getState().streamOutputVolume).toBe(60);
    expect(storedState().outputVolume).toBe(150);
    expect(storedState().streamOutputVolume).toBe(60);
  });

  it('resets the stream output volume to 100', () => {
    useVoiceStore.getState().setStreamOutputVolume(60);
    useVoiceStore.getState().reset();
    expect(useVoiceStore.getState().streamOutputVolume).toBe(100);
  });

  it('keeps an explicit system default when pruning', async () => {
    useVoiceStore.setState({ outputDeviceId: 'voice-speakers', streamOutputDeviceId: 'default' });
    vi.stubGlobal('navigator', {
      mediaDevices: {
        enumerateDevices: vi.fn().mockResolvedValue([
          { kind: 'audiooutput', deviceId: 'voice-speakers' },
        ]),
      },
    });

    await useVoiceStore.getState().pruneStaleDevices();

    expect(useVoiceStore.getState().streamOutputDeviceId).toBe('default');
    vi.unstubAllGlobals();
  });
});
