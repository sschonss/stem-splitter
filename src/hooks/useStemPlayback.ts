import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLE_RATE, STEM_IDS, type StemBuffers, type StemId } from "../lib/constants";

export type StemMixState = Record<
  StemId,
  { muted: boolean; solo: boolean; volume: number }
>;

const defaultMix = (): StemMixState =>
  Object.fromEntries(
    STEM_IDS.map((id) => [id, { muted: false, solo: false, volume: 1 }]),
  ) as StemMixState;

function effectiveGain(state: StemMixState, id: StemId): number {
  const anySolo = STEM_IDS.some((s) => state[s].solo);
  const row = state[id];
  if (row.muted) return 0;
  if (anySolo && !row.solo) return 0;
  return row.volume;
}

export function useStemPlayback(stems: StemBuffers | null, duration: number) {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const gainsRef = useRef<Record<StemId, GainNode>>({} as Record<StemId, GainNode>);
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const playingRef = useRef(false);
  const [mixState, setMixState] = useState<StemMixState>(defaultMix);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const stopSources = useCallback(() => {
    for (const s of sourcesRef.current) {
      try {
        s.stop();
      } catch {}
      s.disconnect();
    }
    sourcesRef.current = [];
  }, []);

  const ensureContext = useCallback(() => {
    if (!ctxRef.current) ctxRef.current = new AudioContext({ sampleRate: SAMPLE_RATE });
    return ctxRef.current;
  }, []);

  const applyGains = useCallback(
    (state: StemMixState) => {
      for (const id of STEM_IDS) {
        const g = gainsRef.current[id];
        if (g) g.gain.value = effectiveGain(state, id);
      }
    },
    [],
  );

  const startPlayback = useCallback(
    (fromSec: number) => {
      if (!stems) return;
      stopSources();
      const ctx = ensureContext();
      const when = ctx.currentTime + 0.05;
      const len = stems.drums[0].length;
      const sources: AudioBufferSourceNode[] = [];
      for (const id of STEM_IDS) {
        const buf = ctx.createBuffer(2, len, SAMPLE_RATE);
        buf.copyToChannel(stems[id][0], 0);
        buf.copyToChannel(stems[id][1], 1);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.value = effectiveGain(mixState, id);
        src.connect(gain);
        gain.connect(ctx.destination);
        gainsRef.current[id] = gain;
        src.start(when, fromSec);
        sources.push(src);
      }
      sourcesRef.current = sources;
      startedAtRef.current = when;
      offsetRef.current = fromSec;
      playingRef.current = true;
      setPlaying(true);
    },
    [stems, mixState, stopSources, ensureContext],
  );

  const pause = useCallback(() => {
    if (!playingRef.current || !ctxRef.current) return;
    const elapsed = ctxRef.current.currentTime - startedAtRef.current;
    offsetRef.current = Math.min(offsetRef.current + elapsed, duration);
    stopSources();
    playingRef.current = false;
    setPlaying(false);
    setCurrentTime(offsetRef.current);
  }, [duration, stopSources]);

  const togglePlay = useCallback(() => {
    if (playingRef.current) pause();
    else startPlayback(offsetRef.current);
  }, [pause, startPlayback]);

  const seek = useCallback(
    (sec: number) => {
      const t = Math.max(0, Math.min(sec, duration));
      offsetRef.current = t;
      setCurrentTime(t);
      if (playingRef.current) startPlayback(t);
    },
    [duration, startPlayback],
  );

  useEffect(() => {
    applyGains(mixState);
  }, [mixState, applyGains]);

  useEffect(() => {
    if (!playing) return;
    let frame: number;
    const tick = () => {
      if (ctxRef.current && playingRef.current) {
        const elapsed = ctxRef.current.currentTime - startedAtRef.current;
        setCurrentTime(Math.min(offsetRef.current + elapsed, duration));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, duration]);

  useEffect(() => {
    return () => {
      stopSources();
      void ctxRef.current?.close();
    };
  }, [stopSources]);

  const updateStem = useCallback((id: StemId, patch: Partial<StemMixState[StemId]>) => {
    setMixState((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }, []);

  return {
    mixState,
    updateStem,
    playing,
    currentTime,
    togglePlay,
    seek,
    pause,
    effectiveGainFor: (id: StemId) => effectiveGain(mixState, id),
  };
}