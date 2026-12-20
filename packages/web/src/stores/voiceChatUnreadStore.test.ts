import { vi, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useVoiceChatUnread, useVoiceChatUnreadStore } from './voiceChatUnreadStore';
import { useVoiceStore } from './voiceStore';
import { useSpaceStore } from './spaceStore';
import { showChannelOnScreen } from '../utils/windowAttention';

// AudioManager loads an AudioWorklet module that jsdom cannot evaluate.
vi.mock('../audio/AudioManager', () => ({
  AudioManager: { getInstance: () => ({}) },
}));

const REMOTE = 'https://remote.example';

function joinVoice(channelId: string | null) {
  useVoiceStore.setState({ currentVoiceChannelId: channelId });
}

describe('voiceChatUnreadStore', () => {
  beforeEach(() => {
    useSpaceStore.setState({
      voiceChannelIds: new Set(['voice-1', 'voice-2', 'voice-remote']),
      channelOriginMap: new Map([['voice-1', ''], ['voice-2', ''], ['voice-remote', REMOTE], ['dm-1', '']]),
    });
    joinVoice(null);
    useVoiceChatUnreadStore.getState().reset();
  });

  afterEach(() => {
    joinVoice(null);
  });

  it('lights the dot for a message in the connected voice channel', () => {
    joinVoice('voice-1');
    useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBe('voice-1');
  });

  it('ignores messages before the user joined, and other channels', () => {
    useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();

    joinVoice('voice-1');
    useVoiceChatUnreadStore.getState().noteMessage('voice-2', '');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
  });

  it('ignores a DM call and a message from another origin', () => {
    joinVoice('dm-1');
    useVoiceChatUnreadStore.getState().noteMessage('dm-1', '');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();

    joinVoice('voice-remote');
    useVoiceChatUnreadStore.getState().noteMessage('voice-remote', '');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
    useVoiceChatUnreadStore.getState().noteMessage('voice-remote', REMOTE);
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBe('voice-remote');
  });

  it('stays off while the chat of the channel is on screen', () => {
    joinVoice('voice-1');
    const withdraw = showChannelOnScreen('voice-1');
    try {
      useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
      expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
    } finally {
      withdraw();
    }
  });

  it('clears when seen', () => {
    joinVoice('voice-1');
    useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
    useVoiceChatUnreadStore.getState().markSeen('voice-2');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBe('voice-1');
    useVoiceChatUnreadStore.getState().markSeen('voice-1');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
  });

  it('clears on leave, so a rejoin starts without the dot', () => {
    joinVoice('voice-1');
    useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
    joinVoice(null);
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
    joinVoice('voice-1');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
  });

  it('clears when the user switches to another voice channel', () => {
    joinVoice('voice-1');
    useVoiceChatUnreadStore.getState().noteMessage('voice-1', '');
    joinVoice('voice-2');
    expect(useVoiceChatUnreadStore.getState().unreadChannelId).toBeNull();
  });

  it('useVoiceChatUnread follows the connected channel', () => {
    joinVoice('voice-1');
    const { result } = renderHook(() => useVoiceChatUnread());
    expect(result.current).toBe(false);
    act(() => useVoiceChatUnreadStore.getState().noteMessage('voice-1', ''));
    expect(result.current).toBe(true);
    act(() => joinVoice(null));
    expect(result.current).toBe(false);
  });
});
