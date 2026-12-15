import { describe, expect, it } from "vitest";
import { STEM_IDS_6 } from "../../src/lib/constants";

function effectiveGain(
  state: Record<string, { muted: boolean; solo: boolean; volume: number }>,
  stemIds: readonly string[],
  id: string,
): number {
  const anySolo = stemIds.some((s) => state[s]?.solo);
  const row = state[id];
  if (!row) return 0;
  if (row.muted) return 0;
  if (anySolo && !row.solo) return 0;
  return row.volume;
}

describe("mixer gains", () => {
  const ids = STEM_IDS_6;
  const state = Object.fromEntries(ids.map((id) => [id, { muted: false, solo: false, volume: 1 }]));

  it("solo isola uma faixa", () => {
    state.vocals.solo = true;
    expect(effectiveGain(state, ids, "vocals")).toBe(1);
    expect(effectiveGain(state, ids, "drums")).toBe(0);
    state.vocals.solo = false;
  });

  it("mute zera ganho", () => {
    state.guitar.muted = true;
    expect(effectiveGain(state, ids, "guitar")).toBe(0);
    state.guitar.muted = false;
  });
});