// Gmail-only email checks for "Add Player Manually → Add with Gmail".
// Only Google mail is accepted (gmail.com / googlemail.com) — the same rule
// the database enforces in public.is_valid_gmail().
const GMAIL_RE = /^[a-z0-9][a-z0-9.+_-]*@(gmail|googlemail)\.com$/;

export function normalizeGmail(email: string): string {
  return email.trim().toLowerCase().replace(/@googlemail\.com$/, "@gmail.com");
}

export function isValidGmail(email: string): boolean {
  return GMAIL_RE.test(email.trim().toLowerCase());
}

export const GMAIL_REQUIREMENT_HINT = "a valid Gmail address (e.g. name@gmail.com) — other email providers aren't accepted";
