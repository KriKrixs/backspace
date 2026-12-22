import { useTranslation } from 'react-i18next';
import { useVoiceStore } from '../../../stores/voiceStore';
import { AudioManager } from '../../../audio/AudioManager';
import { SectionShell } from './_shared/SettingsPickerPrimitives';
import { OutputDevicePicker, platformSupportsOutputSelection } from './_shared/OutputDevicePicker';

/**
 * Output device for remote screen-share audio only. Defaults to
 * "Same as voice output" (the follow-voice sentinel), so existing users
 * keep hearing streams on their voice device; picking a concrete device
 * or "System Default" routes screen-share audio independently through
 * AudioManager's separate stream AudioContext (e.g. voice on headphones,
 * streams on speakers).
 *
 * Hidden entirely on platforms with no per-context output routing
 * (`AudioContext.setSinkId` — Chrome/Edge 110+ only) — see
 * `platformSupportsOutputSelection`. Unlike the voice section, this one
 * has no controls that work without it: the picker and test tone both
 * exercise the stream bus.
 */
export function StreamOutputSection() {
  if (!platformSupportsOutputSelection()) return null;
  return <StreamOutputSectionInner />;
}

function StreamOutputSectionInner() {
  const { t } = useTranslation(['settings', 'common']);
  const streamOutputDeviceId = useVoiceStore((s) => s.streamOutputDeviceId);
  const setStreamOutputDevice = useVoiceStore((s) => s.setStreamOutputDevice);
  const streamOutputVolume = useVoiceStore((s) => s.streamOutputVolume);
  const setStreamOutputVolume = useVoiceStore((s) => s.setStreamOutputVolume);

  const handleTestTone = async () => {
    try { await AudioManager.getInstance().playTestTone('stream'); } catch { /* best-effort */ }
  };

  return (
    <SectionShell title={t('voice.streamOutput.title')}>
      <div className="space-y-3">
        <OutputDevicePicker
          deviceId={streamOutputDeviceId}
          onSelect={setStreamOutputDevice}
          bus="stream"
          i18nPrefix="voice.streamOutput"
        />

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <div className="text-[13px] font-medium text-txt-primary">{t('voice.streamOutput.volume.label')}</div>
            <div className="text-xs text-txt-tertiary tabular-nums">{t('common:units.percent', { value: streamOutputVolume })}</div>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            value={streamOutputVolume}
            onChange={(e) => setStreamOutputVolume(Number(e.target.value))}
            className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-surface-base [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-md"
            style={{
              background: `linear-gradient(to right, rgb(var(--accent-primary)) 0%, rgb(var(--accent-primary)) ${streamOutputVolume / 2}%, rgb(var(--interactive-muted)) ${streamOutputVolume / 2}%, rgb(var(--interactive-muted)) 100%)`,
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
          {t('voice.streamOutput.testSound')}
        </button>
      </div>
    </SectionShell>
  );
}
