// Shared rule for every "name"/"title" field in the app (game/tournament
// title, squad name, team name, full name): must be at least 3 characters
// after trimming. There's no capital-letter requirement — capitalizeFirstLetter
// below is applied at submit time instead, so the stored value always starts
// with a capital regardless of how the user typed it.
export function isValidName(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length >= 3;
}

export const NAME_REQUIREMENT_HINT = "at least 3 letters long";

// Upper limits for name/title fields — long enough for any real long name
// ("Lahore Gymkhana Cricket Club Under-19 Summer Premier League" is 58), so
// nobody can paste an endless string. Fields that already had a limit keep it
// (venue name 80, team/person name 60, scorecard names 40, group name 40).
export const TITLE_MAX_LENGTH = 80; // game, tournament, event, team/club/camp title
export const NAME_MAX_LENGTH = 60; // person, team, event type, camp type
export const SHORT_NAME_MAX_LENGTH = 40; // scorecard player names, stage names

// Applied at submit time to every name/title field covered by isValidName
// above, so the stored value always starts with a capital letter without
// forcing the user to type it that way.
export function capitalizeFirstLetter(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

// Postgres/PostgREST report a unique-index violation as SQLSTATE 23505 —
// used to turn a raw "duplicate key value violates unique constraint ..."
// error into a message that actually tells the user what to do.
export function isUniqueViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23505";
}

// Postgres reports an exclusion-constraint violation (e.g. the overlapping-
// bookings guard) as SQLSTATE 23P01.
export function isExclusionViolation(error: { code?: string } | null | undefined): boolean {
  return error?.code === "23P01";
}
