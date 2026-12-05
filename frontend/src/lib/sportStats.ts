import type { Player, Sport } from "@/types";

export interface StatField {
  key: string;
  label: string;
}

// What the coach records per player in a match, for each sport. Same table as backend/src/constants.js (AGENTS.md §4).
export const SPORT_STATS: Record<Sport, StatField[]> = {
  Football: [{ key: "goals", label: "Goals" }, { key: "assists", label: "Assists" }, { key: "tackles", label: "Tackles" }, { key: "saves", label: "Saves" }],
  Cricket: [{ key: "runs", label: "Runs" }, { key: "wickets", label: "Wickets" }, { key: "catches", label: "Catches" }],
  Badminton: [{ key: "gamesWon", label: "Games won" }, { key: "pointsWon", label: "Points won" }],
  Volleyball: [{ key: "points", label: "Points" }, { key: "spikes", label: "Spikes" }, { key: "blocks", label: "Blocks" }, { key: "aces", label: "Aces" }],
  Kabaddi: [{ key: "raidPoints", label: "Raid points" }, { key: "tacklePoints", label: "Tackle points" }],
  Hockey: [{ key: "goals", label: "Goals" }, { key: "assists", label: "Assists" }, { key: "tackles", label: "Tackles" }, { key: "saves", label: "Saves" }],
  "Table Tennis": [{ key: "gamesWon", label: "Games won" }, { key: "pointsWon", label: "Points won" }],
};

export type StatLine = Record<string, number>;

const SINGULAR: Record<string, string> = {
  goals: "goal", assists: "assist", runs: "run", wickets: "wicket", catches: "catch",
  "games won": "game won", "points won": "point won", points: "point", spikes: "spike",
  blocks: "block", aces: "ace", tackles: "tackle", saves: "save", "raid points": "raid point", "tackle points": "tackle point",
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

/** A player has a main sport and may have a second one. Same rules as backend/src/utils/sports.js. */
export const sportsOf = (p: Pick<Player, "sport" | "secondSport">): Sport[] => (p.secondSport ? [p.sport, p.secondSport] : [p.sport]);
export const plays = (p: Pick<Player, "sport" | "secondSport">, sport: Sport) => sportsOf(p).includes(sport);
export const positionIn = (p: Pick<Player, "sport" | "secondSport" | "position" | "secondPosition">, sport: Sport) =>
  sport === p.sport ? p.position : sport === p.secondSport ? p.secondPosition : undefined;
/** "Cricket, Batsman and Kabaddi, Raider". */
export const sportsText = (p: Pick<Player, "sport" | "secondSport" | "position" | "secondPosition">) =>
  sportsOf(p).map((s) => (positionIn(p, s) ? `${s}, ${positionIn(p, s)}` : s)).join(" and ");

// Positions per sport: the stats that matter for each one. Same table as POSITIONS in backend/src/constants.js.
export const POSITIONS: Record<Sport, Record<string, string[]>> = {
  Football: { Forward: ["goals"], Midfielder: ["assists"], Defender: ["tackles"], Goalkeeper: ["saves"] },
  Cricket: { Batsman: ["runs"], Bowler: ["wickets"], "All-rounder": ["runs", "wickets"], Wicketkeeper: ["catches"] },
  Badminton: {},
  Volleyball: { Attacker: ["spikes"], Blocker: ["blocks"], Server: ["aces"], "All-rounder": ["points", "spikes", "blocks", "aces"] },
  Kabaddi: { Raider: ["raidPoints"], Defender: ["tacklePoints"], "All-rounder": ["raidPoints", "tacklePoints"] },
  Hockey: { Forward: ["goals"], Midfielder: ["assists"], Defender: ["tackles"], Goalkeeper: ["saves"] },
  "Table Tennis": {},
};

/** "2.5 wickets", or "No wickets recorded". For tags that sit under a line saying the numbers are per match. */
export function focusValue(sport: Sport, key: string, average: number | null) {
  const field = SPORT_STATS[sport].find((f) => f.key === key) ?? { key, label: key };
  return average === null ? `No ${field.label.toLowerCase()} recorded` : statText(field, average);
}

/** "2.5 wickets a match", or "No wickets recorded". */
export function focusText(sport: Sport, key: string, average: number | null) {
  const value = focusValue(sport, key, average);
  return average === null ? value : `${value} a match`;
}
