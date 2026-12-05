import test from "node:test";
import assert from "node:assert/strict";
import { ageOf, ageOn, todayInIndia } from "../src/utils/age.js";
import { computeStats } from "../src/services/stats.js";

test("age goes up on the birthday, not before", () => {
  assert.equal(ageOn("2008-03-10", "2026-03-09"), 17);
  assert.equal(ageOn("2008-03-10", "2026-03-10"), 18);
  assert.equal(ageOn("2008-03-10", "2027-03-10"), 19);
  assert.equal(ageOn("2008-02-29", "2026-02-28"), 17); // leap day birthday
  assert.equal(ageOn("2008-02-29", "2026-03-01"), 18);
});

test("today is the date in India", () => {
  assert.equal(todayInIndia(new Date("2026-03-09T20:00:00Z")), "2026-03-10");
});

test("the date of birth wins over the saved age; without one the saved age stays", () => {
  assert.equal(ageOf({ age: 5, dateOfBirth: "2000-01-01" }), ageOn("2000-01-01"));
  assert.equal(ageOf({ age: 19 }), 19);
  const [p] = computeStats([{ _id: "1", name: "A", age: 5, sport: "Cricket", dateOfBirth: "2000-01-01" }], [], []);
  assert.equal(p.age, ageOn("2000-01-01"));
});
