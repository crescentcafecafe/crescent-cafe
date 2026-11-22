"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container" style={{ paddingTop: 48 }}>
      <div className="empty-state" role="alert">
        <strong>Something went wrong</strong>
        <p>This page hit an unexpected problem. Your cart and sign-in are safe.</p>
        {error.digest && <p className="muted">Reference: {error.digest}</p>}
        <button className="gold-button" onClick={reset}>Try again</button>
      </div>
    </div>
  );
}
