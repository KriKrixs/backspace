import React from 'react';
import { useTranslation } from 'react-i18next';
import { useUIStore } from '../../stores/uiStore';
import { useVoiceChatUnread } from '../../stores/voiceChatUnreadStore';
import { VoiceChatUnreadDot } from '../voice/VoiceChatUnreadDot';

/**
 * Header shortcut to the in-call text chat, rendered in the voice header next
 * to the member list toggle. It drives the same `voiceChatOpen` flag as the
 * chat button of `VoiceControlBar`, so both stay in step, and shows the same
 * unread dot.
 */
export function VoiceChatToggleButton() {
  const { t } = useTranslation('voice');
  const voiceChatOpen = useUIStore((s) => s.voiceChatOpen);
  const toggleVoiceChat = useUIStore((s) => s.toggleVoiceChat);
  const unread = useVoiceChatUnread();
  const label = unread ? t('controls.toggleChatUnread') : t('controls.toggleChat');

  return (
    <button
      type="button"
      onClick={toggleVoiceChat}
      className={`relative w-8 h-8 flex items-center justify-center transition-colors rounded-[4px] hover:bg-interactive-hover ${
        voiceChatOpen ? 'text-txt-primary' : 'text-txt-tertiary hover:text-txt-secondary'
      }`}
      title={label}
      aria-label={label}
      aria-pressed={voiceChatOpen}
      data-testid="voice-header-chat-toggle"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z" />
      </svg>
      {unread && <VoiceChatUnreadDot className="top-[3px] right-[3px]" ringClassName="ring-surface-base" />}
    </button>
  );
}
