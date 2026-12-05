// A player has a main sport and may have a second one (AGENTS.md §3).
export const sportsOf = (p) => (p.secondSport ? [p.sport, p.secondSport] : [p.sport]);

export const plays = (p, sport) => sportsOf(p).includes(sport);

/** The position held in one of the player's sports, or undefined. */
export const positionIn = (p, sport) => (sport === p.sport ? p.position : sport === p.secondSport ? p.secondPosition : undefined);

/** Mongo query: players of a sport, as main or second sport. `sport` may be a value or { $in: [...] }. */
export const playsFilter = (sport) => ({ $or: [{ sport }, { secondSport: sport }] });
