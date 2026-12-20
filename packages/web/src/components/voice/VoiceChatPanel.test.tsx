import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { VoiceChatPanel } from './VoiceChatPanel';
import { useVoiceChatUnreadStore } from '../../stores/voiceChatUnreadStore';

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

vi.mock('../chat/MessageList', () => ({
  MessageList: () => <div data-testid="message-list" />,
}));

vi.mock('../chat/MessageInput', () => ({
  MessageInput: () => <div data-testid="message-input" />,
}));

describe('VoiceChatPanel', () => {
  it('establishes the positioning boundary for its floating composer', () => {
    render(<VoiceChatPanel channelId="voice-1" channelName="Voice" />);

    const panel = screen.getByTestId('voice-chat-panel');
    expect(panel).toHaveClass('relative', 'w-[340px]', 'overflow-hidden');
    expect(screen.getByTestId('message-input')).toBeInTheDocument();
  });

  it('clears the unread dot of its channel when shown', () => {
    useVoiceChatUnreadStore.setState({ unreadChannelId: 'voice-1' });
    render(<VoiceChatPanel channelId="voice-1" channelName="Voice" />);
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
  });
});
