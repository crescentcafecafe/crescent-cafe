"use client";
import { createContext, useCallback, useContext, useId, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { validateFields, type FieldSpec } from "@/lib/validate";

export type FormRequest = {
  title: string; description?: string; fields: FieldSpec[]; submitLabel?: string; danger?: boolean;
  /** Cross-field check run after per-field validation; return a message to block submit. */
  validate?: (values: Record<string, string>) => string | null;
};
export type ConfirmRequest = { title: string; message: string; confirmLabel?: string; danger?: boolean };

type DialogApi = {
  form: (request: FormRequest) => Promise<Record<string, string> | null>;
  confirm: (request: ConfirmRequest) => Promise<boolean>;
};
type Pending =
  | { kind: "form"; request: FormRequest; resolve: (values: Record<string, string> | null) => void }
  | { kind: "confirm"; request: ConfirmRequest; resolve: (ok: boolean) => void };

const DialogContext = createContext<DialogApi | null>(null);

/** Replaces window.prompt / window.confirm with accessible, validated dialogs that return promises. */
export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const current = useRef<Pending | null>(null);

  const open = useCallback((next: Pending) => {
    const previous = current.current;
    if (previous?.kind === "form") previous.resolve(null);
    else if (previous?.kind === "confirm") previous.resolve(false);
    current.current = next; setPending(next);
  }, []);
  const finish = useCallback(() => { current.current = null; setPending(null); }, []);

  const api = useMemo<DialogApi>(() => ({
    form: (request) => new Promise((resolve) => open({ kind: "form", request, resolve })),
    confirm: (request) => new Promise((resolve) => open({ kind: "confirm", request, resolve })),
  }), [open]);

  return (
    <DialogContext.Provider value={api}>
      {children}
      {pending?.kind === "form" && <FormDialog request={pending.request} onDone={(values) => { pending.resolve(values); finish(); }} />}
      {pending?.kind === "confirm" && <ConfirmDialog request={pending.request} onDone={(ok) => { pending.resolve(ok); finish(); }} />}
    </DialogContext.Provider>
  );
}

export function useDialogs() {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialogs must be used inside DialogProvider");
  return ctx;
}

function ConfirmDialog({ request, onDone }: { request: ConfirmRequest; onDone: (ok: boolean) => void }) {
  return (
    <Modal title={request.title} onClose={() => onDone(false)}>
      <p className="description">{request.message}</p>
      <div className="dialog-actions">
        <button type="button" className="outline-button" onClick={() => onDone(false)}>Cancel</button>
        <button type="button" data-autofocus className={request.danger ? "small-button danger dialog-confirm" : "gold-button"} onClick={() => onDone(true)}>{request.confirmLabel ?? "Confirm"}</button>
      </div>
    </Modal>
  );
}

function FormDialog({ request, onDone }: { request: FormRequest; onDone: (values: Record<string, string> | null) => void }) {
  const uid = useId();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(request.fields.map((f) => [f.name, f.defaultValue ?? (f.type === "select" ? f.options?.[0]?.value ?? "" : "")])));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const found = validateFields(request.fields, values);
    setErrors(found);
    if (Object.keys(found).length) { setFormError(""); return; }
    const message = request.validate?.(values) ?? null;
    if (message) { setFormError(message); return; }
    onDone(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.trim()])));
  };

  return (
    <Modal title={request.title} onClose={() => onDone(null)}>
      <form onSubmit={submit} noValidate className="dialog-form">
        {request.description && <p className="description">{request.description}</p>}
        {request.fields.map((f, index) => {
          const id = `${uid}-${f.name}`; const describedBy = [f.help ? `${id}-help` : "", errors[f.name] ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
          const common = { id, name: f.name, value: values[f.name] ?? "", "aria-invalid": errors[f.name] ? true : undefined, "aria-describedby": describedBy, "aria-required": f.required || undefined, ...(index === 0 ? { "data-autofocus": true } : {}) };
          const set = (value: string) => setValues((prev) => ({ ...prev, [f.name]: value }));
          return (
            <div className="field" key={f.name}>
              <label htmlFor={id}>{f.label}{f.required ? <span aria-hidden="true"> *</span> : null}</label>
              {f.type === "textarea" ? <textarea {...common} maxLength={f.maxLength} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
                : f.type === "select" ? <select {...common} onChange={(e) => set(e.target.value)}>{(f.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                : <input {...common} type={f.type === "money" || f.type === "percent" || f.type === "number" ? "text" : f.type ?? "text"} inputMode={f.type === "money" || f.type === "percent" || f.type === "number" ? "decimal" : f.type === "tel" ? "tel" : undefined} autoComplete={f.type === "password" ? "new-password" : "off"} maxLength={f.maxLength} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />}
              {f.help && <small className="muted" id={`${id}-help`}>{f.help}</small>}
              {errors[f.name] && <small className="field-error" id={`${id}-error`} role="alert">{errors[f.name]}</small>}
            </div>
          );
        })}
        {formError && <div className="error-box" role="alert">{formError}</div>}
        <div className="dialog-actions">
          <button type="button" className="outline-button" onClick={() => onDone(null)}>Cancel</button>
          <button type="submit" className={request.danger ? "small-button danger dialog-confirm" : "gold-button"}>{request.submitLabel ?? "Save"}</button>
        </div>
      </form>
    </Modal>
  );
}
