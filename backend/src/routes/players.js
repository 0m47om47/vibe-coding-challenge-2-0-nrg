import { academyBest } from "../services/peers.js";
import { Router } from "express";
import bcrypt from "bcryptjs";
import Player from "../models/Player.js";
import User from "../models/User.js";
import Session from "../models/Session.js";
import Match from "../models/Match.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getPlayerStats } from "../services/stats.js";
import { cloudinaryConfig, createUploadTicket, isPlayerPhotoUrl } from "../services/cloudinary.js";
import { HttpError } from "../utils/httpError.js";
import { playerJSON } from "../utils/toJSON.js";
import { ageOf, ageOn, todayInIndia } from "../utils/age.js";
import { playsFilter, sportsOf, plays } from "../utils/sports.js";
import Squad from "../models/Squad.js";
import { assertAcademySport, assertUsername } from "../utils/academy.js";
import {
  assertBody,
  assertSport,
  assertString,
  assertPosition,
  assertDate,
  assertInt,
  isObjectId,
} from "../utils/validate.js";

const router = Router();
router.use(requireAuth);

// A scout sees a player's age, never the date of birth.
const forRole = (role, { dateOfBirth, ...p }) => (role === "scout" || !dateOfBirth ? p : { ...p, dateOfBirth });

// A real date in the past that makes an age the academy accepts.
function assertBirth(v) {
  const date = assertDate(v, "dateOfBirth");
  const age = ageOn(date);
  if (date > todayInIndia() || age < 3 || age > 100) throw new HttpError(400, "The date of birth must make the age 3 to 100.");
  return date;
}

// coach: everyone. scout: only Ready players. player: only themselves.
router.get("/", async (req, res) => {
  const { role, playerId, academyId } = req.user;
  const filter = { academyId };
  if (req.query.sport !== undefined) Object.assign(filter, playsFilter(assertSport(req.query.sport)));

  if (role === "player") {
    if (!isObjectId(playerId)) return res.json({ players: [] });
    filter._id = playerId;
  }

  let players = await getPlayerStats(filter);
  if (role === "scout") players = players.filter((p) => p.ready);
  res.json({ players: players.map((p) => forRole(role, p)) });
});

// The one visibility rule for a single player: coach any, player only themselves, scout only Ready.
async function visiblePlayer(req) {
  const { role, playerId } = req.user;
  const { id } = req.params;
  const notFound = new HttpError(404, "Player not found.");

  if (!isObjectId(id)) throw notFound;
  if (role === "player" && id !== playerId) throw notFound;

  const [player] = await getPlayerStats({ _id: id, academyId: req.user.academyId });
  if (!player || (role === "scout" && !player.ready)) throw notFound;
  return forRole(role, player);
}

router.get("/:id", async (req, res) => {
  res.json({ player: await visiblePlayer(req) });
});

// Closed sessions the player was marked in (oldest first) and matches they scored in (newest first).
router.get("/:id/history", async (req, res) => {
  const player = await visiblePlayer(req);
  // Match numbers differ per sport, so one of the player's sports at a time. Sessions cover both.
  const sport = req.query.sport === undefined ? player.sport : assertSport(req.query.sport);
  if (!plays(player, sport)) throw new HttpError(400, `${player.name} does not play ${sport}.`);
  const [sessions, matches, sportMatches] = await Promise.all([
    Session.find({ academyId: req.user.academyId, status: "closed", "attendance.player": player.id }).sort({ date: 1, createdAt: 1 }).lean(),
    Match.find({ academyId: req.user.academyId, sport, "scores.player": player.id }).sort({ date: -1, createdAt: -1 }).lean(),
    Match.find({ academyId: req.user.academyId, sport }).lean(), // "academy best" is within this academy
  ]);
  res.json({
    history: {
      sessions: sessions.filter((s) => sportsOf(player).includes(s.sport)).flatMap((s) => {
        const mark = s.attendance.find((a) => String(a.player) === player.id)?.mark;
        return mark ? [{ id: String(s._id), date: s.date, sport: s.sport, mark }] : [];
      }),
      matches: matches.map((m) => ({
        id: String(m._id),
        date: m.date,
        opponent: m.opponent,
        stats: { ...(m.scores.find((x) => String(x.player) === player.id).stats ?? {}) },
      })),
      peers: academyBest(sport, sportMatches),
    },
  });
});

function assertSecondSport(req, sport, v) {
  const second = assertAcademySport(req, v);
  if (second === sport) throw new HttpError(400, "The second sport must be different from the main sport.");
  return second;
}

// Adding a player also creates that player's login.
router.post("/", requireRole("coach"), async (req, res) => {
  const body = assertBody(req);
  const name = assertString(body.name, "name");
  const dateOfBirth = body.dateOfBirth == null || body.dateOfBirth === "" ? undefined : assertBirth(body.dateOfBirth);
  const age = dateOfBirth ? ageOn(dateOfBirth) : assertInt(body.age, "age", { min: 3, max: 100 });
  const sport = assertAcademySport(req, body.sport);
  const position = body.position == null || body.position === "" ? undefined : assertPosition(sport, body.position);
  const given = (v) => v != null && v !== "";
  const secondSport = given(body.secondSport) ? assertSecondSport(req, sport, body.secondSport) : undefined;
  if (!secondSport && given(body.secondPosition)) throw new HttpError(400, "Choose the second sport first.");
  const secondPosition = given(body.secondPosition) ? assertPosition(secondSport, body.secondPosition) : undefined;
  const username = assertUsername(body.username);
  const password = assertString(body.password, "password", { min: 6, max: 100 });

  const taken = () => new HttpError(409, `The username "${username}" is already taken.`);
  if (await User.exists({ username })) throw taken();

  const player = await Player.create({ academyId: req.user.academyId, name, age, dateOfBirth, sport, position, secondSport, secondPosition });
  try {
    await User.create({
      username,
      passwordHash: await bcrypt.hash(password, 10),
      role: "player",
      playerId: player._id,
      academyId: req.user.academyId,
    });
  } catch (err) {
    await Player.deleteOne({ _id: player._id });
    throw err.code === 11000 ? taken() : err;
  }
  res.status(201).json({ player: playerJSON(player) });
});

// ---- Profile and photo (AGENTS.md §3): a player changes only their own, the coach changes anyone's.
const canEdit = requireRole("coach", "player");

function ownedPlayerId(req) {
  const { role, playerId } = req.user;
  const { id } = req.params;
  const notFound = new HttpError(404, "Player not found.");
  if (!isObjectId(id)) throw notFound;
  if (role === "player" && id !== playerId) throw notFound;
  return id;
}

const NATIONALITY_RE = /^[\p{L}\p{M} .'’-]+$/u;

// Every field is optional. null clears it.
router.patch("/:id", canEdit, async (req, res) => {
  const id = ownedPlayerId(req);
  const body = assertBody(req);
  const $set = {};
  const $unset = {};
  const apply = (key, value) => (value === null ? ($unset[key] = "") : ($set[key] = value));

  if (body.dateOfBirth !== undefined) {
    if (req.user.role !== "coach") throw new HttpError(403, "Only the coach sets a player's date of birth.");
    if (body.dateOfBirth === null) {
      const current = await Player.findOne({ _id: id, academyId: req.user.academyId }).lean();
      if (!current) throw new HttpError(404, "Player not found.");
      apply("dateOfBirth", null);
      $set.age = ageOf(current); // keep the age as it stands today
    } else {
      apply("dateOfBirth", assertBirth(body.dateOfBirth));
      $set.age = ageOn(body.dateOfBirth);
    }
  }
  if (body.position !== undefined || body.secondSport !== undefined || body.secondPosition !== undefined) {
    if (req.user.role !== "coach") throw new HttpError(403, "Only the coach sets a player's sports and positions.");
    const current = await Player.findOne({ _id: id, academyId: req.user.academyId }).lean();
    if (!current) throw new HttpError(404, "Player not found.");
    if (body.position !== undefined) {
      apply("position", body.position === null ? null : assertPosition(current.sport, body.position));
    }
    let second = current.secondSport;
    if (body.secondSport !== undefined) {
      second = body.secondSport === null ? undefined : assertSecondSport(req, current.sport, body.secondSport);
      if (second !== current.secondSport) {
        if (current.secondSport) {
          const draft = await Squad.findOne({ academyId: req.user.academyId, sport: current.secondSport, status: "draft", "members.player": id }).lean();
          if (draft) {
            throw new HttpError(409, `${current.name} is in the draft ${draft.sport} squad on ${draft.date}. Take them out or discard it first.`);
          }
        }
        apply("secondSport", second ?? null);
        // A position belongs to its sport: changing the sport drops it unless a new one is sent.
        if (body.secondPosition === undefined && current.secondPosition) apply("secondPosition", null);
      }
    }
    if (body.secondPosition !== undefined) {
      if (body.secondPosition !== null && !second) throw new HttpError(400, "Choose the second sport first.");
      apply("secondPosition", body.secondPosition === null ? null : assertPosition(second, body.secondPosition));
    }
  }
  if (body.heightCm !== undefined) {
    apply("heightCm", body.heightCm === null ? null : assertInt(body.heightCm, "heightCm", { min: 50, max: 250 }));
  }
  if (body.weightKg !== undefined) {
    apply("weightKg", body.weightKg === null ? null : assertInt(body.weightKg, "weightKg", { min: 10, max: 250 }));
  }
  if (body.nationality !== undefined) {
    if (body.nationality === null) apply("nationality", null);
    else {
      const n = assertString(body.nationality, "nationality", { min: 2, max: 56 });
      if (!NATIONALITY_RE.test(n)) throw new HttpError(400, "nationality may only use letters, spaces, dot, dash and apostrophe.");
      apply("nationality", n);
    }
  }
  if (body.photoUrl !== undefined) {
    if (body.photoUrl === null) apply("photoUrl", null);
    else {
      const cfg = cloudinaryConfig();
      if (!cfg) throw new HttpError(503, "Photo upload is not set up yet. Ask the coach to add the Cloudinary keys.");
      if (!isPlayerPhotoUrl(body.photoUrl, id, cfg.cloudName)) {
        throw new HttpError(400, "photoUrl must be the photo you just uploaded for this player.");
      }
      apply("photoUrl", body.photoUrl);
    }
  }
  if (Object.keys($set).length + Object.keys($unset).length === 0) {
    throw new HttpError(400, "Send at least one of: dateOfBirth, position, secondSport, secondPosition, photoUrl, heightCm, weightKg, nationality.");
  }

  const update = {};
  if (Object.keys($set).length) update.$set = $set;
  if (Object.keys($unset).length) update.$unset = $unset;
  const result = await Player.updateOne({ _id: id, academyId: req.user.academyId }, update);
  if (result.matchedCount === 0) throw new HttpError(404, "Player not found.");

  const [player] = await getPlayerStats({ _id: id, academyId: req.user.academyId });
  res.json({ player });
});

// Everything the browser needs to upload one photo straight to Cloudinary.
router.post("/:id/photo-signature", canEdit, async (req, res) => {
  const id = ownedPlayerId(req);
  const cfg = cloudinaryConfig();
  if (!cfg) throw new HttpError(503, "Photo upload is not set up yet. Ask the coach to add the Cloudinary keys.");
  if (!(await Player.exists({ _id: id, academyId: req.user.academyId }))) throw new HttpError(404, "Player not found.");
  res.json({ ticket: createUploadTicket(id, cfg) });
});

export default router;
