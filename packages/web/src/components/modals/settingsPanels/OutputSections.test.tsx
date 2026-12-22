import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioOutputSection } from './AudioOutputSection';
import { StreamOutputSection } from './StreamOutputSection';
import { useVoiceStore } from '../../../stores/voiceStore';

// Simulate a browser without AudioContext.setSinkId (Firefox, Safari):
// the fake contexts exist but lack the method, and window.AudioContext
// is absent so the module-level gate reports unsupported.
const mocks = vi.hoisted(() => ({
  playTestTone: vi.fn().mockResolvedValue(undefined),
  getContext: vi.fn(() => ({ state: 'running' })),
  getStreamContext: vi.fn(() => ({ state: 'running' })),
  onResumed: vi.fn(() => vi.fn()),
  onStreamResumed: vi.fn(() => vi.fn()),
}));

vi.mock('../../../audio/AudioManager', () => ({
  AudioManager: {
    getInstance: () => ({
      playTestTone: mocks.playTestTone,
      getContext: mocks.getContext,
      getStreamContext: mocks.getStreamContext,
      onResumed: mocks.onResumed,
      onStreamResumed: mocks.onStreamResumed,
    }),
  },
}));

vi.mock('../../../hooks/useAudioDevices', () => ({
  useAudioDevices: () => ({
    permState: 'granted',
    outputs: [
      { deviceId: 'spk-1', kind: 'audiooutput', label: 'Built-in Speakers', groupId: 'g1' },
    ],
    outputLabels: new Map([['spk-1', 'Built-in Speakers']]),
    requestPermission: vi.fn().mockResolvedValue(undefined),
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
});

beforeEach(() => {
  useVoiceStore.setState({ outputVolume: 100, streamOutputVolume: 100 });
});

describe('output sections without AudioContext.setSinkId', () => {
  it('keeps the voice volume slider and test button, but no device picker', () => {
    render(<AudioOutputSection />);

    expect(screen.getByText('Output Volume')).toBeInTheDocument();
    expect(screen.getByRole('slider')).toHaveValue('100');
    expect(screen.getByText('Play test sound')).toBeInTheDocument();
    // The picker is replaced by the unsupported note instead of a dropdown.
    expect(screen.getByText(/doesn't support choosing an output device/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Built-in Speakers/ })).not.toBeInTheDocument();
  });

  it('stores voice volume changes from the slider', () => {
    render(<AudioOutputSection />);

    fireEvent.change(screen.getByRole('slider'), { target: { value: '150' } });
    expect(useVoiceStore.getState().outputVolume).toBe(150);
  });

  it('keeps the stream volume slider and test button, but no device picker', () => {
    render(<StreamOutputSection />);

    expect(screen.getByText('Stream Output Volume')).toBeInTheDocument();
    expect(screen.getByRole('slider')).toHaveValue('100');
    expect(screen.getByText('Play test sound')).toBeInTheDocument();
    // The picker is replaced by the unsupported note instead of a dropdown.
    expect(screen.getByText(/doesn't support choosing an output device/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Built-in Speakers/ })).not.toBeInTheDocument();
  });

  it('stores stream volume changes from the slider', () => {
    render(<StreamOutputSection />);

    fireEvent.change(screen.getByRole('slider'), { target: { value: '60' } });
    expect(useVoiceStore.getState().streamOutputVolume).toBe(60);
  });
});
