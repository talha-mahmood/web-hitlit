import { Link } from "react-router";

// Shown when a shared link points at something that no longer exists.
export function EmptyNotice({ title, body }: { title: string; body: string }) {
  return (
    <div className="site-container flex flex-col items-center py-24 text-center">
      <h1 className="font-display text-3xl font-black uppercase italic text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">{body}</p>
      <Link to="/" className="mt-6 text-sm font-bold text-primary hover:underline">
        Go to Home
      </Link>
    </div>
  );
}
