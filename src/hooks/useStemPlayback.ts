import { useCallback, useEffect, useRef, useState } from "react";
import { SAMPLE_RATE, type StemBuffers, type StemId } from "../lib/constants";
import { packedToStereo } from "../lib/audio";
import type { StemLayout } from "../lib/separationCore";

export type StemMixState = Record<string, { muted: boolean; solo: boolean; volume: number }>;

const defaultMix = (stemIds: StemLayout): StemMixState =>
  Object.fromEntries(
    stemIds.map((id) => [id, { muted: false, solo: false, volume: 1 }]),
  );

function effectiveGain(state: StemMixState, stemIds: StemLayout, id: string): number {
  const anySolo = stemIds.some((s) => state[s]?.solo);
  const row = state[id];
  if (!row) return 0;
  if (row.muted) return 0;
  if (anySolo && !row.solo) return 0;
  return row.volume;
}

export function useStemPlayback(
  stems: StemBuffers | null,
  duration: number,
  stemIds: StemLayout,
) {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const gainsRef = useRef<Record<string, GainNode>>({});
  const startedAtRef = useRef(0);
  const offsetRef = useRef(0);
  const playingRef = useRef(false);
  const [mixState, setMixState] = useState<StemMixState>(() => defaultMix(stemIds));
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    setMixState(defaultMix(stemIds));
  }, [stemIds]);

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
      for (const id of stemIds) {
        const g = gainsRef.current[id];
        if (g) g.gain.value = effectiveGain(state, stemIds, id);
      }
    },
    [stemIds],
  );

  const startPlayback = useCallback(
    (fromSec: number) => {
      if (!stems) return;
      stopSources();
      const ctx = ensureContext();
      const when = ctx.currentTime + 0.05;
      const len = stems[stemIds[0]]?.[0]?.length ?? 0;
      const sources: AudioBufferSourceNode[] = [];
      for (const id of stemIds) {
        const pair = stems[id];
        if (!pair) continue;
        const stereo = packedToStereo(pair);
        const buf = ctx.createBuffer(2, len, SAMPLE_RATE);
        buf.copyToChannel(stereo[0], 0);
        buf.copyToChannel(stereo[1], 1);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.value = effectiveGain(mixState, stemIds, id);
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
    [stems, mixState, stopSources, ensureContext, stemIds],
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

  const updateStem = useCallback((id: StemId, patch: Partial<StemMixState[string]>) => {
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
    effectiveGainFor: (id: StemId) => effectiveGain(mixState, stemIds, id),
  };
}