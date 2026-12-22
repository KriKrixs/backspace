import { afterEach, describe, expect, it, vi } from 'vitest';
import { useVoiceStore } from './voiceStore';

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
  it('defaults to the system default', () => {
    expect(useVoiceStore.getInitialState().streamOutputDeviceId).toBe('default');
  });

  it('persists the stream output device independently of the voice output device', () => {
    useVoiceStore.getState().setOutputDevice('voice-speakers');
    useVoiceStore.getState().setStreamOutputDevice('stream-speakers');

    expect(useVoiceStore.getState().outputDeviceId).toBe('voice-speakers');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe('stream-speakers');
    expect(storedState().outputDeviceId).toBe('voice-speakers');
    expect(storedState().streamOutputDeviceId).toBe('stream-speakers');
  });

  it('keeps the default when a stored state predates the key', async () => {
    const version = useVoiceStore.persist.getOptions().version;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { outputDeviceId: 'voice-speakers' }, version }),
    );

    await useVoiceStore.persist.rehydrate();

    expect(useVoiceStore.getState().outputDeviceId).toBe('voice-speakers');
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe('default');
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
    expect(useVoiceStore.getState().streamOutputDeviceId).toBe('default');
    vi.unstubAllGlobals();
  });
});
