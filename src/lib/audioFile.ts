export const AUDIO_ACCEPT =
  "audio/*,.mp3,.wav,.flac,.ogg,.oga,.opus,.m4a,.aac,.webm,.aiff,.aif,.wma," +
  "audio/mpeg,audio/mp3,audio/wav,audio/x-wav,audio/flac,audio/ogg,audio/mp4," +
  "audio/x-m4a,audio/aac,audio/webm";

const EXT_OK = new Set([
  ".mp3",
  ".wav",
  ".flac",
  ".ogg",
  ".oga",
  ".opus",
  ".m4a",
  ".aac",
  ".webm",
  ".aiff",
  ".aif",
  ".wma",
]);

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i).toLowerCase() : "";
}

export function isLikelyAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  if (file.type === "video/webm") return true;
  if (file.type === "" && EXT_OK.has(extensionOf(file.name))) return true;
  return EXT_OK.has(extensionOf(file.name));
}

export function pickAudioFile(files: FileList | null | undefined): File | null {
  if (!files || files.length === 0) return null;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (isLikelyAudioFile(f)) return f;
  }
  return files[0] ?? null;
}

export function unsupportedFileMessage(file: File): string {
  const ext = extensionOf(file.name);
  return ext
    ? `Formato não reconhecido (${ext}). Use MP3, WAV, FLAC, OGG, M4A ou AAC.`
    : "Este arquivo não parece ser áudio. Use MP3, WAV, FLAC, OGG, M4A ou AAC.";
}