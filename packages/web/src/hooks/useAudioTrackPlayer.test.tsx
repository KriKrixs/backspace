import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAudioTrackPlayer } from './useAudioTrackPlayer';

interface FakeParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  setTargetAtTime: ReturnType<typeof vi.fn>;
}

interface FakeNode {
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  gain?: FakeParam;
}

function makeFakeParam(value: number): FakeParam {
  return { value, setValueAtTime: vi.fn(), setTargetAtTime: vi.fn() };
}

function makeFakeContext() {
  const node = (): FakeNode => ({ connect: vi.fn(), disconnect: vi.fn() });
  return {
    currentTime: 0,
    createMediaStreamSource: vi.fn(() => node()),
    createGain: vi.fn(() => ({ ...node(), gain: makeFakeParam(1) })),
  };
}

const mocks = vi.hoisted(() => ({
  voiceCtx: makeFakeContext(),
  streamCtx: makeFakeContext(),
  voiceMaster: { connect: vi.fn(), disconnect: vi.fn() },
  streamMaster: { connect: vi.fn(), disconnect: vi.fn() },
  ensureContext: vi.fn(),
  ensureStreamContext: vi.fn(),
  getMasterOutput: vi.fn(),
  getStreamMasterOutput: vi.fn(),
  resumeStreamContext: vi.fn(),
}));

vi.mock('../audio/AudioManager', () => ({
  AudioManager: {
    getInstance: () => ({
      ensureContext: mocks.ensureContext,
      ensureStreamContext: mocks.ensureStreamContext,
      getMasterOutput: mocks.getMasterOutput,
      getStreamMasterOutput: mocks.getStreamMasterOutput,
      resumeStreamContext: mocks.resumeStreamContext,
    }),
  },
}));

const fakeTrack = {} as MediaStreamTrack;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.ensureContext.mockReturnValue(mocks.voiceCtx);
  mocks.ensureStreamContext.mockReturnValue(mocks.streamCtx);
  mocks.getMasterOutput.mockReturnValue(mocks.voiceMaster);
  mocks.getStreamMasterOutput.mockReturnValue(mocks.streamMaster);
  mocks.resumeStreamContext.mockResolvedValue(undefined);
  vi.stubGlobal('MediaStream', class {
    constructor(public tracks: unknown[]) {}
  });
});

describe('useAudioTrackPlayer bus routing', () => {
  it('routes stream tracks through the stream context and stream master output', () => {
    renderHook(() => useAudioTrackPlayer({ track: fakeTrack, volume: 1, muted: false, bus: 'stream' }));

    expect(mocks.ensureStreamContext).toHaveBeenCalled();
    expect(mocks.ensureContext).not.toHaveBeenCalled();
    expect(mocks.streamCtx.createMediaStreamSource).toHaveBeenCalledTimes(1);
    expect(mocks.streamCtx.createGain).toHaveBeenCalledTimes(1);
    const gain = mocks.streamCtx.createGain.mock.results[0].value as FakeNode;
    expect(gain.connect).toHaveBeenCalledWith(mocks.streamMaster);
    expect(mocks.getStreamMasterOutput).toHaveBeenCalled();
    expect(mocks.getMasterOutput).not.toHaveBeenCalled();
  });

  it('routes voice tracks through the voice context and voice master output by default', () => {
    renderHook(() => useAudioTrackPlayer({ track: fakeTrack, volume: 1, muted: false }));

    expect(mocks.ensureContext).toHaveBeenCalled();
    expect(mocks.ensureStreamContext).not.toHaveBeenCalled();
    const gain = mocks.voiceCtx.createGain.mock.results[0].value as FakeNode;
    expect(gain.connect).toHaveBeenCalledWith(mocks.voiceMaster);
    expect(mocks.getMasterOutput).toHaveBeenCalled();
    expect(mocks.getStreamMasterOutput).not.toHaveBeenCalled();
  });

  it('resumes the stream context when unmuting a stream track', () => {
    const { rerender } = renderHook(
      ({ muted }: { muted: boolean }) => useAudioTrackPlayer({ track: fakeTrack, volume: 1, muted, bus: 'stream' }),
      { initialProps: { muted: true } },
    );
    mocks.resumeStreamContext.mockClear();

    act(() => rerender({ muted: false }));

    expect(mocks.resumeStreamContext).toHaveBeenCalledTimes(1);
  });

  it('does not resume the stream context while a stream track stays muted', () => {
    const { rerender } = renderHook(
      ({ volume }: { volume: number }) => useAudioTrackPlayer({ track: fakeTrack, volume, muted: true, bus: 'stream' }),
      { initialProps: { volume: 1 } },
    );
    mocks.resumeStreamContext.mockClear();

    act(() => rerender({ volume: 0.5 }));

    expect(mocks.resumeStreamContext).not.toHaveBeenCalled();
  });
});
