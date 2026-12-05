import { Router } from "express";
import Squad from "../models/Squad.js";
import Player from "../models/Player.js";
import Match from "../models/Match.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getPlayerStats } from "../services/stats.js";
import { compareCandidates, pickSquad, withAverages } from "../services/squad.js";
import { SQUAD_SIZE } from "../constants.js";
import { HttpError } from "../utils/httpError.js";
import { plays, playsFilter, sportsOf } from "../utils/sports.js";
import { assertAcademySport } from "../utils/academy.js";
import { assertBody, assertDate, assertSport, assertObjectId, isObjectId } from "../utils/validate.js";

const router = Router();
router.use(requireAuth);
const coachOnly = requireRole("coach");

const LOCKED = () => new HttpError(409, "This squad is locked and can no longer be changed.");
const alreadyPicked = (name, sport, date) =>
  new HttpError(409, `${name} is already in the ${sport} squad on ${date}. A player can be in only one squad per date.`);

// Everyone of one sport in the academy, with Ready (from stats.js) and their average score.
async function sportTable(academyId, sport) {
  const [players, matches] = await Promise.all([
    getPlayerStats({ academyId, ...playsFilter(sport) }),
    Match.find({ academyId, sport }).lean(),
  ]);
  return { players, matches, ranked: withAverages(sport, players, matches) };
}

// Who is already in a squad of this academy on this date, leaving one squad out: Map id -> { sport, status }.
async function takenOn(academyId, date, exceptId) {
  const squads = await Squad.find({ academyId, date, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).lean();
  return new Map(squads.flatMap((s) => s.members.map((m) => [String(m.player), { sport: s.sport, status: s.status }])));
}

// Everyone named on these squads, even one who has since dropped the squad's sport.
const memberStats = (academyId, squads) =>
  getPlayerStats({ academyId, _id: { $in: squads.flatMap((s) => s.members.map((m) => m.player)) } });

const candidateJSON = (p) => ({
  playerId: p.id,
  playerName: p.name,
  ...(p.position ? { position: p.position } : {}),
  focus: p.focus,
  average: p.average,
  attendancePct: p.attendancePct,
  matchesPlayed: p.matchesPlayed,
});

// Ready players of the sport who cannot be picked because another squad already has them that date.
const elsewhereJSON = (ranked, taken) =>
  ranked
    .filter((p) => p.ready && taken.has(p.id))
    .map((p) => ({ ...candidateJSON(p), squadSport: taken.get(p.id).sport, squadStatus: taken.get(p.id).status }));

/**
 * Refuses a player who may not join a squad of this sport on this date. `ranked` is the sport's table,
 * `taken` the ids already in another squad that date. One squad per player per date is checked first.
 */
async function assertPickable({ academyId, sport, date }, playerId, ranked, taken) {
  const player = await Player.findOne({ _id: playerId, academyId }).lean();
  if (!player) throw new HttpError(404, "Player not found.");
  if (taken.has(playerId)) throw alreadyPicked(player.name, taken.get(playerId).sport, date);
  if (!plays(player, sport)) throw new HttpError(400, `${player.name} plays ${sportsOf(player).join(" and ")}, not ${sport}.`);
  if (!ranked.find((p) => p.id === playerId)?.ready) throw new HttpError(400, `${player.name} is not Ready, so cannot be in a squad.`);
  return player;
}

// The coach's own choice of names: one to five different ids.
function assertChoice(v) {
  if (!Array.isArray(v) || v.length === 0) throw new HttpError(400, "Take at least one player in.");
  const ids = v.map((id) => assertObjectId(id, "playerIds"));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "A player can appear only once in a squad.");
  if (ids.length > SQUAD_SIZE) throw new HttpError(400, `A squad has ${SQUAD_SIZE} places.`);
  return ids;
}

// The averages to save on a squad: its members, and everyone else in the sport.
function snapshot(ranked, memberIds) {
  const entry = (p) => ({ player: p.id, average: p.average, position: p.position, focus: p.focus });
  return {
    members: ranked.filter((p) => memberIds.has(p.id)).map(entry),
    others: ranked.filter((p) => !memberIds.has(p.id)).map(entry),
  };
}

/** A squad as the coach or scout sees it. A scout never receives a member who is not Ready. */
function squadJSON(squad, players, role) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const members = squad.members
    .flatMap((m) => {
      const p = byId.get(String(m.player));
      const focus = (m.focus ?? []).map(({ key, average, highlight }) => ({ key, average: average ?? null, highlight }));
      return p ? [{ ...p, average: m.average ?? null, position: m.position, focus }] : [];
    })
    .filter((p) => role !== "scout" || p.ready)
    .sort(compareCandidates)
    .map((p) => ({ playerId: p.id, playerName: p.name, ...(p.position ? { position: p.position } : {}), focus: p.focus, average: p.average, ready: p.ready }));
  return {
    id: String(squad._id),
    date: squad.date,
    sport: squad.sport,
    status: squad.status,
    short: members.length < SQUAD_SIZE,
    members,
  };
}

// What the coach gets for one squad: the squad, and who could still be brought in.
async function coachDetail(squad) {
  const [{ ranked }, players, taken] = await Promise.all([
    sportTable(squad.academyId, squad.sport),
    memberStats(squad.academyId, [squad]),
    takenOn(squad.academyId, squad.date, squad._id),
  ]);
  const inSquad = new Set(squad.members.map((m) => String(m.player)));
  const draft = squad.status === "draft";
  const available = draft ? ranked.filter((p) => p.ready && !inSquad.has(p.id) && !taken.has(p.id)) : [];
  return {
    squad: {
      ...squadJSON(squad, players, "coach"),
      available: available.map(candidateJSON),
      elsewhere: draft ? elsewhereJSON(ranked, taken) : [],
    },
  };
}

async function findSquad(req) {
  const { id } = req.params;
  const squad = isObjectId(id) ? await Squad.findOne({ _id: id, academyId: req.user.academyId }).lean() : null;
  if (!squad) throw new HttpError(404, "Squad not found.");
  return squad;
}

router.get("/", requireRole("coach", "scout"), async (req, res) => {
  const filter = { academyId: req.user.academyId };
  if (req.query.sport !== undefined) filter.sport = assertSport(req.query.sport);
  if (req.query.date !== undefined) filter.date = assertDate(req.query.date);
  const squads = await Squad.find(filter).sort({ date: -1, createdAt: -1 }).lean();
  const players = squads.length ? await memberStats(req.user.academyId, squads) : [];
  res.json({ squads: squads.map((s) => squadJSON(s, players, req.user.role)) });
});

// The ranking for a sport and date, without saving anything.
router.get("/preview", coachOnly, async (req, res) => {
  const date = assertDate(req.query.date);
  const sport = assertAcademySport(req, req.query.sport);
  const existing = await Squad.findOne({ academyId: req.user.academyId, sport, date }).lean();
  // For an existing squad the ranking is shown as it would be picked today, ignoring that squad itself.
  const [{ players, matches, ranked }, taken] = await Promise.all([
    sportTable(req.user.academyId, sport),
    takenOn(req.user.academyId, date, existing?._id),
  ]);
  const { picks, out, short } = pickSquad(sport, players, matches, new Set(taken.keys()));
  res.json({
    preview: {
      date,
      sport,
      short,
      picks: picks.map(candidateJSON),
      out: out.map(candidateJSON),
      elsewhere: elsewhereJSON(ranked, taken),
      ...(existing ? { squadId: String(existing._id) } : {}),
    },
  });
});

// A player's own results: in or out, and their own average. No other name is ever sent.
router.get("/mine", requireRole("player"), async (req, res) => {
  const { academyId, playerId } = req.user;
  const player = isObjectId(playerId) ? await Player.findOne({ _id: playerId, academyId }).lean() : null;
  if (!player) return res.json({ results: [] });
  const sports = sportsOf(player);
  const [squads, ...tables] = await Promise.all([
    Squad.find({ academyId, $or: [{ sport: { $in: sports } }, { "members.player": playerId }] })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
    ...sports.map((s) => sportTable(academyId, s)),
  ]);
  const today = new Map(sports.map((s, i) => [s, tables[i].ranked.find((p) => p.id === playerId)?.average ?? null]));
  const has = (s) => s.members.some((m) => String(m.player) === playerId);
  res.json({
    results: squads.map((s) => {
      const member = s.members.find((m) => String(m.player) === playerId);
      const saved = member ?? s.others.find((m) => String(m.player) === playerId);
      const other = member ? undefined : squads.find((o) => o.date === s.date && has(o)); // their squad that day
      return {
        id: String(s._id),
        date: s.date,
        sport: s.sport,
        status: s.status,
        in: Boolean(member),
        average: saved ? (saved.average ?? null) : (today.get(s.sport) ?? null), // not saved: they joined after the squad was
        ...(other ? { elsewhere: other.sport } : {}),
      };
    }),
  });
});

router.get("/:id", coachOnly, async (req, res) => {
  res.json(await coachDetail(await findSquad(req)));
});

// Pick: the players the coach chose, or the top five Ready players of the sport when no choice is sent.
router.post("/", coachOnly, async (req, res) => {
  const body = assertBody(req);
  const date = assertDate(body.date);
  const sport = assertAcademySport(req, body.sport);
  const { academyId } = req.user;

  const exists = () => new HttpError(409, `A ${sport} squad already exists on ${date}.`);
  if (await Squad.exists({ academyId, sport, date })) throw exists();

  const [{ players, matches, ranked }, taken] = await Promise.all([sportTable(academyId, sport), takenOn(academyId, date)]);
  let chosen;
  if (body.playerIds === undefined) {
    chosen = pickSquad(sport, players, matches, new Set(taken.keys())).picks.map((p) => p.id);
    if (chosen.length === 0) throw new HttpError(422, `No ${sport} player is Ready, so there is no squad to pick.`);
  } else {
    chosen = assertChoice(body.playerIds);
    for (const id of chosen) await assertPickable({ academyId, sport, date }, id, ranked, taken);
  }

  let created;
  try {
    created = await Squad.create({ academyId, date, sport, ...snapshot(ranked, new Set(chosen)) });
  } catch (err) {
    if (err.code !== 11000) throw err;
    throw err.keyPattern?.sport ? exists() : new HttpError(409, "That player is already in another squad on this date.");
  }
  res.status(201).json(await coachDetail(created.toObject()));
});

// Change a name while the squad is a draft: { out, in } swaps, { in } fills a free place, { out } removes.
router.patch("/:id", coachOnly, async (req, res) => {
  const squad = await findSquad(req);
  if (squad.status === "locked") throw LOCKED();

  const body = assertBody(req);
  const outId = body.out === undefined ? null : assertObjectId(body.out, "out");
  const inId = body.in === undefined ? null : assertObjectId(body.in, "in");
  if (!outId && !inId) throw new HttpError(400, "Send the player to take out, the player to bring in, or both.");

  const ids = new Set(squad.members.map((m) => String(m.player)));
  if (outId && !ids.delete(outId)) throw new HttpError(400, "That player is not in this squad.");

  const { ranked } = await sportTable(squad.academyId, squad.sport);
  if (inId) {
    const taken = await takenOn(squad.academyId, squad.date, squad._id); // other squads only
    const player = await assertPickable(squad, inId, ranked, taken);
    if (squad.members.some((m) => String(m.player) === inId)) throw new HttpError(409, `${player.name} is already in this squad.`);
    ids.add(inId);
  }
  if (ids.size > SQUAD_SIZE) throw new HttpError(400, `A squad has ${SQUAD_SIZE} places. Choose who comes out.`);
  if (ids.size === 0) throw new HttpError(400, "A squad needs at least one player. Discard the draft instead.");

  let result;
  try {
    // Only write if still the same draft (guards against a lock or another change racing this request).
    result = await Squad.updateOne(
      { _id: squad._id, status: "draft", updatedAt: squad.updatedAt },
      { $set: snapshot(ranked, ids) }
    );
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, "That player is already in another squad on this date.");
    throw err;
  }
  if (result.matchedCount === 0) throw new HttpError(409, "This squad changed while you were editing it. Load it again.");
  res.json(await coachDetail(await Squad.findById(squad._id).lean()));
});

// Lock: the names and averages stay as they are from now on.
router.post("/:id/lock", coachOnly, async (req, res) => {
  const squad = await findSquad(req);
  if (squad.status === "locked") throw new HttpError(409, "This squad is already locked.");

  const { ranked } = await sportTable(squad.academyId, squad.sport);
  const ids = new Set(squad.members.map((m) => String(m.player)));
  const lapsed = ranked.filter((p) => ids.has(p.id) && !p.ready);
  if (lapsed.length > 0) {
    throw new HttpError(409, `No longer Ready: ${lapsed.map((p) => p.name).join(", ")}. Change them before locking.`);
  }

  const result = await Squad.updateOne(
    { _id: squad._id, status: "draft", updatedAt: squad.updatedAt },
    { $set: { ...snapshot(ranked, ids), status: "locked" } }
  );
  if (result.matchedCount === 0) throw new HttpError(409, "This squad changed while you were locking it. Load it again.");
  res.json(await coachDetail(await Squad.findById(squad._id).lean()));
});

// Only a draft can be thrown away.
router.delete("/:id", coachOnly, async (req, res) => {
  const squad = await findSquad(req);
  const result = await Squad.deleteOne({ _id: squad._id, status: "draft" });
  if (result.deletedCount === 0) throw LOCKED();
  res.json({ ok: true });
});

export default router;
