import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AUDIO_ACCEPT,
  isLikelyAudioFile,
  pickAudioFile,
  unsupportedFileMessage,
} from "../lib/audioFile";

type Props = {
  disabled: boolean;
  fileName: string | null;
  onFile: (file: File) => void;
  onReject: (message: string) => void;
};

export function AudioFileDrop({ disabled, fileName, onFile, onReject }: Props) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    const stopNav = (e: DragEvent) => {
      e.preventDefault();
    };
    window.addEventListener("dragover", stopNav);
    window.addEventListener("drop", stopNav);
    return () => {
      window.removeEventListener("dragover", stopNav);
      window.removeEventListener("drop", stopNav);
    };
  }, []);

  const handleFile = useCallback(
    (file: File | null) => {
      if (!file || disabled) return;
      if (!isLikelyAudioFile(file)) {
        onReject(unsupportedFileMessage(file));
        return;
      }
      onFile(file);
    },
    [disabled, onFile, onReject],
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = pickAudioFile(e.target.files);
      handleFile(file);
      e.target.value = "";
    },
    [handleFile],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragOver(false);
      if (disabled) return;
      const file = pickAudioFile(e.dataTransfer.files);
      handleFile(file);
    },
    [disabled, handleFile],
  );

  const onDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!disabled) setDragOver(true);
    },
    [disabled],
  );

  const onDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) setDragOver(false);
  }, []);

  const openPicker = useCallback(() => {
    if (!disabled) inputRef.current?.click();
  }, [disabled]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (disabled) return;
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openPicker();
      }
    },
    [disabled, openPicker],
  );

  return (
    <div
      className={`file-drop${dragOver ? " drag-over" : ""}${disabled ? " disabled" : ""}`}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-labelledby={inputId}
      aria-disabled={disabled}
      onClick={openPicker}
      onKeyDown={onKeyDown}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragEnter={onDragOver}
      onDragLeave={onDragLeave}
    >
      <input
        id={inputId}
        ref={inputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        disabled={disabled}
        className="file-input"
        onChange={onInputChange}
        onClick={(e) => e.stopPropagation()}
      />
      <span className="file-drop-text">
        {fileName ?? "Toque aqui ou arraste um arquivo de áudio"}
      </span>
      <span className="file-drop-formats">MP3 · WAV · FLAC · OGG · M4A · AAC</span>
    </div>
  );
}