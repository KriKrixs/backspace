import { create } from 'zustand';
import { useVoiceStore } from './voiceStore';
import { useSpaceStore, getChannelOrigin } from './spaceStore';
import { isChannelOnScreen } from '../utils/windowAttention';

/**
 * The unread dot of the call chat (voice.md, "Call chat unread dot"): whether
 * the text chat of the space voice channel the user is connected to received
 * a message they have not seen since they joined.
 *
 * It is a client-only, per-session flag, independent of the channel's read
 * state on the server: messages sent before the user joined never light it,
 * and leaving the channel (or moving to another one) clears it, so a leave and
 * rejoin starts clean. A network reconnect keeps `currentVoiceChannelId`, so it
 * keeps the dot too. DM calls are left out: their chat is the DM itself, which
 * has its own unread state.
 */
interface VoiceChatUnreadState {
  /** The voice channel whose chat holds an unseen message, or null. */
  unreadChannelId: string | null;
  /**
   * A message arrived in `channelId` on `origin`, from someone else and not a
   * system message. Lights the dot when it is the connected voice channel and
   * its chat panel is not on screen.
   */
  noteMessage: (channelId: string, origin: string) => void;
  /** The chat panel of `channelId` is on screen: its messages are seen. */
  markSeen: (channelId: string) => void;
  reset: () => void;
}

// While the dot is lit, the voice session it belongs to is watched: leaving
// the channel or moving to another one ends it. Subscribed only then, and not
// at module load, because the stores import each other in a cycle.
let stopWatchingSession: (() => void) | null = null;

function unwatchSession(): void {
  stopWatchingSession?.();
  stopWatchingSession = null;
}

export const useVoiceChatUnreadStore = create<VoiceChatUnreadState>((set, get) => ({
  unreadChannelId: null,
  noteMessage: (channelId, origin) => {
    if (get().unreadChannelId === channelId) return;
    if (useVoiceStore.getState().currentVoiceChannelId !== channelId) return;
    if (!useSpaceStore.getState().voiceChannelIds.has(channelId)) return;
    if (getChannelOrigin(channelId) !== origin) return;
    if (isChannelOnScreen(channelId)) return;
    unwatchSession();
    stopWatchingSession = useVoiceStore.subscribe((state) => {
      if (state.currentVoiceChannelId !== channelId) get().reset();
    });
    set({ unreadChannelId: channelId });
  },
  markSeen: (channelId) => {
    if (get().unreadChannelId === channelId) get().reset();
  },
  reset: () => {
    unwatchSession();
    set({ unreadChannelId: null });
  },
}));

/** Whether the call chat buttons show the unread dot. */
export function useVoiceChatUnread(): boolean {
  const currentVoiceChannelId = useVoiceStore((s) => s.currentVoiceChannelId);
  const unreadChannelId = useVoiceChatUnreadStore((s) => s.unreadChannelId);
  return unreadChannelId !== null && unreadChannelId === currentVoiceChannelId;
}
