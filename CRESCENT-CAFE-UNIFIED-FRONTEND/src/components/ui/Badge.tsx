/** Small unread counter shown on a tab or icon. Hidden when there is nothing unread. */
export function Badge({ n, label = "unread" }: { n: number; label?: string }) {
  if (!n || n < 1) return null;
  return <span className="nav-badge" role="status" aria-label={`${n} ${label}`}>{n > 99 ? "99+" : n}</span>;
}
