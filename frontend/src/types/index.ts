// Copy of the contract in AGENTS.md §4. Change it there first, with the backend owner.

export type Role = "coach" | "player" | "scout";
export type Mark = "present" | "absent";
export const SPORTS = ["Football", "Cricket", "Badminton", "Volleyball", "Kabaddi", "Hockey", "Table Tennis"] as const;
export type Sport = (typeof SPORTS)[number];

// The academy a signed-in user belongs to. Every list and form only shows this academy's data and sports.
export interface AcademySummary {
  id: string;
  name: string;
  town?: string;
  sports: Sport[]; // the sports this academy runs, in the standard SPORTS order
}

export interface SessionUser {
  id: string;
  username: string;
  role: Role;
  playerId?: string; // only for role "player"
  academy: AcademySummary;
}

// GET /api/academies (public): what a scout picks from when asking for access.
export interface AcademyListItem {
  id: string;
  name: string;
  town?: string;
}

// GET /api/users/coaches (coach only): the coaches of the coach's own academy.
export interface CoachAccount {
  id: string;
  username: string;
  you: boolean; // the signed-in coach
  createdAt: string; // ISO date-time
}

export interface Player {
  id: string;
  name: string;
  age: number;
  sport: Sport;
  position?: string; // one of POSITIONS[sport] in lib/sportStats.ts, set by the coach. Absent when not set
  dateOfBirth?: string; // YYYY-MM-DD, set by the coach. When set, age is worked out from it. Never sent to a scout
  secondSport?: Sport; // optional, never the same as sport. Set by the coach
  secondPosition?: string; // one of POSITIONS[secondSport]. Absent when not set
  photoUrl?: string; // https Cloudinary URL, or a data URL in mock mode. Absent when no photo
  heightCm?: number; // whole number, 50 to 250. Absent when not set
  weightKg?: number; // whole number, 10 to 250. Absent when not set
  nationality?: string; // 2 to 56 characters. Absent when not set
}

// Sent to PATCH /api/players/:id. Every field is optional. null clears the value.
export interface PlayerProfileUpdate {
  dateOfBirth?: string | null; // coach only
  position?: string | null; // coach only
  secondSport?: Sport | null; // coach only
  secondPosition?: string | null; // coach only
  photoUrl?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  nationality?: string | null;
}

// Returned by GET /api/players/:id/history. Same visibility as GET /api/players/:id.
export interface PlayerHistory {
  sessions: { id: string; date: string; sport: Sport; mark: Mark }[]; // closed sessions, oldest first
  matches: { id: string; date: string; opponent: string; stats: Record<string, number> }[]; // newest first
  // The academy's best in this sport, no names: most matches by one player, and the highest per-match average of each stat.
  peers: { matches: number; best: Record<string, number> };
}

// Returned by POST /api/players/:id/photo-signature: what the browser needs to upload to Cloudinary.
export interface PhotoUploadTicket {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  overwrite: "true";
  invalidate: "true";
  allowedFormats: string;
}

// A scout account, as the coach sees it (GET /api/users/scouts).
export interface ScoutAccount {
  id: string;
  email: string;
  status: "pending" | "active"; // pending = signed up by email, waiting for the coach
  createdAt: string; // ISO date-time
}

export interface PlayerStats extends Player {
  sessionsHeld: number;
  sessionsPresent: number;
  attendancePct: number; // 0 to 100, rounded to 1 decimal
  matchesPlayed: number;
  ready: boolean;
}

export interface AttendanceEntry {
  playerId: string;
  playerName: string;
  mark: Mark | null; // null = not marked yet
}

export interface PracticeSession {
  id: string;
  date: string; // YYYY-MM-DD
  sport: Sport;
  status: "open" | "closed";
  attendance: AttendanceEntry[];
}

export interface ScoreEntry {
  playerId: string;
  playerName: string;
  stats: Record<string, number>; // keys from the sport's stat table (AGENTS.md §4)
}

export interface Match {
  id: string;
  date: string; // YYYY-MM-DD
  sport: Sport;
  opponent: string;
  scores: ScoreEntry[];
}

export type SquadStatus = "draft" | "locked";

// A trial squad of up to five for one sport on one date. A scout only ever receives members who are Ready.
export interface Squad {
  id: string;
  date: string; // YYYY-MM-DD
  sport: Sport;
  status: SquadStatus;
  short: boolean; // fewer than 5 names
  members: SquadMember[]; // best average first
}

// A stat that matters for a player's position. highlight marks the one to read first.
export interface FocusStat {
  key: string;
  average: number | null; // per match. null = never recorded
  highlight: boolean;
}

export interface SquadMember {
  playerId: string;
  playerName: string;
  position?: string;
  focus: FocusStat[]; // empty when no position is set
  average: number | null; // average match score when the squad was last saved (frozen once locked). null = no score
  ready: boolean; // Ready now
}

// A Ready player of the sport, with the average the ranking uses.
export interface SquadCandidate {
  playerId: string;
  playerName: string;
  position?: string;
  focus: FocusStat[];
  average: number | null;
  attendancePct: number;
  matchesPlayed: number;
}

// One squad as the coach sees it: also who could be brought in (empty once locked).
export interface SquadDetail extends Squad {
  available: SquadCandidate[];
  elsewhere: SquadElsewhere[]; // empty once locked
}

// A Ready player of the sport who is already in another sport's squad on that date.
export interface SquadElsewhere extends SquadCandidate {
  squadSport: Sport;
  squadStatus: SquadStatus;
}

// GET /api/squads/preview (coach): the ranking for a sport and date, nothing saved.
export interface SquadPreview {
  date: string;
  sport: Sport;
  short: boolean;
  picks: SquadCandidate[]; // the top five Ready players
  out: SquadCandidate[]; // Ready, but below the top five
  elsewhere: SquadElsewhere[]; // Ready, but already in another squad that date
  squadId?: string; // set when a squad for this sport and date already exists
}

// GET /api/squads/mine (player): their own result only.
export interface SquadResult {
  id: string;
  date: string;
  sport: Sport;
  status: SquadStatus;
  in: boolean;
  average: number | null;
  elsewhere?: Sport; // out, and in this sport's squad on the same date
}

export interface ApiError {
  error: string; // human readable message, shown to the user as is
  details?: unknown; // e.g. { refused: [{ playerId, playerName, reason }] }
}

export interface RefusedPlayer {
  playerId: string;
  playerName: string;
  reason: string;
}
