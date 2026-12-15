import { useCallback, useState } from "react";
import { Mixer } from "./components/Mixer";
import {
  audioBufferToStereo,
  decodeAudioFile,
  encodeWav,
  downloadBlob,
  mixStems,
  packedToStereo,
} from "./lib/audio";
import { STEM_IDS_6, type StemBuffers, type StemId } from "./lib/constants";
import { useStemPlayback } from "./hooks/useStemPlayback";
import { AudioFileDrop } from "./components/AudioFileDrop";
import {
  chooseSeparationMode,
  memoryBlockMessage,
  runSeparationInWorker,
  SeparationMemoryError,
} from "./lib/separationClient";
import type { StemLayout } from "./lib/separationCore";

type Phase = "idle" | "decoding" | "loading-model" | "separating" | "ready" | "error";

export function App() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [statusMessage, setStatusMessage] = useState(
    "Envie um arquivo de áudio (MP3, WAV, etc.) para começar.",
  );
  const [progress, setProgress] = useState(0);
  const [stems, setStems] = useState<StemBuffers | null>(null);
  const [stemIds, setStemIds] = useState<StemLayout>(STEM_IDS_6);
  const [duration, setDuration] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playback = useStemPlayback(stems, duration, stemIds);

  const onRejectFile = useCallback((message: string) => {
    setError(message);
    setPhase("error");
    setStatusMessage(message);
  }, []);

  const onFile = useCallback(async (file: File) => {
    setError(null);
    setStems(null);
    setFileName(file.name);
    setPhase("decoding");
    setStatusMessage(`Decodificando ${file.name}…`);
    setProgress(0);
    try {
      const decoded = await decodeAudioFile(file);
      setDuration(decoded.duration);
      const mix = audioBufferToStereo(decoded);
      const sampleCount = mix[0].length;
      const mode = chooseSeparationMode(sampleCount);
      if (mode === null) {
        throw new SeparationMemoryError(memoryBlockMessage(sampleCount));
      }
      setPhase("loading-model");
      if (mode === "four") {
        setStatusMessage(
          "Memória limitada: usando modo 4 faixas (sem guitarra/piano) para evitar travar o navegador…",
        );
      }
      setPhase("separating");
      const t0 = performance.now();
      const result = await runSeparationInWorker(mix, mode, (p) => {
        setStatusMessage(p.message);
        setProgress(p.progress);
      });
      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      setStemIds(result.stemIds);
      setStems(result.stems);
      setPhase("ready");
      setProgress(1);
      const modeNote =
        result.mode === "four"
          ? " (4 faixas — memória do dispositivo)"
          : " (6 faixas)";
      setStatusMessage(
        `Pronto em ${elapsed} s${modeNote} — escolha as faixas no misturador abaixo.`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setPhase("error");
      setStatusMessage(msg.startsWith("Esta música") ? msg : `Erro: ${msg}`);
    }
  }, []);

  const downloadCurrentMix = useCallback(() => {
    if (!stems) return;
    const buffers = stemIds.map((id) => packedToStereo(stems[id]));
    const gains = stemIds.map((id) => playback.effectiveGainFor(id as StemId));
    const len = stems[stemIds[0]]?.[0]?.length ?? 0;
    const mixed = mixStems(buffers, gains, len);
    const wav = encodeWav(mixed, 44100);
    downloadBlob(new Blob([wav], { type: "audio/wav" }), "mix.wav");
  }, [stems, stemIds, playback]);

  const busy = phase === "decoding" || phase === "loading-model" || phase === "separating";

  return (
    <div className="app">
      <header className="hero">
        <h1>Stem Splitter</h1>
        <p>
          Separe sua música em até seis faixas — vocais, bateria, baixo, guitarra, piano e
          outros — <strong>inteiro no seu navegador</strong>. Nada é enviado para servidores.
        </p>
      </header>

      <section className="panel upload">
        <h2>1. Carregar áudio</h2>
        <AudioFileDrop
          disabled={busy}
          fileName={fileName}
          onFile={(f) => void onFile(f)}
          onReject={onRejectFile}
        />
        {busy && (
          <div className="progress-wrap" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
            <div className="progress-bar" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        <p className={`status ${error ? "error" : ""}`} data-testid="app-status">
          {statusMessage}
        </p>
      </section>

      {stems && phase === "ready" && (
        <div data-testid="separation-ready">
          <Mixer
            stems={stems}
            stemIds={stemIds}
            mixState={playback.mixState}
            playing={playback.playing}
            currentTime={playback.currentTime}
            duration={duration}
            onUpdateStem={playback.updateStem}
            onTogglePlay={playback.togglePlay}
            onSeek={playback.seek}
            onDownloadMix={downloadCurrentMix}
          />
        </div>
      )}

      <footer className="footer">
        <p>
          Modelo HTDemucs (ONNX) · inferência em Web Worker · cache do modelo no navegador.
          Músicas longas são processadas por trechos para economizar memória.
        </p>
      </footer>
    </div>
  );
}