import { useCallback, useRef, useState } from "react";
import type * as ort from "onnxruntime-web";
import { Mixer } from "./components/Mixer";
import {
  audioBufferToStereo,
  decodeAudioFile,
  encodeWav,
  downloadBlob,
  mixStems,
} from "./lib/audio";
import { createInferenceSession, type LoadProgress } from "./lib/model";
import { separateAllStems } from "./lib/separator";
import { STEM_IDS, type StemBuffers } from "./lib/constants";
import { useStemPlayback } from "./hooks/useStemPlayback";

type Phase = "idle" | "decoding" | "loading-model" | "separating" | "ready" | "error";

export function App() {
  const sessionRef = useRef<ort.InferenceSession | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [statusMessage, setStatusMessage] = useState(
    "Envie um arquivo de áudio (MP3, WAV, etc.) para começar.",
  );
  const [progress, setProgress] = useState(0);
  const [stems, setStems] = useState<StemBuffers | null>(null);
  const [duration, setDuration] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playback = useStemPlayback(stems, duration);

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
      setPhase("loading-model");
      if (!sessionRef.current) {
        sessionRef.current = await createInferenceSession((p: LoadProgress) => {
          setStatusMessage(p.message);
          if (p.phase === "download" && p.total) {
            setProgress(p.loaded / p.total);
          }
        });
      }
      setPhase("separating");
      const mix = audioBufferToStereo(decoded);
      const t0 = performance.now();
      const result = await separateAllStems(sessionRef.current, mix, (p) => {
        setStatusMessage(p.message);
        setProgress(p.chunk / p.totalChunks);
      });
      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      setStems(result);
      setPhase("ready");
      setProgress(1);
      setStatusMessage(
        `Pronto em ${elapsed} s — escolha as faixas no misturador abaixo.`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setPhase("error");
      setStatusMessage(`Erro: ${msg}`);
    }
  }, []);

  const downloadCurrentMix = useCallback(() => {
    if (!stems) return;
    const buffers = STEM_IDS.map((id) => stems[id]);
    const gains = STEM_IDS.map((id) => playback.effectiveGainFor(id));
    const len = stems.drums[0].length;
    const mixed = mixStems(buffers, gains, len);
    const wav = encodeWav(mixed, 44100);
    downloadBlob(new Blob([wav], { type: "audio/wav" }), "mix.wav");
  }, [stems, playback]);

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
        <label className="file-drop">
          <input
            type="file"
            accept="audio/*"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
            }}
          />
          <span>{fileName ?? "Clique ou arraste um arquivo de áudio"}</span>
        </label>
        {busy && (
          <div className="progress-wrap" role="progressbar" aria-valuenow={Math.round(progress * 100)}>
            <div className="progress-bar" style={{ width: `${progress * 100}%` }} />
          </div>
        )}
        <p className={`status ${error ? "error" : ""}`}>{statusMessage}</p>
      </section>

      {stems && phase === "ready" && (
        <Mixer
          stems={stems}
          mixState={playback.mixState}
          playing={playback.playing}
          currentTime={playback.currentTime}
          duration={duration}
          onUpdateStem={playback.updateStem}
          onTogglePlay={playback.togglePlay}
          onSeek={playback.seek}
          onDownloadMix={downloadCurrentMix}
        />
      )}

      <footer className="footer">
        <p>
          Modelo HTDemucs 6s (ONNX) · processamento local via ONNX Runtime Web (WebGPU ou WASM).
          Na primeira visita o modelo (~136 MB) é baixado do Hugging Face e fica em cache.
        </p>
      </footer>
    </div>
  );
}