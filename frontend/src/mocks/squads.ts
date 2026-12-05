// Demo mode for the trial squad routes: the same rules as backend/src/routes/squads.js and services/squad.js.
import { SCORE_STATS, SQUAD_SIZE } from "@/lib/sportStats";
import { SPORTS, type PlayerStats, type Squad, type SquadCandidate, type SquadDetail, type Sport } from "@/types";
import type { MockAcademy, MockDb, MockPlayer, MockSquad, MockUser } from "./data";
import type { MockResponse } from "./server";

interface Context {
  method: string;
  seg: string[]; // ["squads", ...]
  q: URLSearchParams;
  body: Record<string, unknown>;
  me: MockUser;
  db: MockDb; // everything, for adding and removing
  d: MockDb; // the signed-in academy only
  academy: MockAcademy;
  stats: (p: MockPlayer) => PlayerStats;
  newId: () => string;
  save: () => void;
}

type Ranked = PlayerStats & { average: number | null };

const ok = (body: unknown, status = 200): MockResponse => ({ status, body });
const fail = (status: number, error: string): MockResponse => ({ status, body: { error } });
const forbidden = () => fail(403, "You are not allowed to do this.");
const locked = () => fail(409, "This squad is locked and can no longer be changed.");

const compare = (a: Ranked, b: Ranked) => {
  if (a.average !== b.average) {
    if (a.average === null) return 1;
    if (b.average === null) return -1;
    return b.average - a.average;
  }
  return b.attendancePct - a.attendancePct || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
};

// Every player of the sport with their average match score, best first.
function ranking(c: Context, sport: Sport): Ranked[] {
  const keys = SCORE_STATS[sport].keys;
  return c.d.players
    .filter((p) => p.sport === sport)
    .map((p) => {
      let total = 0;
      let played = 0;
      for (const m of c.d.matches) {
        if (m.sport !== sport) continue;
        const stats = m.scores.find((x) => x.playerId === p.id)?.stats;
        const recorded = keys.filter((k) => typeof stats?.[k] === "number");
        if (!stats || recorded.length === 0) continue;
        total += recorded.reduce((n, k) => n + stats[k], 0);
        played++;
      }
      return { ...c.stats(p), average: played ? Math.round((total / played) * 100) / 100 : null };
    })
    .sort(compare);
}

// Ids already in a squad on this date, with that squad's sport, leaving one squad out.
const takenOn = (c: Context, date: string, exceptId?: string) =>
  new Map(c.d.squads.filter((s) => s.date === date && s.id !== exceptId).flatMap((s) => s.members.map((m) => [m.playerId, s.sport] as const)));

const candidate = (p: Ranked): SquadCandidate => ({
  playerId: p.id,
  playerName: p.name,
  average: p.average,
  attendancePct: p.attendancePct,
  matchesPlayed: p.matchesPlayed,
});

function snapshot(ranked: Ranked[], ids: Set<string>) {
  const entry = (p: Ranked) => ({ playerId: p.id, average: p.average });
  return { members: ranked.filter((p) => ids.has(p.id)).map(entry), others: ranked.filter((p) => !ids.has(p.id)).map(entry) };
}

function squadOut(c: Context, s: MockSquad): Squad {
  const members = s.members
    .flatMap((m) => {
      const p = c.d.players.find((x) => x.id === m.playerId);
      return p ? [{ ...c.stats(p), average: m.average }] : [];
    })
    .filter((p) => c.me.role !== "scout" || p.ready)
    .sort(compare)
    .map((p) => ({ playerId: p.id, playerName: p.name, average: p.average, ready: p.ready }));
  return { id: s.id, date: s.date, sport: s.sport, status: s.status, short: members.length < SQUAD_SIZE, members };
}

function detail(c: Context, s: MockSquad): { squad: SquadDetail } {
  const taken = takenOn(c, s.date, s.id);
  const inSquad = new Set(s.members.map((m) => m.playerId));
  const available = s.status === "draft" ? ranking(c, s.sport).filter((p) => p.ready && !inSquad.has(p.id) && !taken.has(p.id)) : [];
  return { squad: { ...squadOut(c, s), available: available.map(candidate) } };
}

const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

function checkSportAndDate(c: Context, sport: unknown, date: unknown): MockResponse | null {
  if (!isDate(date)) return fail(400, "date must be a real date in YYYY-MM-DD format.");
  if (!SPORTS.includes(sport as Sport)) return fail(400, `sport must be one of: ${SPORTS.join(", ")}.`);
  if (!c.academy.sports.includes(sport as Sport)) return fail(400, `${c.academy.name} does not run ${String(sport)}. Add it in Academy settings first.`);
  return null;
}

// The same refusals as assertPickable in the backend. One squad per player per date is checked first.
function unpickable(c: Context, sport: Sport, date: string, playerId: string, ranked: Ranked[], taken: Map<string, Sport>): MockResponse | null {
  const player = c.d.players.find((p) => p.id === playerId);
  if (!player) return fail(404, "Player not found.");
  const other = taken.get(playerId);
  if (other) return fail(409, `${player.name} is already in the ${other} squad on ${date}. A player can be in only one squad per date.`);
  if (player.sport !== sport) return fail(400, `${player.name} plays ${player.sport}, not ${sport}.`);
  if (!ranked.find((p) => p.id === playerId)?.ready) return fail(400, `${player.name} is not Ready, so cannot be in a squad.`);
  return null;
}

export function squadRequest(c: Context): MockResponse {
  const { method, seg, q, body, me, d, db } = c;
  const [, first, action] = seg;
  const newestFirst = (a: MockSquad, b: MockSquad) => b.date.localeCompare(a.date);

  if (method === "GET" && !first) {
    if (me.role === "player") return forbidden();
    return ok({ squads: [...d.squads].sort(newestFirst).map((s) => squadOut(c, s)) });
  }

  if (method === "GET" && first === "mine") {
    if (me.role !== "player") return forbidden();
    const player = d.players.find((p) => p.id === me.playerId);
    if (!player) return ok({ results: [] });
    const today = ranking(c, player.sport).find((p) => p.id === player.id)?.average ?? null;
    const results = d.squads
      .filter((s) => s.sport === player.sport)
      .sort(newestFirst)
      .map((s) => {
        const member = s.members.find((m) => m.playerId === player.id);
        const saved = member ?? s.others.find((m) => m.playerId === player.id);
        return { id: s.id, date: s.date, sport: s.sport, status: s.status, in: !!member, average: saved ? saved.average : today };
      });
    return ok({ results });
  }

  if (me.role !== "coach") return forbidden();

  if (method === "GET" && first === "preview") {
    const sport = q.get("sport") as Sport;
    const date = q.get("date") as string;
    const bad = checkSportAndDate(c, sport, date);
    if (bad) return bad;
    const existing = d.squads.find((s) => s.sport === sport && s.date === date);
    const taken = takenOn(c, date, existing?.id);
    const pool = ranking(c, sport).filter((p) => p.ready && !taken.has(p.id));
    return ok({
      preview: {
        date,
        sport,
        short: pool.length < SQUAD_SIZE,
        picks: pool.slice(0, SQUAD_SIZE).map(candidate),
        out: pool.slice(SQUAD_SIZE).map(candidate),
        ...(existing ? { squadId: existing.id } : {}),
      },
    });
  }

  if (method === "POST" && !first) {
    const sport = body.sport as Sport;
    const date = body.date as string;
    const bad = checkSportAndDate(c, sport, date);
    if (bad) return bad;
    if (d.squads.some((s) => s.sport === sport && s.date === date)) return fail(409, `A ${sport} squad already exists on ${date}.`);
    const ranked = ranking(c, sport);
    const taken = takenOn(c, date);
    let chosen: string[];
    if (body.playerIds === undefined) {
      chosen = ranked.filter((p) => p.ready && !taken.has(p.id)).slice(0, SQUAD_SIZE).map((p) => p.id);
      if (chosen.length === 0) return fail(422, `No ${sport} player is Ready, so there is no squad to pick.`);
    } else {
      chosen = Array.isArray(body.playerIds) ? (body.playerIds as string[]) : [];
      if (chosen.length === 0) return fail(400, "Take at least one player in.");
      if (new Set(chosen).size !== chosen.length) return fail(400, "A player can appear only once in a squad.");
      if (chosen.length > SQUAD_SIZE) return fail(400, `A squad has ${SQUAD_SIZE} places.`);
      for (const id of chosen) {
        const refused = unpickable(c, sport, date, id, ranked, taken);
        if (refused) return refused;
      }
    }
    const squad: MockSquad = { id: c.newId(), academyId: c.academy.id, date, sport, status: "draft", ...snapshot(ranked, new Set(chosen)) };
    db.squads.push(squad);
    d.squads.push(squad);
    c.save();
    return ok(detail(c, squad), 201);
  }

  const squad = d.squads.find((s) => s.id === first);
  if (!squad) return fail(404, "Squad not found.");

  if (method === "GET" && !action) return ok(detail(c, squad));

  if (method === "PATCH" && !action) {
    if (squad.status === "locked") return locked();
    const outId = typeof body.out === "string" ? body.out : null;
    const inId = typeof body.in === "string" ? body.in : null;
    if (!outId && !inId) return fail(400, "Send the player to take out, the player to bring in, or both.");
    const ids = new Set(squad.members.map((m) => m.playerId));
    if (outId && !ids.delete(outId)) return fail(400, "That player is not in this squad.");
    const ranked = ranking(c, squad.sport);
    if (inId) {
      const refused = unpickable(c, squad.sport, squad.date, inId, ranked, takenOn(c, squad.date, squad.id));
      if (refused) return refused;
      if (squad.members.some((m) => m.playerId === inId)) return fail(409, `${d.players.find((p) => p.id === inId)!.name} is already in this squad.`);
      ids.add(inId);
    }
    if (ids.size > SQUAD_SIZE) return fail(400, `A squad has ${SQUAD_SIZE} places. Choose who comes out.`);
    if (ids.size === 0) return fail(400, "A squad needs at least one player. Discard the draft instead.");
    Object.assign(squad, snapshot(ranked, ids));
    c.save();
    return ok(detail(c, squad));
  }

  if (method === "POST" && action === "lock") {
    if (squad.status === "locked") return fail(409, "This squad is already locked.");
    const ranked = ranking(c, squad.sport);
    const ids = new Set(squad.members.map((m) => m.playerId));
    const lapsed = ranked.filter((p) => ids.has(p.id) && !p.ready);
    if (lapsed.length > 0) return fail(409, `No longer Ready: ${lapsed.map((p) => p.name).join(", ")}. Change them before locking.`);
    Object.assign(squad, snapshot(ranked, ids), { status: "locked" });
    c.save();
    return ok(detail(c, squad));
  }

  if (method === "DELETE" && !action) {
    if (squad.status === "locked") return locked();
    db.squads = db.squads.filter((s) => s.id !== squad.id);
    c.save();
    return ok({ ok: true });
  }

  return fail(404, "Not found.");
}
