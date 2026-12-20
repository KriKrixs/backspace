import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useFloatingPosition } from '../../hooks/useFloatingPosition';
import { usePortalContainer } from '../../hooks/usePortalContainer';
import { useUIStore } from '../../stores/uiStore';
import { useVoiceStore } from '../../stores/voiceStore';
import { handleCameraAction, handleCameraPauseAction } from '../../utils/voiceActions';

interface CameraControlProps {
  className: string;
  activeClassName: string;
  pausedClassName: string;
  devices?: MediaDeviceInfo[];
  onMenuOpenChange?: (open: boolean) => void;
}

export function CameraControl({ className, activeClassName, pausedClassName, devices, onMenuOpenChange }: CameraControlProps) {
  const { t } = useTranslation('voice');
  const isAfk = useVoiceStore((s) => s.afkPreviousAudio !== null);
  const isCameraOn = useVoiceStore((s) => s.isCameraOn);
  const isPaused = useVoiceStore((s) => s.participants.some((p) => p.isLocal && p.isCameraPaused));
  const deviceId = useVoiceStore((s) => s.cameraDeviceId);
  const setDeviceId = useVoiceStore((s) => s.setCameraDeviceId);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const pauseRef = useRef<HTMLButtonElement>(null);
  const portal = usePortalContainer();
  const open = isCameraOn && menuOpen;
  const { style } = useFloatingPosition(anchorRef, dialogRef, { placement: 'top', offset: 8, enabled: open });

  useEffect(() => {
    if (!isCameraOn) setMenuOpen(false);
  }, [isCameraOn]);

  useEffect(() => {
    onMenuOpenChange?.(open);
  }, [open, onMenuOpenChange]);

  useEffect(() => {
    if (!open) return;
    pauseRef.current?.focus();
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!anchorRef.current?.contains(target) && !dialogRef.current?.contains(target)) setMenuOpen(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      setMenuOpen(false);
      anchorRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const closeMenu = () => {
    setMenuOpen(false);
    anchorRef.current?.focus();
  };
  const changePause = async () => {
    setBusy(true);
    try {
      await handleCameraPauseAction(!isPaused);
    } catch (err) {
      console.error('[Camera] Failed to change pause state:', err);
      useUIStore.getState().addToast(t('camera.pauseChangeFailed'), 'warning');
    } finally {
      setBusy(false);
    }
  };
  const pickCamera = (id: string | null) => {
    setDeviceId(id);
    closeMenu();
  };
  const label = t(isCameraOn ? 'camera.options' : 'camera.turnOn');
  const itemClass = 'block w-full px-3 py-2 text-left text-sm rounded hover:bg-interactive-hover aria-pressed:bg-interactive-hover aria-pressed:font-semibold disabled:opacity-50';

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className={isPaused ? pausedClassName : isCameraOn ? activeClassName : className}
        title={isAfk && !isCameraOn ? t('controls.cameraAfkDisabled') : isPaused ? t('camera.paused') : label}
        aria-label={label}
        disabled={isAfk && !isCameraOn}
        aria-haspopup={isCameraOn ? 'dialog' : undefined}
        aria-expanded={isCameraOn ? open : undefined}
        onClick={() => {
          if (isCameraOn) setMenuOpen((value) => !value);
          else void handleCameraAction();
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M17 10.5V7C17 6.45 16.55 6 16 6H4C3.45 6 3 6.45 3 7V17C3 17.55 3.45 18 4 18H16C16.55 18 17 17.55 17 17V13.5L21 17.5V6.5L17 10.5Z" />
          {(!isCameraOn || isPaused) && (
            <line x1="2" y1="2" x2="22" y2="22" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          )}
        </svg>
      </button>
      {open && createPortal(
        <div
          ref={dialogRef}
          style={style}
          role="dialog"
          aria-label={label}
          className="w-56 max-h-[calc(65*var(--app-dvh))] overflow-y-auto glass rounded-lg p-1.5 text-txt-primary"
        >
          <button ref={pauseRef} type="button" className={itemClass} onClick={changePause} disabled={busy || (isAfk && isPaused)}>
            {t(isPaused ? 'camera.resume' : 'camera.pause')}
          </button>
          <button
            type="button"
            className={`${itemClass} text-accent-rose`}
            disabled={busy}
            onClick={() => {
              closeMenu();
              void handleCameraAction();
            }}
          >
            {t('camera.turnOff')}
          </button>
          {devices && devices.length > 1 && (
            <div role="group" aria-label={t('camera.select')} className="mt-1 border-t border-border-hard pt-1">
              <button type="button" className={itemClass} aria-pressed={deviceId === null} onClick={() => pickCamera(null)}>
                {t('camera.autoSystemDefault')}
              </button>
              {devices.map((device, index) => (
                <button
                  type="button"
                  key={device.deviceId}
                  className={`${itemClass} truncate`}
                  aria-pressed={deviceId === device.deviceId}
                  onClick={() => pickCamera(device.deviceId)}
                >
                  {device.label || t('camera.fallbackName', { index: index + 1 })}
                </button>
              ))}
            </div>
          )}
        </div>,
        portal,
      )}
    </>
  );
}
