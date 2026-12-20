import { vi, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { VoiceChatToggleButton } from './VoiceChatToggleButton';
import { useVoiceChatUnreadStore } from '../../stores/voiceChatUnreadStore';
import { useVoiceStore } from '../../stores/voiceStore';
import { useSpaceStore } from '../../stores/spaceStore';

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

describe('VoiceChatToggleButton unread dot', () => {
  beforeEach(() => {
    useSpaceStore.setState({ voiceChannelIds: new Set(['voice-1']), channelOriginMap: new Map([['voice-1', '']]) });
    useVoiceStore.setState({ currentVoiceChannelId: 'voice-1' });
    useVoiceChatUnreadStore.getState().reset();
  });

  afterEach(() => {
    useVoiceStore.setState({ currentVoiceChannelId: null });
  });

  it('shows the dot and the unread label while the call chat has an unseen message', () => {
    render(<VoiceChatToggleButton />);
    const button = screen.getByTestId('voice-header-chat-toggle');
    expect(screen.queryByTestId('voice-chat-unread-dot')).not.toBeInTheDocument();
    expect(button).toHaveAccessibleName('Toggle Chat');

    act(() => useVoiceChatUnreadStore.getState().noteMessage('voice-1', ''));
    expect(screen.getByTestId('voice-chat-unread-dot')).toBeInTheDocument();
    expect(button).toHaveAccessibleName('Toggle Chat (unread messages)');

    act(() => useVoiceChatUnreadStore.getState().markSeen('voice-1'));
    expect(screen.queryByTestId('voice-chat-unread-dot')).not.toBeInTheDocument();
  });
});
