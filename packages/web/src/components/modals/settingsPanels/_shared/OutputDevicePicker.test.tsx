import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OutputDevicePicker, platformSupportsOutputSelection } from './OutputDevicePicker';
import { useVoiceStore } from '../../../../stores/voiceStore';
import { STREAM_OUTPUT_FOLLOW_VOICE } from '../../../../utils/outputDeviceIds';

const mocks = vi.hoisted(() => ({
  setOutputDevice: vi.fn().mockResolvedValue(undefined),
  setStreamOutputDevice: vi.fn().mockResolvedValue(undefined),
  onResumed: vi.fn(() => vi.fn()),
  onStreamResumed: vi.fn(() => vi.fn()),
  getContext: vi.fn(() => null),
  getStreamContext: vi.fn(() => null),
}));

vi.mock('../../../../audio/AudioManager', () => ({
  AudioManager: {
    getInstance: () => ({
      setOutputDevice: mocks.setOutputDevice,
      setStreamOutputDevice: mocks.setStreamOutputDevice,
      onResumed: mocks.onResumed,
      onStreamResumed: mocks.onStreamResumed,
      getContext: mocks.getContext,
      getStreamContext: mocks.getStreamContext,
    }),
  },
}));

vi.mock('../../../../hooks/useAudioDevices', () => ({
  useAudioDevices: () => ({
    permState: 'granted',
    outputs: [
      { deviceId: 'spk-1', kind: 'audiooutput', label: 'Built-in Speakers', groupId: 'g1' },
      { deviceId: 'spk-2', kind: 'audiooutput', label: 'USB Headset', groupId: 'g2' },
    ],
    outputLabels: new Map([
      ['spk-1', 'Built-in Speakers'],
      ['spk-2', 'USB Headset'],
    ]),
    requestPermission: vi.fn().mockResolvedValue(undefined),
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  useVoiceStore.setState(useVoiceStore.getInitialState(), true);
});

beforeEach(() => {
  useVoiceStore.setState({ outputDeviceId: 'spk-2' });
});

function renderStreamPicker(deviceId: string) {
  const onSelect = vi.fn();
  const utils = render(
    <OutputDevicePicker deviceId={deviceId} onSelect={onSelect} bus="stream" i18nPrefix="voice.streamOutput" />,
  );
  return { ...utils, onSelect };
}

describe('OutputDevicePicker stream bus', () => {
  it('lists "Same as voice output" first, then System Default, then devices', () => {
    const { container } = renderStreamPicker(STREAM_OUTPUT_FOLLOW_VOICE);
    fireEvent.click(screen.getByRole('button'));

    const labels = Array.from(container.querySelectorAll('.max-h-64 > *')).map((el) => el.textContent);
    expect(labels).toEqual(['Same as voice output', 'System Default', 'Built-in Speakers', 'USB Headset']);
  });

  it('shows "Same as voice output" as the selected label', () => {
    renderStreamPicker(STREAM_OUTPUT_FOLLOW_VOICE);
    expect(screen.getByRole('button').textContent).toContain('Same as voice output');
  });

  it('passes the follow-voice sentinel through unchanged when selected', () => {
    const { onSelect } = renderStreamPicker('default');
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByText('Same as voice output'));

    // AudioManager resolves the sentinel against the voice output at apply
    // time and keeps it, so later voice changes keep following.
    expect(onSelect).toHaveBeenCalledWith(STREAM_OUTPUT_FOLLOW_VOICE);
    expect(mocks.setStreamOutputDevice).toHaveBeenCalledWith(STREAM_OUTPUT_FOLLOW_VOICE);
  });

  it('passes a concrete device id through unchanged', () => {
    const { onSelect } = renderStreamPicker(STREAM_OUTPUT_FOLLOW_VOICE);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(screen.getByText('Built-in Speakers'));

    expect(onSelect).toHaveBeenCalledWith('spk-1');
    expect(mocks.setStreamOutputDevice).toHaveBeenCalledWith('spk-1');
  });

  it('detects support from AudioContext.setSinkId, not HTMLMediaElement.setSinkId', () => {
    // jsdom has no AudioContext at all, so the gate must report unsupported
    // rather than falling back to the media-element API.
    expect(platformSupportsOutputSelection()).toBe(false);
  });

  it('does not list follow-voice for the voice bus', () => {
    const { container } = render(
      <OutputDevicePicker deviceId="spk-2" onSelect={vi.fn()} bus="voice" i18nPrefix="voice.output" />,
    );
    fireEvent.click(screen.getByRole('button'));

    const labels = Array.from(container.querySelectorAll('.max-h-64 > *')).map((el) => el.textContent);
    expect(labels).toEqual(['System Default', 'Built-in Speakers', 'USB Headset']);
  });
});
