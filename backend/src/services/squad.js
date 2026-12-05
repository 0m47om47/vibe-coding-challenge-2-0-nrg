import { POSITIONS, SCORE_STATS, SPORT_STATS, SQUAD_SIZE } from "../constants.js";
import { plays, positionIn } from "../utils/sports.js";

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

const round = (n) => Math.round(n * 100) / 100;

/** Map playerId -> { statKey: per-match average }, over the matches that recorded that stat. */
export function statAverages(sport, matches) {
  const sums = new Map();
  for (const m of matches) {
    for (const e of m.scores) {
      const id = String(e.player);
      const row = sums.get(id) ?? {};
      for (const { key } of SPORT_STATS[sport]) {
        if (typeof e.stats?.[key] !== "number") continue;
        row[key] ??= { total: 0, played: 0 };
        row[key].total += e.stats[key];
        row[key].played++;
      }
      sums.set(id, row);
    }
  }
  return new Map([...sums].map(([id, row]) => [id, Object.fromEntries(Object.entries(row).map(([k, v]) => [k, round(v.total / v.played)]))]));
}

/**
 * The stats that matter for a position, as [{ key, average, highlight }]. One stat: highlighted. Several (an
 * all-round position): only the strongest is, measured against the best average anyone of the sport has in it,
 * so runs and wickets can be compared. Nothing is highlighted when there is nothing above zero.
 */
export function focusStats(sport, position, averages = {}, best = {}) {
  const keys = POSITIONS[sport]?.[position] ?? [];
  const stats = keys.map((key) => ({ key, average: averages[key] ?? null, highlight: keys.length === 1 }));
  if (keys.length > 1) {
    const strength = (s) => (s.average > 0 && best[s.key] > 0 ? s.average / best[s.key] : 0);
    const top = stats.reduce((a, b) => (strength(b) > strength(a) ? b : a));
    if (strength(top) > 0) top.highlight = true;
  }
  return stats;
}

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
  const averages = statAverages(sport, matches);
  const best = {};
  for (const row of averages.values()) for (const [k, v] of Object.entries(row)) best[k] = Math.max(best[k] ?? 0, v);
  return players
    .filter((p) => plays(p, sport))
    .map((p) => {
      const position = positionIn(p, sport); // the one held in this sport
      return { ...p, position, average: averageOf(totals.get(p.id)), focus: focusStats(sport, position, averages.get(p.id), best) };
    })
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
