/**
 * The unread dot on the call chat buttons (voice.md, "Call chat unread dot"):
 * a plain notification-coloured dot in the button's top-right corner, without
 * a count. The button it sits in must be `relative` and carries the accessible
 * wording; the dot itself is decoration. `ringClassName` is the colour of the
 * surface under the dot, so it reads as cut out of the icon.
 */
export function VoiceChatUnreadDot({ className, ringClassName }: { className: string; ringClassName: string }) {
  return (
    <span
      aria-hidden="true"
      data-testid="voice-chat-unread-dot"
      className={`pointer-events-none absolute w-2.5 h-2.5 rounded-full bg-notification ring-2 ${ringClassName} ${className}`}
    />
  );
}
