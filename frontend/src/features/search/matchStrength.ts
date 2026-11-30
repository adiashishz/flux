/**
 * Turns a cosine similarity score into 1–4 bars for the search palette.
 * The server already drops results below AI_SEARCH_MIN_SCORE (0.55 by default),
 * so the buckets spread over the range that actually comes back.
 */
export type MatchStrength = 1 | 2 | 3 | 4

const BUCKETS: [number, MatchStrength][] = [
  [0.8, 4],
  [0.72, 3],
  [0.64, 2],
]

export const MATCH_LABELS: Record<MatchStrength, string> = {
  1: "Weak match",
  2: "Fair match",
  3: "Good match",
  4: "Strong match",
}

export function matchStrength(score: number): MatchStrength {
  for (const [min, strength] of BUCKETS) {
    if (score >= min) return strength
  }
  return 1
}
