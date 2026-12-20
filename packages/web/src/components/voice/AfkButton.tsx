import { useTranslation } from 'react-i18next';
import { useVoiceStore } from '../../stores/voiceStore';
import { handleAfkAction } from '../../utils/voiceActions';

export function AfkButton({ className }: { className: string }) {
  const { t } = useTranslation('voice');
  const inVoiceChannel = useVoiceStore((s) => !!s.currentVoiceChannelId && !s.activeDmCall);
  const isAfk = useVoiceStore((s) => s.afkPreviousAudio !== null);

  if (!inVoiceChannel) return null;

  return (
    <button
      type="button"
      onClick={handleAfkAction}
      aria-pressed={isAfk}
      title={t(isAfk ? 'controls.leaveAfk' : 'controls.goAfk')}
      className={`${className} text-[10px] font-bold aria-pressed:bg-accent-amber/20 aria-pressed:text-accent-amber`}
    >
      {t('badges.afk')}
    </button>
  );
}
