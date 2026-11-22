import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container" style={{ paddingTop: 48 }}>
      <div className="empty-state">
        <strong>Page not found</strong>
        <p>The page you are looking for does not exist or has moved.</p>
        <Link className="gold-button" href="/">Back to the menu</Link>
      </div>
    </div>
  );
}
