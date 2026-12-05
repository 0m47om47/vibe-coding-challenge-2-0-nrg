import test from "node:test";
import assert from "node:assert/strict";
import { scoreTotals, pickSquad, focusStats, statAverages } from "../src/services/squad.js";
import { SPORTS, SCORE_STATS, SPORT_STATS, POSITIONS } from "../src/constants.js";

const player = (id, ready = true, extra = {}) => ({ id, name: id, sport: "Cricket", ready, attendancePct: 100, ...extra });
const match = (runs) => ({ scores: Object.entries(runs).map(([p, r]) => ({ player: p, stats: { runs: r, wickets: 9 } })) });
const names = (list) => list.map((p) => p.id);

test("every sport has score stats, and they are stats that sport records", () => {
  for (const s of SPORTS) {
    assert.ok(SCORE_STATS[s].length > 0, s);
    for (const k of SCORE_STATS[s]) assert.ok(SPORT_STATS[s].some((f) => f.key === k), `${s} ${k}`);
  }
});

test("Kabaddi adds raid and tackle points", () => {
  const totals = scoreTotals("Kabaddi", [{ scores: [{ player: "k", stats: { raidPoints: 9, tacklePoints: 2 } }] }]);
  assert.deepEqual(totals.get("k"), { total: 11, played: 1 });
});

test("six Ready: the top five by average are in, the sixth is out", () => {
  const players = ["a", "b", "c", "d", "e", "f"].map((id) => player(id));
  const matches = [match({ a: 10, b: 60, c: 30, d: 50, e: 20, f: 40 }), match({ a: 12, b: 40, c: 30, d: 50, e: 20, f: 40 })];
  const { picks, out, short } = pickSquad("Cricket", players, matches);
  assert.deepEqual(names(picks), ["b", "d", "f", "c", "e"]); // 50, 50, 40, 30, 20; b and d tie, then by name
  assert.deepEqual(names(out), ["a"]); // 11
  assert.equal(picks[0].average, 50);
  assert.equal(short, false);
});

test("four Ready: the squad is those four and it is short", () => {
  const players = [player("a"), player("b"), player("c"), player("d"), player("star", false)];
  const { picks, out, short } = pickSquad("Cricket", players, [match({ a: 1, b: 2, c: 3, d: 4, star: 500 })]);
  assert.deepEqual(names(picks), ["d", "c", "b", "a"]);
  assert.deepEqual(out, []);
  assert.equal(short, true);
});

test("a score never makes a player Ready, and other sports are left out", () => {
  const players = [player("a", false), player("f", true, { sport: "Football" })];
  assert.deepEqual(pickSquad("Cricket", players, [match({ a: 999, f: 999 })]).picks, []);
});

test("a player with no score comes last, even behind an average of 0", () => {
  const { picks } = pickSquad("Cricket", [player("none"), player("zero")], [match({ zero: 0 })]);
  assert.deepEqual(names(picks), ["zero", "none"]);
  assert.equal(picks[1].average, null);
});

test("a player already in a squad that date is not picked", () => {
  const { picks } = pickSquad("Cricket", [player("a"), player("b")], [], new Set(["a"]));
  assert.deepEqual(names(picks), ["b"]);
});

test("positions: every listed stat is one the sport records", () => {
  for (const s of SPORTS) {
    for (const [name, keys] of Object.entries(POSITIONS[s])) {
      for (const k of keys) assert.ok(SPORT_STATS[s].some((f) => f.key === k), `${s} ${name} ${k}`);
    }
  }
});

test("positions: a specialist gets their own stat, highlighted", () => {
  assert.deepEqual(focusStats("Cricket", "Bowler", { runs: 15, wickets: 2.5 }, { runs: 60, wickets: 2.5 }), [{ key: "wickets", average: 2.5, highlight: true }]);
  assert.deepEqual(focusStats("Cricket", undefined, { runs: 15 }), []);
});

test("positions: an all-rounder has only the strongest stat highlighted, against the best in the sport", () => {
  const best = { runs: 60, wickets: 2.5 };
  const lit = (averages) => focusStats("Cricket", "All-rounder", averages, best).map((s) => [s.key, s.highlight]);
  assert.deepEqual(lit({ runs: 40, wickets: 0.5 }), [["runs", true], ["wickets", false]]);
  assert.deepEqual(lit({ runs: 32, wickets: 1.5 }), [["runs", false], ["wickets", true]]); // 1.5 of 2.5 beats 32 of 60
  assert.deepEqual(lit({ runs: 0, wickets: 0 }), [["runs", false], ["wickets", false]]);
});

test("positions: a match recorded before a stat existed does not count as zero", () => {
  const averages = statAverages("Football", [{ scores: [{ player: "d", stats: { goals: 1 } }] }, { scores: [{ player: "d", stats: { goals: 0, tackles: 4, saves: 0 } }] }]);
  assert.equal(averages.get("d").tackles, 4);
  assert.equal(averages.get("d").goals, 0.5);
});
