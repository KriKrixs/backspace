import { useRef, useEffect } from 'react';
import { AudioManager } from '../audio/AudioManager';

interface UseAudioTrackPlayerOptions {
  track: MediaStreamTrack | null;
  volume: number;  // final computed value, 0.0 – 4.0+
  muted: boolean;  // deafen, stream mute, etc.
  /**
   * Which output bus to play through. `'stream'` routes screen-share audio
   * through AudioManager's separate stream AudioContext (its own `setSinkId`
   * binding); `'voice'` (default) uses the main bus for mic audio.
   */
  bus?: 'voice' | 'stream';
}

/**
 * Hybrid audio pipeline for a single remote audio track.
 *
 * Architecture:
 *   1. A MUTED <audio> element keeps Chrome's WebRTC audio pipeline alive
 *      for the track. Chrome requires an HTML media element consuming a
 *      WebRTC MediaStreamTrack or it stops processing it. The element is
 *      always muted (volume=0, muted=true) — it never produces audible output.
 *
 *   2. A Web Audio pipeline handles ALL actual audio output:
 *      MediaStreamTrack -> MediaStream -> MediaStreamAudioSourceNode -> GainNode -> ctx.destination
 *
 * This gives us:
 *   - Chrome compatibility (muted <audio> keep-alive)
 *   - No ducking (all elements are muted, only Web Audio produces sound)
 *   - Clean mixing (one master bus per output device: voice/effects on
 *     `ctx`, screen-share audio on the separate stream context)
 *   - Full volume range (0.0 – 4.0+) via GainNode
 *   - Smooth transitions via setTargetAtTime (no clicks/pops)
 */
export function useAudioTrackPlayer(
  opts: UseAudioTrackPlayerOptions,
): React.RefObject<HTMLAudioElement> {
  const { track, volume, muted, bus = 'voice' } = opts;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  // Keep current volume/muted in refs so Effect 1 can read them
  // for the initial ramp without depending on them
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  volumeRef.current = volume;
  mutedRef.current = muted;

  // Effect 1: Track attachment (keep-alive) + Web Audio pipeline build
  useEffect(() => {
    const audioEl = audioRef.current;

    // Tear down previous Web Audio graph
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (gainRef.current) {
      gainRef.current.disconnect();
      gainRef.current = null;
    }

    if (!track) {
      if (audioEl) audioEl.srcObject = null;
      return;
    }

    // --- Keep-alive: attach track to <audio> element (always muted) ---
    // Chrome needs an HTML element consuming the WebRTC track or it
    // stops the audio pipeline for that track entirely.
    if (audioEl) {
      audioEl.srcObject = new MediaStream([track]);
      audioEl.muted = true;
      audioEl.volume = 0;
      audioEl.play().catch(() => {});
    }

    // --- Web Audio pipeline for actual output ---
    // Screen-share audio plays through the stream bus (separate AudioContext
    // with its own output device); mic audio stays on the main bus.
    const am = AudioManager.getInstance();
    const ctx = bus === 'stream' ? am.ensureStreamContext() : am.ensureContext();
    // A freshly created context starts suspended, so no audio flows until
    // it resumes. Resume so playback starts; the sink binding was already
    // applied at context creation (setSinkId semantics are browser-dependent
    // — Chrome 159 resolves it on a suspended context and keeps the id).
    // Fire-and-forget: the graph is built either way and audio flows once
    // the context runs.
    if (bus === 'stream') {
      am.resumeStreamContext().catch(() => {});
    }

    const stream = new MediaStream([track]);
    const source = ctx.createMediaStreamSource(stream);
    const gain = ctx.createGain();

    // Start gain at 0 to prevent pop, then ramp to target
    gain.gain.setValueAtTime(0, ctx.currentTime);
    const targetGain = mutedRef.current ? 0 : volumeRef.current;
    gain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.015);

    source.connect(gain);
    gain.connect(bus === 'stream' ? am.getStreamMasterOutput() : am.getMasterOutput());

    sourceRef.current = source;
    gainRef.current = gain;

    return () => {
      source.disconnect();
      gain.disconnect();
      sourceRef.current = null;
      gainRef.current = null;
    };
  }, [track, bus]);

  // Effect 2: Update gain when volume or muted changes (no graph rebuild)
  useEffect(() => {
    if (!gainRef.current) return;

    const am = AudioManager.getInstance();
    const ctx = bus === 'stream' ? am.ensureStreamContext() : am.ensureContext();
    // Unmuting after the stream context was suspended (Safari drops
    // silent contexts) must resume it, or the restored gain plays into
    // a suspended context. Fire-and-forget: the ramp is applied either
    // way and audio flows once the context runs.
    if (bus === 'stream' && !muted) {
      am.resumeStreamContext().catch(() => {});
    }
    const targetGain = muted ? 0 : volume;
    gainRef.current.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.015);
  }, [volume, muted, bus]);

  return audioRef;
}
