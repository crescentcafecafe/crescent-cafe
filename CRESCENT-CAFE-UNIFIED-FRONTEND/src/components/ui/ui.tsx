"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { humanize } from "@/lib/format";

const SUCCESS = ["paid", "completed", "delivered", "accepted", "ready", "available", "active", "succeeded", "on duty"];
const DANGER = ["failed", "cancelled", "rejected", "unavailable", "inactive", "refunded"];
const INFO = ["preparing", "out_for_delivery", "picked_up", "offered", "paused", "partially_refunded", "pending"];

export function StatusPill({ value }: { value?: string | null }) {
  const raw = value || "—"; const key = raw.toLowerCase();
  const tone = SUCCESS.includes(key) ? "success" : DANGER.includes(key) ? "danger" : INFO.includes(key) ? "info" : "";
  return <span className={`status-pill ${tone}`.trim()}>{humanize(raw)}</span>;
}

export function Panel({ title, count, actions, children }: { title?: ReactNode; count?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      {(title || actions) && <div className="portal-card-title"><h2>{title}{count !== undefined && <small className="muted"> ({count})</small>}</h2>{actions}</div>}
      {children}
    </section>
  );
}

export function EmptyState({ title, children }: { title?: string; children?: ReactNode }) {
  return <div className="empty-state">{title && <strong>{title}</strong>}{children}</div>;
}

export function Notice({ children }: { children: ReactNode }) { return <div className="notice">{children}</div>; }

/** Shared status line for a page: loading, error and success messages announced to screen readers. */
export function Feedback({ loading, busy, error, success }: { loading?: boolean; busy?: boolean; error?: string; success?: string }) {
  return (
    <div className="feedback" aria-live="polite">
      {error && <div className="error-box" role="alert">{error}</div>}
      {success && <div className="success-box" role="status">{success}</div>}
      {(loading || busy) && !error && <p className="muted feedback-sync">{busy ? "Saving…" : "Loading…"}</p>}
    </div>
  );
}

export type Column<T> = { header: string; cell: (row: T) => ReactNode; className?: string };

export function DataTable<T>({ caption, columns, rows, rowKey }: { caption: string; columns: Array<Column<T>>; rows: T[]; rowKey: (row: T) => string }) {
  return (
    <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{columns.map((c) => <th key={c.header} scope="col">{c.header}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr key={rowKey(row)}>{columns.map((c) => <td key={c.header} className={c.className} data-label={c.header}>{c.cell(row)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export function KeyValueRows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <dl className="kv-list">{rows.map(([k, v]) => <div className="kv-row" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

/** Dependency-free bar chart. Values are plotted exactly as given. */
export function BarChart({ data, label, format }: { data: Array<{ label: string; value: number }>; label: string; format: (value: number) => string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const width = 640; const height = 160; const gap = 4; const barWidth = Math.max(3, (width - gap * (data.length - 1)) / Math.max(1, data.length));
  const summary = `${label}. ${data.map((d) => `${d.label}: ${format(d.value)}`).join(", ")}`;
  const shown = picked !== null ? data[picked] : null;
  return (
    <figure className="bar-chart">
      <p className="bar-readout" aria-live="polite">{shown ? <><b>{shown.label}</b> · {format(shown.value)}</> : <span className="muted">Tap a bar to see its value</span>}</p>
      <svg viewBox={`0 0 ${width} ${height + 20}`} role="img" aria-label={summary} preserveAspectRatio="none">
        {data.map((d, i) => {
          const h = Math.max(d.value > 0 ? 2 : 0, (d.value / max) * height);
          const x = i * (barWidth + gap);
          return <g key={d.label} onClick={() => setPicked(picked === i ? null : i)} style={{ cursor: "pointer" }}>
            <rect x={x - gap / 2} y={0} width={barWidth + gap} height={height} fill="transparent" />
            <rect x={x} y={height - h} width={barWidth} height={h} rx={2} className={`bar${picked === i ? " picked" : ""}`}><title>{`${d.label}: ${format(d.value)}`}</title></rect>
          </g>;
        })}
      </svg>
      {data.length > 0 && <figcaption><span>{data[0].label}</span><span>Peak {format(max)}</span><span>{data[data.length - 1].label}</span></figcaption>}
    </figure>
  );
}
