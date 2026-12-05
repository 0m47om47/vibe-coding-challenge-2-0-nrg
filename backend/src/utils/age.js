// Age from a date of birth (AGENTS.md §3). "Today" is the date in India, where the server may not be.
export const todayInIndia = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Whole years from a date of birth to a day, both YYYY-MM-DD. */
export function ageOn(birth, day = todayInIndia()) {
  const years = Number(day.slice(0, 4)) - Number(birth.slice(0, 4));
  return day.slice(5) < birth.slice(5) ? years - 1 : years; // before this year's birthday
}

/** Worked out from the date of birth when there is one, so it moves on by itself. Otherwise the saved number. */
export const ageOf = (p) => (p.dateOfBirth ? ageOn(p.dateOfBirth) : p.age);
