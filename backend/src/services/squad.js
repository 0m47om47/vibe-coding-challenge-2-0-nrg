import { SCORE_STATS, SQUAD_SIZE } from "../constants.js";

// Pure ranking for trial squads (AGENTS.md §3). It only READS `ready`, worked out in stats.js; a score never changes it.

/**
 * Map playerId -> { total, played }: the sport's score stats added up, and the matches that recorded one.
 * matches: that sport's matches, [{ scores: [{ player, stats }] }]
 */
export function scoreTotals(sport, matches) {
  const keys = SCORE_STATS[sport];
  const totals = new Map();
  for (const m of matches) {
    for (const e of m.scores) {
      const recorded = keys.filter((k) => typeof e.stats?.[k] === "number");
      if (recorded.length === 0) continue; // nothing to score this match by
      const id = String(e.player);
      const row = totals.get(id) ?? { total: 0, played: 0 };
      row.total += recorded.reduce((n, k) => n + e.stats[k], 0);
      row.played++;
      totals.set(id, row);
    }
  }
  return totals;
}

export const averageOf = (row) => (row ? Math.round((row.total / row.played) * 100) / 100 : null);

// Higher average first, no score last. Ties: better attendance, then name.
export function compareCandidates(a, b) {
  if (a.average !== b.average) {
    if (a.average === null) return 1;
    if (b.average === null) return -1;
    return b.average - a.average;
  }
  return b.attendancePct - a.attendancePct || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** Every player of the sport with their average, best first. `players` are computeStats rows. */
export function withAverages(sport, players, matches) {
  const totals = scoreTotals(sport, matches);
  return players
    .filter((p) => p.sport === sport)
    .map((p) => ({ ...p, average: averageOf(totals.get(p.id)) }))
    .sort(compareCandidates);
}

/**
 * The top five Ready players of the sport. `taken` holds ids already in another squad on that date.
 * Returns { picks, out, short }.
 */
export function pickSquad(sport, players, matches, taken = new Set()) {
  const pool = withAverages(sport, players, matches).filter((p) => p.ready && !taken.has(p.id));
  const picks = pool.slice(0, SQUAD_SIZE);
  return { picks, out: pool.slice(SQUAD_SIZE), short: picks.length < SQUAD_SIZE };
}
