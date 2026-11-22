"use client";
import { useId, useState } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { AlertCircle, Check, Eye, EyeOff, Circle } from "lucide-react";
import type { PasswordRule } from "@/lib/forms";

type BaseProps = { label: string; error?: string; hint?: ReactNode; optional?: boolean };

/** Moves the screen to a field and focuses it. Used to show the first problem after a failed submit. */
export function focusField(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  window.setTimeout(() => (el as HTMLElement).focus({ preventScroll: true }), 150);
}

function Shell({ id, label, error, hint, optional, children }: BaseProps & { id: string; children: ReactNode }) {
  return (
    <div className={`field${error ? " has-error" : ""}`}>
      <label htmlFor={id}>{label}{optional && <span className="optional-tag"> · optional</span>}</label>
      {children}
      {hint && !error && <small className="field-hint" id={`${id}-hint`}>{hint}</small>}
      {error && <small className="field-error" id={`${id}-error`} role="alert"><AlertCircle size={13} aria-hidden="true" /> {error}</small>}
    </div>
  );
}

const describe = (id: string, error?: string, hint?: ReactNode) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

/** Label, input, hint and error message in one piece. Required fields are the default; optional ones say so. */
export function TextField({ id, label, error, hint, optional, ...input }: BaseProps & { id: string } & ComponentPropsWithoutRef<"input">) {
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional}>
      <input {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} />
    </Shell>
  );
}

export function TextAreaField({ id, label, error, hint, optional, ...input }: BaseProps & { id: string } & ComponentPropsWithoutRef<"textarea">) {
  return (
    <Shell id={id} label={label} error={error} hint={hint} optional={optional}>
      <textarea {...input} id={id} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} />
    </Shell>
  );
}

/** Password input with a show/hide button, so people can check what they typed on a small keyboard. */
export function PasswordField({ id, label, error, hint, ...input }: BaseProps & { id: string } & Omit<ComponentPropsWithoutRef<"input">, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <Shell id={id} label={label} error={error} hint={hint}>
      <div className="password-wrap">
        <input {...input} id={id} type={shown ? "text" : "password"} aria-invalid={error ? true : undefined} aria-describedby={describe(id, error, hint)} />
        <button type="button" className="password-toggle" onClick={() => setShown((v) => !v)} aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown}>
          {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </Shell>
  );
}

/** Live checklist for the password rules. Shown before the person has to fail a submit to learn them. */
export function PasswordRules({ rules, started }: { rules: PasswordRule[]; started: boolean }) {
  const uid = useId();
  return (
    <ul className="password-rules" aria-label="Password rules" id={`${uid}-rules`}>
      {rules.map((r) => (
        <li key={r.id} className={r.ok ? "ok" : started ? "todo" : ""}>
          {r.ok ? <Check size={14} aria-hidden="true" /> : <Circle size={10} aria-hidden="true" />} {r.label}
          <span className="sr-only">{r.ok ? " (done)" : " (not yet)"}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * "There is a problem" box above a form after a failed submit. Each line links to its field.
 * It adds to the messages next to each field and never replaces them.
 */
export function ErrorSummary({ items }: { items: Array<{ id: string; message?: string }> }) {
  const shown = items.filter((i) => i.message);
  if (shown.length < 2) return null; // a single problem is already visible next to its field
  return (
    <div className="error-summary" role="alert">
      <b>There is a problem</b>
      <ul>{shown.map((i) => <li key={i.id}><a href={`#${i.id}`} onClick={(e) => { e.preventDefault(); focusField(i.id); }}>{i.message}</a></li>)}</ul>
    </div>
  );
}
