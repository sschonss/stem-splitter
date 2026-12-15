import { STEM_LABELS, SAMPLE_RATE, type StemBuffers, type StemId } from "../lib/constants";
import { encodeWav, downloadBlob, packedToStereo } from "../lib/audio";
import type { StemMixState } from "../hooks/useStemPlayback";
import type { StemLayout } from "../lib/separationCore";

type Props = {
  stems: StemBuffers;
  stemIds: StemLayout;
  mixState: StemMixState;
  playing: boolean;
  currentTime: number;
  duration: number;
  onUpdateStem: (id: StemId, patch: Partial<StemMixState[StemId]>) => void;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onDownloadMix: () => void;
};

export function Mixer({
  stems,
  stemIds,
  mixState,
  playing,
  currentTime,
  duration,
  onUpdateStem,
  onTogglePlay,
  onSeek,
  onDownloadMix,
}: Props) {
  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <section className="panel mixer">
      <h2>Misturador</h2>
      <p className="hint">
        Ligue ou desligue faixas, use solo, ajuste o volume e reproduza tudo sincronizado.
      </p>
      <div className="transport">
        <button
          type="button"
          className="btn primary"
          data-testid="mixer-play"
          onClick={onTogglePlay}
        >
          {playing ? "Pausar" : "Reproduzir"}
        </button>
        <span className="time">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <input
          type="range"
          className="seek"
          min={0}
          max={duration || 1}
          step={0.01}
          value={currentTime}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          aria-label="Posição na música"
        />
        <button type="button" className="btn" data-testid="mixer-download-mix" onClick={onDownloadMix}>
          Baixar mix atual (WAV)
        </button>
      </div>
      <ul className="stem-list">
        {stemIds.map((id) => (
          <li key={id} className="stem-row" data-testid={`stem-row-${id}`}>
            <span className="stem-name">{STEM_LABELS[id]}</span>
            <button
              type="button"
              className={`btn toggle ${mixState[id]?.muted ? "active" : ""}`}
              onClick={() => onUpdateStem(id, { muted: !mixState[id]?.muted })}
              title="Mudo"
            >
              M
            </button>
            <button
              type="button"
              className={`btn toggle ${mixState[id]?.solo ? "active" : ""}`}
              onClick={() => onUpdateStem(id, { solo: !mixState[id]?.solo })}
              title="Solo"
            >
              S
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={mixState[id]?.volume ?? 1}
              onChange={(e) => onUpdateStem(id, { volume: parseFloat(e.target.value) })}
              aria-label={`Volume ${STEM_LABELS[id]}`}
            />
            <button
              type="button"
              className="btn small"
              data-testid={`stem-download-${id}`}
              onClick={() => {
                const wav = encodeWav(packedToStereo(stems[id]), SAMPLE_RATE);
                downloadBlob(new Blob([wav], { type: "audio/wav" }), `${id}.wav`);
              }}
            >
              WAV
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}