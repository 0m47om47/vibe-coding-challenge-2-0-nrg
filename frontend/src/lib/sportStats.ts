import type { Sport } from "@/types";

export interface StatField {
  key: string;
  label: string;
}

// What the coach records per player in a match, for each sport. Same table as backend/src/constants.js (AGENTS.md §4).
export const SPORT_STATS: Record<Sport, StatField[]> = {
  Football: [{ key: "goals", label: "Goals" }, { key: "assists", label: "Assists" }],
  Cricket: [{ key: "runs", label: "Runs" }, { key: "wickets", label: "Wickets" }, { key: "catches", label: "Catches" }],
  Badminton: [{ key: "gamesWon", label: "Games won" }, { key: "pointsWon", label: "Points won" }],
  Volleyball: [{ key: "points", label: "Points" }, { key: "spikes", label: "Spikes" }, { key: "blocks", label: "Blocks" }, { key: "aces", label: "Aces" }],
  Kabaddi: [{ key: "raidPoints", label: "Raid points" }, { key: "tacklePoints", label: "Tackle points" }],
  Hockey: [{ key: "goals", label: "Goals" }, { key: "assists", label: "Assists" }],
  "Table Tennis": [{ key: "gamesWon", label: "Games won" }, { key: "pointsWon", label: "Points won" }],
};

export type StatLine = Record<string, number>;

const SINGULAR: Record<string, string> = {
  goals: "goal", assists: "assist", runs: "run", wickets: "wicket", catches: "catch",
  "games won": "game won", "points won": "point won", points: "point", spikes: "spike",
  blocks: "block", aces: "ace", "raid points": "raid point", "tackle points": "tackle point",
};

/** "1 goal", "2 goals". */
export const statText = (f: StatField, n: number) => {
  const label = f.label.toLowerCase();
  return `${n} ${n === 1 ? (SINGULAR[label] ?? label) : label}`;
};

/** Sum each stat of the sport over the given match lines. */
export function totalStats(sport: Sport, lines: StatLine[]): { field: StatField; total: number; average: number }[] {
  return SPORT_STATS[sport].map((field) => {
    const total = lines.reduce((n, l) => n + (l[field.key] ?? 0), 0);
    return { field, total, average: lines.length ? Math.round((total / lines.length) * 10) / 10 : 0 };
  });
}

export const SQUAD_SIZE = 5;

// The "match score" a trial squad is ranked by, per sport. Same table as SCORE_STATS in backend/src/constants.js.
export const SCORE_STATS: Record<Sport, { keys: string[]; one: string; many: string }> = {
  Football: { keys: ["goals"], one: "goal", many: "goals" },
  Cricket: { keys: ["runs"], one: "run", many: "runs" },
  Badminton: { keys: ["pointsWon"], one: "point won", many: "points won" },
  Volleyball: { keys: ["points"], one: "point", many: "points" },
  Kabaddi: { keys: ["raidPoints", "tacklePoints"], one: "raid and tackle point", many: "raid and tackle points" },
  Hockey: { keys: ["goals"], one: "goal", many: "goals" },
  "Table Tennis": { keys: ["pointsWon"], one: "point won", many: "points won" },
};

/** "59.5 runs a match", or "No score". */
export const averageText = (sport: Sport, average: number | null) =>
  average === null ? "No score" : `${average} ${average === 1 ? SCORE_STATS[sport].one : SCORE_STATS[sport].many} a match`;
