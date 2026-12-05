// npm run seed        -> wipes the database, loads Dumka Sports Academy (coach, scout, 22 players in 7 sports with sessions
//                        and matches) and a second, small academy (Ranchi Hockey Academy) to show the two are kept apart
// npm run seed:empty  -> wipes the database, loads only Dumka Sports Academy with its coach and scout accounts
// npm run seed:missing -> wipes nothing: adds each demo academy (with all its data) only if no academy of that name
//                         exists yet. If Dumka already exists, it only adds the trial squad players it is missing, with
//                         their own marks and score lines, and fills in seeded positions, tackles and saves where they are
//                         missing. Safe on the live database: no existing value is changed or removed.
// Data matches AGENTS.md §9.
import "dotenv/config";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../src/db.js";
import User from "../src/models/User.js";
import Academy from "../src/models/Academy.js";
import { SPORTS } from "../src/constants.js";
import Player from "../src/models/Player.js";
import Session from "../src/models/Session.js";
import Match from "../src/models/Match.js";
import Squad from "../src/models/Squad.js";

const report = [];
const emptyOnly = process.argv.includes("--empty");
const addMissing = process.argv.includes("--add-missing");
const hash = (pw) => bcrypt.hash(pw, 10);

// Same four practice days for every sport. P = present, A = absent.
const DAYS = ["2026-10-25", "2026-10-27", "2026-10-29", "2026-11-01"];
// Each match: [dayIndex, opponent, { player: stats }]. Only players present that day may be listed.
const SQUADS = {
  Football: {
    players: [
      ["Aarav", 19, 172, 61, "PPPP"],
      ["Bina", 18, 165, 54, "APPP"],
      ["Chandan", 20, 176, 66, "PPAA"],
    ],
    matches: [
      [2, "Dumka Strikers", { Aarav: { goals: 2, assists: 0, tackles: 1, saves: 0 }, Bina: { goals: 1, assists: 1, tackles: 3, saves: 0 } }],
      [3, "Santhal Pargana FC", { Aarav: { goals: 1, assists: 1, tackles: 0, saves: 0 }, Bina: { goals: 0, assists: 0, tackles: 2, saves: 0 } }],
    ],
  },
  Cricket: {
    players: [
      ["Dev", 19, 175, 64, "PPPP"],
      ["Esha", 18, 160, 50, "PPPA"],
      ["Farhan", 21, 178, 70, "APAP"],
      ["Rohan", 20, 180, 73, "PPPP"],
      ["Sneha", 19, 166, 55, "PPPP"],
      ["Meera", 18, 163, 53, "PPPP"],
      ["Amit", 21, 172, 66, "PPPA"],
    ],
    matches: [
      [1, "Deoghar Blasters", { Dev: { runs: 48, wickets: 1, catches: 1 }, Esha: { runs: 22, wickets: 3, catches: 0 }, Farhan: { runs: 0, wickets: 0, catches: 0 }, Rohan: { runs: 55, wickets: 0, catches: 1 }, Sneha: { runs: 36, wickets: 1, catches: 0 }, Meera: { runs: 33, wickets: 2, catches: 1 }, Amit: { runs: 5, wickets: 1, catches: 0 } }],
      [2, "Godda Giants", { Dev: { runs: 71, wickets: 0, catches: 2 }, Esha: { runs: 9, wickets: 2, catches: 1 }, Rohan: { runs: 41, wickets: 1, catches: 0 }, Sneha: { runs: 44, wickets: 0, catches: 2 }, Meera: { runs: 31, wickets: 1, catches: 0 }, Amit: { runs: 7, wickets: 2, catches: 1 } }],
    ],
  },
  Badminton: {
    players: [
      ["Gita", 18, 158, 48, "PPPP"],
      ["Harsh", 19, 172, 60, "PPPA"],
    ],
    matches: [
      [1, "Dumka Smashers", { Gita: { gamesWon: 2, pointsWon: 42 }, Harsh: { gamesWon: 1, pointsWon: 37 } }],
      [3, "Jamtara Shuttlers", { Gita: { gamesWon: 2, pointsWon: 44 } }],
    ],
  },
  Volleyball: {
    players: [
      ["Indu", 19, 170, 56, "PPPP"],
      ["Jay", 20, 183, 72, "PAPP"],
      ["Ritu", 18, 171, 57, "PPPP"],
      ["Sameer", 21, 186, 76, "PPPP"],
    ],
    matches: [
      [2, "Pakur Spikers", { Indu: { points: 14, spikes: 9, blocks: 2, aces: 1 }, Jay: { points: 18, spikes: 12, blocks: 4, aces: 0 }, Ritu: { points: 9, spikes: 5, blocks: 1, aces: 3 }, Sameer: { points: 16, spikes: 11, blocks: 3, aces: 1 } }],
      [3, "Sahibganj Net Club", { Indu: { points: 11, spikes: 6, blocks: 3, aces: 2 }, Jay: { points: 15, spikes: 10, blocks: 2, aces: 1 }, Ritu: { points: 13, spikes: 8, blocks: 2, aces: 1 }, Sameer: { points: 12, spikes: 7, blocks: 4, aces: 0 } }],
    ],
  },
  Kabaddi: {
    players: [
      ["Kiran", 21, 174, 69, "PPPP"],
      ["Lakshmi", 19, 163, 55, "PPAA"],
    ],
    matches: [
      [1, "Santhal Raiders", { Kiran: { raidPoints: 9, tacklePoints: 2 }, Lakshmi: { raidPoints: 4, tacklePoints: 5 } }],
      [3, "Rajmahal Bulls", { Kiran: { raidPoints: 12, tacklePoints: 1 } }],
    ],
  },
  Hockey: {
    players: [
      ["Manoj", 20, 176, 65, "PPPP"],
      ["Nisha", 18, 161, 52, "PPPP"],
    ],
    matches: [
      [2, "Ranchi Sticks", { Manoj: { goals: 1, assists: 2, tackles: 4, saves: 0 }, Nisha: { goals: 2, assists: 0, tackles: 1, saves: 0 } }],
      [3, "Bokaro Hawks", { Manoj: { goals: 0, assists: 1, tackles: 3, saves: 0 }, Nisha: { goals: 1, assists: 1, tackles: 0, saves: 0 } }],
    ],
  },
  "Table Tennis": {
    players: [
      ["Omkar", 18, 160, 47, "PPAP"],
      ["Pooja", 19, 155, 45, "PPPP"],
    ],
    matches: [
      [1, "Dumka TT Club", { Omkar: { gamesWon: 3, pointsWon: 41 }, Pooja: { gamesWon: 2, pointsWon: 35 } }],
      [3, "Giridih Paddles", { Omkar: { gamesWon: 1, pointsWon: 22 }, Pooja: { gamesWon: 3, pointsWon: 39 } }],
    ],
  },
};

// Position of each seeded player. Badminton and Table Tennis have none.
const PLAYER_POSITIONS = {
  Aarav: "Forward", Bina: "Midfielder", Chandan: "Goalkeeper",
  Dev: "Batsman", Esha: "Bowler", Farhan: "Wicketkeeper", Rohan: "Batsman", Sneha: "All-rounder", Meera: "All-rounder", Amit: "Bowler",
  Indu: "All-rounder", Jay: "Attacker", Ritu: "Server", Sameer: "Blocker",
  Kiran: "Raider", Lakshmi: "All-rounder",
  Manoj: "Midfielder", Nisha: "Forward",
  Sahil: "Goalkeeper", Tanvi: "Defender",
};

// One player with two sports, to show that a squad in one sport takes them out of the other that day.
const SECOND_SPORTS = { Dev: { secondSport: "Kabaddi", secondPosition: "Raider" } };

async function addSecondSports(academyId) {
  const added = [];
  for (const [name, second] of Object.entries(SECOND_SPORTS)) {
    const r = await Player.updateOne({ academyId, name, sport: { $ne: second.secondSport }, secondSport: { $exists: false } }, { $set: second });
    if (r.modifiedCount) added.push(`${name} (${second.secondSport})`);
  }
  return added;
}

// For a database seeded before positions, tackles and saves existed: fills them in only where they are missing.
async function fillPositions() {
  let filled = 0;
  const academies = await Academy.find({ nameKey: { $in: ["dumka sports academy", "ranchi hockey academy"] } }).lean();
  for (const academy of academies) {
    for (const [name, position] of Object.entries(PLAYER_POSITIONS)) {
      const r = await Player.updateOne({ academyId: academy._id, name, position: { $exists: false } }, { $set: { position } });
      filled += r.modifiedCount;
    }
    for (const [sport, squad] of Object.entries(SQUADS)) {
      for (const [dayIndex, opponent, lines] of squad.matches) {
        for (const [name, stats] of Object.entries(lines)) {
          if (stats.tackles === undefined) continue;
          const player = await Player.findOne({ academyId: academy._id, name, sport }).lean();
          if (!player) continue;
          const r = await Match.updateOne(
            { academyId: academy._id, sport, date: DAYS[dayIndex], opponent, scores: { $elemMatch: { player: player._id, "stats.tackles": { $exists: false } } } },
            { $set: { "scores.$.stats.tackles": stats.tackles, "scores.$.stats.saves": stats.saves } }
          );
          filled += r.modifiedCount;
        }
      }
    }
  }
  return filled;
}

// Players added for the trial squad checks (AGENTS.md §9): six Ready cricketers and exactly four Ready in volleyball.
const SQUAD_ADDITIONS = ["Rohan", "Sneha", "Meera", "Amit", "Ritu", "Sameer"];

// Into a Dumka academy seeded earlier: adds each of those players if missing, with their own marks and score lines
// on the seeded days. Skips a player whose name or username is already used. Nothing existing is changed or removed.
async function addSquadPlayers(academyId) {
  const added = [];
  for (const [sport, squad] of Object.entries(SQUADS)) {
    for (const [name, age, heightCm, weightKg, pattern] of squad.players) {
      if (!SQUAD_ADDITIONS.includes(name)) continue;
      const username = name.toLowerCase();
      if (await Player.exists({ academyId, name, sport })) continue;
      if (await User.exists({ username })) continue;
      const p = await Player.create({ academyId, name, age, sport, position: PLAYER_POSITIONS[name], heightCm, weightKg, nationality: "India" });
      await User.create({ username, passwordHash: await hash(`${username}123`), role: "player", playerId: p._id, academyId });
      for (const [i, date] of DAYS.entries()) {
        await Session.updateOne(
          { academyId, sport, date, status: "closed" },
          { $push: { attendance: { player: p._id, mark: pattern[i] === "P" ? "present" : "absent" } } }
        );
      }
      for (const [dayIndex, opponent, lines] of squad.matches) {
        if (!lines[name]) continue;
        await Match.updateOne({ academyId, sport, date: DAYS[dayIndex], opponent }, { $push: { scores: { player: p._id, stats: lines[name] } } });
      }
      added.push(name);
    }
  }
  return added;
}

await connectDB();
if (!addMissing) {
  await Promise.all([Academy.deleteMany({}), User.deleteMany({}), Player.deleteMany({}), Session.deleteMany({}), Match.deleteMany({}), Squad.deleteMany({})]);
}
await Promise.all([Academy.syncIndexes(), User.syncIndexes(), Session.syncIndexes(), Squad.syncIndexes()]); // unique indexes, and drop old ones

const haveDumka = addMissing && (await Academy.exists({ nameKey: "dumka sports academy" }));
if (haveDumka) {
  const added = await addSquadPlayers(haveDumka._id);
  if (added.length) report.push(`${added.join(", ")} into Dumka Sports Academy`);
} else {
const dumka = await Academy.create({ name: "Dumka Sports Academy", nameKey: "dumka sports academy", town: "Dumka", sports: SPORTS });
const academyId = dumka._id;

await User.create([
  { username: "coach", passwordHash: await hash("coach123"), role: "coach", academyId },
  { username: "scout", passwordHash: await hash("scout123"), role: "scout", academyId },
]);

if (!emptyOnly) {
  // A scout who signed up by email and is waiting for the coach to approve (Profiles > Scout access).
  await User.create({ username: "new.scout@example.com", email: "new.scout@example.com", passwordHash: await hash("scout123"), role: "scout", status: "pending", academyId });

  let playerCount = 0;
  let sessionCount = 0;
  let matchCount = 0;
  for (const [sport, squad] of Object.entries(SQUADS)) {
    const created = {};
    for (const [name, age, heightCm, weightKg] of squad.players) {
      const p = await Player.create({ academyId, name, age, sport, position: PLAYER_POSITIONS[name], heightCm, weightKg, nationality: "India" });
      created[name] = p;
      playerCount++;
      const username = name.toLowerCase();
      await User.create({ username, passwordHash: await hash(`${username}123`), role: "player", playerId: p._id, academyId });
    }
    for (const [i, date] of DAYS.entries()) {
      await Session.create({
        academyId,
        date,
        sport,
        status: "closed",
        attendance: squad.players.map(([name, , , , pattern]) => ({
          player: created[name]._id,
          mark: pattern[i] === "P" ? "present" : "absent",
        })),
      });
      sessionCount++;
    }
    for (const [dayIndex, opponent, lines] of squad.matches) {
      await Match.create({
        academyId,
        date: DAYS[dayIndex],
        sport,
        opponent,
        scores: Object.entries(lines).map(([name, stats]) => ({ player: created[name]._id, stats })),
      });
      matchCount++;
    }
  }
  report.push(`Dumka Sports Academy (${playerCount} players in 7 sports, ${sessionCount} sessions, ${matchCount} matches)`);
}
if (emptyOnly) report.push("Dumka Sports Academy with its coach and scout only");
}

const haveRanchi = addMissing && (await Academy.exists({ nameKey: "ranchi hockey academy" }));
if (!emptyOnly && !haveRanchi) {
  // A second academy, so it is easy to see that coaches, scouts and players only ever see their own academy.
  const ranchi = await Academy.create({ name: "Ranchi Hockey Academy", nameKey: "ranchi hockey academy", town: "Ranchi", sports: ["Hockey", "Football"] });
  await User.create({ username: "ranchi", passwordHash: await hash("ranchi123"), role: "coach", academyId: ranchi._id });
  for (const [name, age, sport] of [["Sahil", 19, "Hockey"], ["Tanvi", 20, "Hockey"]]) {
    const p = await Player.create({ academyId: ranchi._id, name, age, sport, position: PLAYER_POSITIONS[name], nationality: "India" });
    const username = name.toLowerCase();
    await User.create({ username, passwordHash: await hash(`${username}123`), role: "player", playerId: p._id, academyId: ranchi._id });
  }

  report.push("Ranchi Hockey Academy (a coach and 2 players)");
}

const dumkaNow = await Academy.findOne({ nameKey: "dumka sports academy" }).lean();
const seconds = dumkaNow ? await addSecondSports(dumkaNow._id) : [];
if (seconds.length) report.push(`a second sport for ${seconds.join(", ")}`);

if (addMissing) {
  const filled = await fillPositions();
  if (filled) report.push(`${filled} missing positions and stats`);
}

console.log(report.length ? `Seeded ${report.join(" and ")}.` : "Nothing to add: the demo academies are already there.");
await disconnectDB();
