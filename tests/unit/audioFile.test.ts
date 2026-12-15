import { describe, expect, it } from "vitest";
import { isLikelyAudioFile, pickAudioFile, unsupportedFileMessage } from "../../src/lib/audioFile";

describe("audioFile", () => {
  it("aceita mp3 por extensão com mime vazio", () => {
    const f = new File([new Uint8Array(8)], "song.mp3", { type: "" });
    expect(isLikelyAudioFile(f)).toBe(true);
  });

  it("rejeita extensão estranha", () => {
    const f = new File([new Uint8Array(8)], "doc.pdf", { type: "application/pdf" });
    expect(isLikelyAudioFile(f)).toBe(false);
    expect(unsupportedFileMessage(f)).toMatch(/pdf/i);
  });

  it("pickAudioFile prefere áudio na lista", () => {
    const list = {
      0: new File([new Uint8Array(1)], "a.txt", { type: "text/plain" }),
      1: new File([new Uint8Array(1)], "b.wav", { type: "audio/wav" }),
      length: 2,
      item: (i: number) => (list as Record<number, File>)[i],
    } as unknown as FileList;
    expect(pickAudioFile(list)?.name).toBe("b.wav");
  });
});