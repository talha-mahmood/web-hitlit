import type { NotificationRow } from "./api/notifications";

// The same event can arrive several times in a row (e.g. "Tournament
// scoring started" once per match, all with identical text) — show those
// back-to-back identical rows as one entry. Invites/friend requests are
// never merged, since each one carries its own Approve/Decline.
const NEVER_MERGE = new Set(["team_invite", "squad_invite", "friend_request"]);

export function collapseNotifications(notifications: NotificationRow[] | undefined) {
  const visible: NotificationRow[] = [];
  const duplicatesById = new Map<string, NotificationRow[]>();
  const keyOf = (n: NotificationRow) => `${n.type}|${n.title}|${n.body}`;
  for (const n of notifications ?? []) {
    const prev = visible[visible.length - 1];
    if (prev && !NEVER_MERGE.has(n.type ?? "") && keyOf(prev) === keyOf(n)) {
      duplicatesById.set(prev.id, [...(duplicatesById.get(prev.id) ?? []), n]);
    } else {
      visible.push(n);
    }
  }
  const group = (n: NotificationRow) => [n, ...(duplicatesById.get(n.id) ?? [])];
  return { visible, group };
}
