// The trial squad checks, run through the real routes against a throwaway MongoDB held in memory.
// Everything is set up through the API, the way a coach would. The first run downloads a MongoDB binary.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server-core";

let mongo, server, base, disconnect, Squad;

async function startServer() {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri("squads-test");
  process.env.JWT_SECRET = "test-secret";
  const { default: app } = await import("../src/app.js");
  const db = await import("../src/db.js");
  disconnect = db.disconnectDB;
  await db.connectDB();
  ({ default: Squad } = await import("../src/models/Squad.js"));
  await Squad.init(); // the unique indexes exist before the first write
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
}

after(async () => {
  server?.close();
  await disconnect?.();
  await mongo?.stop();
});

// A signed-in browser: keeps the cookie it is given.
function client() {
  let cookie = "";
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie()[0];
    if (set) cookie = set.split(";")[0];
    return { status: res.status, body: await res.json() };
  };
}

const coach = client();
const id = {}; // player name -> id
const DAYS = ["2026-10-01", "2026-10-02"];
const SQUAD_DATE = "2026-11-10";
// Average runs: A 60, B 50, C 40, D 30, E 20, F 10. Z scores most but misses half the sessions.
const RUNS = { A: 60, B: 50, C: 40, D: 30, E: 20, F: 10, Z: 200 };
const SPIKERS = ["V1", "V2", "V3", "V4"]; // exactly four Ready

async function ok(res, status = 200) {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
}

async function addPlayer(name, sport) {
  const { player } = await ok(await coach("POST", "/players", { name, age: 19, sport, username: `p_${name.toLowerCase()}`, password: "secret123" }), 201);
  id[name] = player.id;
}

async function practise(sport, date, absent = []) {
  const { session } = await ok(await coach("POST", "/sessions", { date, sport }), 201);
  const marks = session.attendance.map((a) => ({ playerId: a.playerId, mark: absent.some((n) => id[n] === a.playerId) ? "absent" : "present" }));
  await ok(await coach("PATCH", `/sessions/${session.id}/attendance`, { marks }));
  await ok(await coach("POST", `/sessions/${session.id}/close`));
  return session;
}

const play = (sport, date, lines) =>
  coach("POST", "/matches", { date, sport, opponent: "Visitors", scores: Object.entries(lines).map(([n, stats]) => ({ playerId: id[n], stats })) });

const as = async (name) => {
  const who = client();
  await ok(await who("POST", "/auth/login", { username: name, password: "secret123" }));
  return who;
};

before(async () => {
  await startServer();
  await ok(await coach("POST", "/auth/register-academy", { academyName: "Test Academy", sports: ["Cricket", "Volleyball", "Football"], username: "boss", password: "secret123" }), 201);
  for (const n of Object.keys(RUNS)) await addPlayer(n, "Cricket");
  for (const n of SPIKERS) await addPlayer(n, "Volleyball");
  await addPlayer("Kick", "Football");

  await practise("Cricket", DAYS[0]);
  await practise("Cricket", DAYS[1], ["Z"]); // Z is on 50%
  await ok(await play("Cricket", DAYS[0], Object.fromEntries(Object.entries(RUNS).map(([n, runs]) => [n, { runs }]))), 201);
  const second = Object.fromEntries(Object.entries(RUNS).filter(([n]) => n !== "Z").map(([n, runs]) => [n, { runs }]));
  await ok(await play("Cricket", DAYS[1], second), 201);
  await practise("Cricket", "2026-10-03", ["Z"]);
  await ok(await play("Cricket", "2026-10-03", { A: { runs: 60 } }), 201);

  for (const d of DAYS) {
    await practise("Volleyball", d);
    await ok(await play("Volleyball", d, Object.fromEntries(SPIKERS.map((n, i) => [n, { points: 10 + i }]))), 201);
  }
  await practise("Football", DAYS[0]);
  await practise("Football", DAYS[1]);
  for (const d of DAYS) await ok(await play("Football", d, { Kick: { goals: 1 } }), 201);
}, { timeout: 600_000 });

let cricket; // the squad id

test("check 1: six Ready cricketers, the top five by average are in and the sixth is out", async () => {
  const { preview } = await ok(await coach("GET", `/squads/preview?sport=Cricket&date=${SQUAD_DATE}`));
  assert.deepEqual(preview.picks.map((p) => p.playerName), ["A", "B", "C", "D", "E"]);
  assert.deepEqual(preview.out.map((p) => p.playerName), ["F"]); // Z is not Ready, so is in neither list
  assert.equal(preview.short, false);

  const { squad } = await ok(await coach("POST", "/squads", { sport: "Cricket", date: SQUAD_DATE }), 201);
  cricket = squad.id;
  assert.deepEqual(squad.members.map((m) => [m.playerName, m.average]), [["A", 60], ["B", 50], ["C", 40], ["D", 30], ["E", 20]]);
  assert.deepEqual(squad.available.map((p) => p.playerName), ["F"]);
  assert.equal(squad.status, "draft");
  assert.equal((await coach("POST", "/squads", { sport: "Cricket", date: SQUAD_DATE })).status, 409);
});

test("check 2: four Ready make a squad of those four, and it says short", async () => {
  const { squad } = await ok(await coach("POST", "/squads", { sport: "Volleyball", date: "2026-11-11" }), 201);
  assert.deepEqual(squad.members.map((m) => m.playerName), ["V4", "V3", "V2", "V1"]);
  assert.equal(squad.short, true);
});

test("check 3: the same player in a second sport the same day is refused", async () => {
  const { squad } = await ok(await coach("POST", "/squads", { sport: "Football", date: SQUAD_DATE }), 201);
  const res = await coach("PATCH", `/squads/${squad.id}`, { in: id.A });
  assert.equal(res.status, 409);
  assert.match(res.body.error, /A is already in the Cricket squad on 2026-11-10/);

  // The database holds the rule too, even if a route were bypassed.
  const doc = await Squad.findById(squad.id).lean();
  await assert.rejects(Squad.updateOne({ _id: doc._id }, { $push: { members: { player: id.A } } }), { code: 11000 });
  await ok(await coach("DELETE", `/squads/${squad.id}`));
});

test("the coach can choose the names instead of taking the top five", async () => {
  const date = "2026-11-20";
  const choose = (names, sport = "Cricket", day = date) => coach("POST", "/squads", { sport, date: day, playerIds: names.map((n) => id[n]) });
  assert.equal((await choose([])).status, 400);
  assert.equal((await choose(["A", "A"])).status, 400);
  assert.equal((await choose(["A", "B", "C", "D", "E", "F"])).status, 400); // six
  assert.equal((await choose(["A", "Z"])).status, 400); // not Ready
  assert.equal((await choose(["A", "V1"])).status, 400); // other sport
  assert.equal((await coach("GET", `/squads?date=${date}`)).body.squads.length, 0); // nothing saved by a refusal

  const { squad } = await ok(await choose(["F", "B", "D"]), 201);
  assert.deepEqual(squad.members.map((m) => m.playerName), ["B", "D", "F"]); // best average first
  assert.equal(squad.short, true);
  assert.deepEqual(squad.available.map((p) => p.playerName), ["A", "C", "E"]);

  const second = await choose(["Kick", "B"], "Football"); // check 3 again, at creation
  assert.equal(second.status, 409);
  assert.match(second.body.error, /B is already in the Cricket squad/);
  await ok(await coach("DELETE", `/squads/${squad.id}`));
});

test("positions: the coach sets them, and the squad shows the stat that matters, without changing the order", async () => {
  await ok(await coach("PATCH", `/players/${id.A}`, { position: "Batsman" }));
  await ok(await coach("PATCH", `/players/${id.B}`, { position: "Bowler" }));
  assert.equal((await coach("PATCH", `/players/${id.A}`, { position: "Goalkeeper" })).status, 400);
  const me = await as("p_a");
  assert.equal((await me("PATCH", `/players/${id.A}`, { position: "Bowler" })).status, 403);

  const date = "2026-11-25";
  const { preview } = await ok(await coach("GET", `/squads/preview?sport=Cricket&date=${date}`));
  assert.deepEqual(preview.picks.map((p) => p.playerName), ["A", "B", "C", "D", "E"]); // still by average runs
  assert.deepEqual(preview.picks[0].focus, [{ key: "runs", average: 60, highlight: true }]);
  assert.deepEqual(preview.picks[1].focus, [{ key: "wickets", average: 0, highlight: true }]);
  assert.deepEqual(preview.picks[2].focus, []); // no position set

  const { squad } = await ok(await coach("POST", "/squads", { sport: "Cricket", date }), 201);
  assert.equal(squad.members[1].position, "Bowler");
  assert.deepEqual(squad.members[1].focus, [{ key: "wickets", average: 0, highlight: true }]);
  await ok(await coach("DELETE", `/squads/${squad.id}`));
});

test("a name can be changed while the squad is a draft, only for a Ready player of the sport", async () => {
  assert.equal((await coach("PATCH", `/squads/${cricket}`, { out: id.E, in: id.Z })).status, 400); // not Ready
  assert.equal((await coach("PATCH", `/squads/${cricket}`, { out: id.E, in: id.V1 })).status, 400); // other sport
  assert.equal((await coach("PATCH", `/squads/${cricket}`, { in: id.F })).status, 400); // already five
  const { squad } = await ok(await coach("PATCH", `/squads/${cricket}`, { out: id.E, in: id.F }));
  assert.deepEqual(squad.members.map((m) => m.playerName), ["A", "B", "C", "D", "F"]);
});

test("check 4: a change after lock is refused", async () => {
  const { squad } = await ok(await coach("POST", `/squads/${cricket}/lock`));
  assert.equal(squad.status, "locked");
  assert.deepEqual(squad.available, []);
  for (const res of [
    await coach("PATCH", `/squads/${cricket}`, { out: id.F, in: id.E }),
    await coach("PATCH", `/squads/${cricket}`, { out: id.F }),
    await coach("POST", `/squads/${cricket}/lock`),
    await coach("DELETE", `/squads/${cricket}`),
  ]) assert.equal(res.status, 409, JSON.stringify(res.body));
});

test("scout: sees each average and never a player who is not Ready", async () => {
  await ok(await coach("POST", "/users/scouts", { email: "eye@example.com", password: "secret123" }), 201);
  const scout = await as("eye@example.com");
  let { squads } = await ok(await scout("GET", "/squads?sport=Cricket"));
  assert.deepEqual(squads[0].members.map((m) => [m.playerName, m.average]), [["A", 60], ["B", 50], ["C", 40], ["D", 30], ["F", 10]]);

  // F misses sessions and drops below 75%: the locked squad stays, but the scout no longer sees F.
  await practise("Cricket", "2026-10-04", ["F", "Z"]);
  await practise("Cricket", "2026-10-05", ["F", "Z"]);
  ({ squads } = await ok(await scout("GET", "/squads?sport=Cricket")));
  assert.deepEqual(squads[0].members.map((m) => m.playerName), ["A", "B", "C", "D"]);
  assert.equal(squads[0].short, true);
  const { squad } = await ok(await coach("GET", `/squads/${cricket}`));
  assert.equal(squad.members.length, 5);

  assert.equal((await scout("POST", "/squads", { sport: "Cricket", date: "2026-12-01" })).status, 403);
  assert.equal((await scout("GET", `/squads/preview?sport=Cricket&date=${SQUAD_DATE}`)).status, 403);
});

test("player: sees only their own result, in or out, with their own average", async () => {
  for (const [name, isIn, average] of [["a", true, 60], ["e", false, 20], ["z", false, 200]]) {
    const me = await as(`p_${name}`);
    const { results } = await ok(await me("GET", "/squads/mine"));
    assert.deepEqual(results, [{ id: cricket, date: SQUAD_DATE, sport: "Cricket", status: "locked", in: isIn, average }]);
    assert.equal((await me("GET", "/squads")).status, 403);
    assert.equal((await me("GET", `/squads/${cricket}`)).status, 403);
  }
});

test("another academy cannot see or change the squad", async () => {
  const other = client();
  await ok(await other("POST", "/auth/register-academy", { academyName: "Other Academy", sports: ["Cricket"], username: "rival", password: "secret123" }), 201);
  assert.deepEqual((await ok(await other("GET", "/squads"))).squads, []);
  assert.equal((await other("GET", `/squads/${cricket}`)).status, 404);
  assert.equal((await other("PATCH", `/squads/${cricket}`, { out: id.A })).status, 404);
});

test("check 5: a session still locks on close, and an absent player is still refused on a match", async () => {
  const session = await practise("Cricket", "2026-10-06", ["B"]);
  const late = await coach("PATCH", `/sessions/${session.id}/attendance`, { marks: [{ playerId: id.B, mark: "present" }] });
  assert.equal(late.status, 409);
  const res = await play("Cricket", "2026-10-06", { B: { runs: 5 } });
  assert.equal(res.status, 422);
  assert.match(res.body.error, /B was absent on 2026-10-06/);
});

test("two sports: picked for one, the player shows as taken in the other that date", async () => {
  const date = "2026-12-01";
  // A bad second sport is refused, then A takes up volleyball as well.
  assert.equal((await coach("PATCH", `/players/${id.A}`, { secondSport: "Cricket" })).status, 400);
  const { player } = await ok(await coach("PATCH", `/players/${id.A}`, { secondSport: "Volleyball", secondPosition: "Server" }));
  assert.equal(player.secondSport, "Volleyball");
  assert.equal(player.ready, true);

  // Listed under both sports, and on the roster of a new session of the second one.
  for (const sport of ["Cricket", "Volleyball"]) {
    assert.ok((await ok(await coach("GET", `/players?sport=${sport}`))).players.some((p) => p.id === id.A));
  }
  const volley = (await ok(await coach("GET", `/squads/preview?sport=Volleyball&date=${date}`))).preview;
  const before = [...volley.picks, ...volley.out].find((c) => c.playerId === id.A);
  assert.equal(before.position, "Server");
  assert.equal(before.average, null); // cricket runs do not count in volleyball
  assert.deepEqual(volley.elsewhere, []);

  const picked = (await ok(await coach("POST", "/squads", { sport: "Cricket", date, playerIds: [id.A] }), 201)).squad;
  await ok(await coach("POST", `/squads/${picked.id}/lock`));

  const after = (await ok(await coach("GET", `/squads/preview?sport=Volleyball&date=${date}`))).preview;
  assert.ok(![...after.picks, ...after.out].some((c) => c.playerId === id.A));
  assert.deepEqual(after.elsewhere.map((c) => [c.playerId, c.squadSport, c.squadStatus]), [[id.A, "Cricket", "locked"]]);

  const refused = await coach("POST", "/squads", { sport: "Volleyball", date, playerIds: [id.A] });
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /A is already in the Cricket squad on 2026-12-01/);

  const other = (await ok(await coach("POST", "/squads", { sport: "Volleyball", date }), 201)).squad;
  assert.deepEqual(other.elsewhere.map((c) => c.playerId), [id.A]);
  assert.ok(!other.available.some((c) => c.playerId === id.A));
  assert.equal((await coach("PATCH", `/squads/${other.id}`, { in: id.A })).status, 409);

  // The player sees both squads of that day: in one, and why not in the other.
  const mine = (await ok(await (await as("p_a"))("GET", "/squads/mine"))).results.filter((r) => r.date === date);
  assert.deepEqual(mine.map((r) => [r.sport, r.in, r.elsewhere ?? null]).sort(), [["Cricket", true, null], ["Volleyball", false, "Cricket"]]);

  // Another date is free again.
  const later = (await ok(await coach("GET", "/squads/preview?sport=Volleyball&date=2026-12-02"))).preview;
  assert.ok([...later.picks, ...later.out].some((c) => c.playerId === id.A));
});

test("two sports: dropping the second sport is refused while in its draft squad, and a locked squad keeps the name", async () => {
  const date = "2026-12-03";
  const draft = (await ok(await coach("POST", "/squads", { sport: "Volleyball", date, playerIds: [id.A] }), 201)).squad;
  const stuck = await coach("PATCH", `/players/${id.A}`, { secondSport: null });
  assert.equal(stuck.status, 409);
  await ok(await coach("POST", `/squads/${draft.id}/lock`));
  const { player } = await ok(await coach("PATCH", `/players/${id.A}`, { secondSport: null }));
  assert.equal(player.secondSport, undefined);
  assert.equal(player.secondPosition, undefined);
  const kept = (await ok(await coach("GET", `/squads/${draft.id}`))).squad;
  assert.deepEqual(kept.members.map((m) => m.playerId), [id.A]);
});

test("date of birth: the age follows it, the coach and the player see it, a scout never does", async () => {
  const bad = await coach("PATCH", `/players/${id.B}`, { dateOfBirth: "2999-01-01" });
  assert.equal(bad.status, 400);
  const { player } = await ok(await coach("PATCH", `/players/${id.B}`, { dateOfBirth: "2000-01-01" }));
  assert.equal(player.dateOfBirth, "2000-01-01");
  assert.ok(player.age >= 26);

  // The saved number going stale makes no difference.
  const { default: Player } = await import("../src/models/Player.js");
  await Player.updateOne({ _id: id.B }, { $set: { age: 3 } });
  assert.equal((await ok(await coach("GET", `/players/${id.B}`))).player.age, player.age);

  const self = await as("p_b");
  assert.equal((await ok(await self("GET", `/players/${id.B}`))).player.dateOfBirth, "2000-01-01");
  assert.equal((await self("PATCH", `/players/${id.B}`, { dateOfBirth: "2001-01-01" })).status, 403);

  await ok(await coach("POST", "/users/scouts", { email: "eyes@example.com", password: "secret123" }), 201);
  const scout = await as("eyes@example.com");
  const one = (await ok(await scout("GET", `/players/${id.B}`))).player;
  assert.equal(one.age, player.age);
  assert.ok(!("dateOfBirth" in one));
  assert.ok((await ok(await scout("GET", "/players"))).players.every((p) => !("dateOfBirth" in p)));
  assert.ok(!JSON.stringify((await ok(await scout("GET", "/squads"))).squads).includes("2000-01-01"));

  const cleared = (await ok(await coach("PATCH", `/players/${id.B}`, { dateOfBirth: null }))).player;
  assert.equal(cleared.age, player.age);
  assert.ok(!("dateOfBirth" in cleared));

  const made = (await ok(await coach("POST", "/players", { name: "Born", sport: "Cricket", dateOfBirth: "2005-06-15", username: "p_born", password: "secret123" }), 201)).player;
  assert.equal(made.dateOfBirth, "2005-06-15");
  assert.ok(made.age >= 20);
});

