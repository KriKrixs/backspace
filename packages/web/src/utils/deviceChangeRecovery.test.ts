import { describe, expect, it, vi } from 'vitest';
import { reacquireLiveStream, type DeviceChangeRecoveryAudio } from './deviceChangeRecovery';
import { STREAM_OUTPUT_FOLLOW_VOICE } from './outputDeviceIds';

function makeAudio(overrides: Partial<DeviceChangeRecoveryAudio> = {}): DeviceChangeRecoveryAudio {
  return {
    hasActiveStream: vi.fn(() => false),
    setInputDevice: vi.fn().mockResolvedValue(null),
    setOutputDevice: vi.fn().mockResolvedValue(undefined),
    setStreamOutputDevice: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('reacquireLiveStream', () => {
  it('re-applies both sinks with their persisted ids, including concrete ids', async () => {
    const am = makeAudio();

    await reacquireLiveStream(am, {
      inputDeviceId: 'mic-1',
      outputDeviceId: 'voice-speakers',
      streamOutputDeviceId: 'stream-speakers',
    });

    expect(am.setOutputDevice).toHaveBeenCalledWith('voice-speakers');
    expect(am.setStreamOutputDevice).toHaveBeenCalledWith('stream-speakers');
    // Concrete input stays bound correctly — no re-acquire.
    expect(am.setInputDevice).not.toHaveBeenCalled();
  });

  it('passes the follow-voice sentinel through unchanged', async () => {
    const am = makeAudio();

    await reacquireLiveStream(am, {
      inputDeviceId: 'mic-1',
      outputDeviceId: 'voice-speakers',
      streamOutputDeviceId: STREAM_OUTPUT_FOLLOW_VOICE,
    });

    // AudioManager resolves the sentinel against the voice output at apply
    // time; the recovery pass must not pre-resolve it.
    expect(am.setStreamOutputDevice).toHaveBeenCalledWith(STREAM_OUTPUT_FOLLOW_VOICE);
  });

  it('re-applies both sinks as default when both are default', async () => {
    const am = makeAudio();

    await reacquireLiveStream(am, {
      inputDeviceId: 'default',
      outputDeviceId: 'default',
      streamOutputDeviceId: 'default',
    });

    expect(am.setOutputDevice).toHaveBeenCalledWith('default');
    expect(am.setStreamOutputDevice).toHaveBeenCalledWith('default');
    // No live stream: nothing to re-acquire.
    expect(am.setInputDevice).not.toHaveBeenCalled();
  });

  it('re-acquires the mic only when input is default and a stream is live', async () => {
    const am = makeAudio({ hasActiveStream: vi.fn(() => true) });

    await reacquireLiveStream(am, {
      inputDeviceId: 'default',
      outputDeviceId: 'default',
      streamOutputDeviceId: 'default',
    });

    expect(am.setInputDevice).toHaveBeenCalledWith('default');
  });

  it('does not re-acquire the mic for a concrete input even when a stream is live', async () => {
    const am = makeAudio({ hasActiveStream: vi.fn(() => true) });

    await reacquireLiveStream(am, {
      inputDeviceId: 'mic-1',
      outputDeviceId: 'default',
      streamOutputDeviceId: 'default',
    });

    expect(am.setInputDevice).not.toHaveBeenCalled();
  });

  it('keeps applying the stream sink when the voice sink rejects', async () => {
    const am = makeAudio({
      setOutputDevice: vi.fn().mockRejectedValue(new Error('no setSinkId')),
    });

    await expect(reacquireLiveStream(am, {
      inputDeviceId: 'default',
      outputDeviceId: 'voice-speakers',
      streamOutputDeviceId: 'stream-speakers',
    })).resolves.toBeUndefined();

    expect(am.setStreamOutputDevice).toHaveBeenCalledWith('stream-speakers');
  });

  it('keeps applying both sinks when the mic re-acquire rejects', async () => {
    const am = makeAudio({
      hasActiveStream: vi.fn(() => true),
      setInputDevice: vi.fn().mockRejectedValue(new Error('denied')),
    });

    await expect(reacquireLiveStream(am, {
      inputDeviceId: 'default',
      outputDeviceId: 'voice-speakers',
      streamOutputDeviceId: 'stream-speakers',
    })).resolves.toBeUndefined();

    expect(am.setOutputDevice).toHaveBeenCalledWith('voice-speakers');
    expect(am.setStreamOutputDevice).toHaveBeenCalledWith('stream-speakers');
  });
});
