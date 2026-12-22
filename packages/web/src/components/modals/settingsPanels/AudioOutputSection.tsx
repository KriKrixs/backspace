import { useTranslation } from 'react-i18next';
import { useVoiceStore } from '../../../stores/voiceStore';
import { AudioManager } from '../../../audio/AudioManager';
import { SectionShell } from './_shared/SettingsPickerPrimitives';
import { OutputDevicePicker, platformSupportsOutputSelection } from './_shared/OutputDevicePicker';

/**
 * Output device for voice (remote microphones) and sound effects. Screen
 * shares have their own, independent picker — see `StreamOutputSection`.
 *
 * Hidden entirely on platforms with no per-element output routing (iOS
 * Safari) — see `platformSupportsOutputSelection`.
 */
export function AudioOutputSection() {
  if (!platformSupportsOutputSelection()) return null;
  return <AudioOutputSectionInner />;
}

function AudioOutputSectionInner() {
  const { t } = useTranslation(['settings', 'common']);
  const outputDeviceId = useVoiceStore((s) => s.outputDeviceId);
  const setOutputDevice = useVoiceStore((s) => s.setOutputDevice);
  const outputVolume = useVoiceStore((s) => s.outputVolume);
  const setOutputVolume = useVoiceStore((s) => s.setOutputVolume);

  const handleTestTone = async () => {
    try { await AudioManager.getInstance().playTestTone(); } catch { /* best-effort */ }
  };

  return (
    <SectionShell title={t('voice.output.title')}>
      <div className="space-y-3">
        <OutputDevicePicker
          deviceId={outputDeviceId}
          onSelect={setOutputDevice}
          bus="voice"
          i18nPrefix="voice.output"
        />

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[13px] font-medium text-txt-primary">{t('voice.output.volume.label')}</div>
            <div className="text-xs text-txt-tertiary tabular-nums">{t('common:units.percent', { value: outputVolume })}</div>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            value={outputVolume}
            onChange={(e) => setOutputVolume(Number(e.target.value))}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-surface-base [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md"
            style={{
              background: `linear-gradient(to right, rgb(var(--accent-primary)) 0%, rgb(var(--accent-primary)) ${outputVolume / 2}%, rgb(var(--interactive-muted)) ${outputVolume / 2}%, rgb(var(--interactive-muted)) 100%)`,
            }}
          />
        </div>

        <button
          onClick={handleTestTone}
          className="w-full text-[13px] px-3 py-2 rounded-md bg-surface-base hover:bg-interactive-hover text-txt-primary transition-colors flex items-center justify-center gap-2"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
          </svg>
          {t('voice.output.testSound')}
        </button>
      </div>
    </SectionShell>
  );
}
