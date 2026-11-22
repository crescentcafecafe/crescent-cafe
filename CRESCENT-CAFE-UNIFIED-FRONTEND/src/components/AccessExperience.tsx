"use client";
import { ASSETS } from "@/lib/assets";
import { isAndroidApp, registerNativeGoogle, startNativeGoogle } from "@/lib/native";
import Link from "next/link";
import { SafeImage } from "@/components/ui/SafeImage";
import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { messageOf } from "@/lib/api";
import { cleanPhone } from "@/lib/format";
import { emailProblem, nameProblem, passwordProblem, passwordRules, phoneProblem } from "@/lib/forms";
import { ErrorSummary, focusField, PasswordField, PasswordRules, TextField } from "@/components/ui/Field";
import type { Role } from "@/lib/types";

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
      prompt: () => void;
    } } };
  }
}

const noopSubscribe = () => () => {};

export function AccessExperience({ target }: { target: Role }) {
  const router = useRouter(); const auth = useAuth();
  const [register, setRegister] = useState(false); const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [phone, setPhone] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const clearField = (key: string) => setFieldErrors((p) => ({ ...p, [key]: "" }));
  const googleId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
  const inApp = useSyncExternalStore(noopSubscribe, () => isAndroidApp(), () => false);   // false on the server, real value in the browser
  const afterLogin = (session: { phone_required?: boolean; must_change_password?: boolean }) => {
    if (target === "admin") router.replace("/admin/dashboard");
    else if (target === "rider") router.replace(session.must_change_password ? "/rider/change-password" : "/rider/dashboard");
    else if (session.phone_required) router.replace("/profile");
    else router.replace("/");
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const found: Record<string, string> = {};
    const signingUp = register && target === "customer";
    if (signingUp) { const n = nameProblem(name); if (n) found.name = n; }
    if (target === "rider") { const p = phoneProblem(phone); if (p) found.phone = p; }
    else { const m = emailProblem(email); if (m) found.email = m; }
    if (signingUp) { const p = phoneProblem(phone); if (p) found.phone = p; const w = passwordProblem(password); if (w) found.password = w; }
    else if (!password) found.password = "Enter your password.";
    setFieldErrors(found);
    const first = (["name", "email", "phone", "password"] as const).find((k) => found[k]);
    if (first) { focusField(`acc-${first}`); return; }
    setBusy(true);
    try {
      const session = register && target === "customer"
        ? await auth.registerCustomer({ name, email, password, phone: cleanPhone(phone) })
        : await auth.login(target, target === "rider" ? { phone, password, device_label: "Crescent Cafe Web" } : { email, password, device_label: "Crescent Cafe Web" });
      afterLogin(session);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };
  const onGoogleSuccess = async (credential: string) => {
    setBusy(true); setError("");
    try { const session = await auth.loginGoogle(credential); afterLogin(session); }
    catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (target !== "customer" || !googleId || !window.google) return;
    const host = document.getElementById("google-signin-button"); if (!host) return;
    host.innerHTML = "";
    window.google.accounts.id.initialize({ client_id: googleId, callback: (response) => { void onGoogleSuccess(response.credential); } });
    window.google.accounts.id.renderButton(host, { theme: "outline", size: "large", shape: "pill", width: 280, text: "continue_with" });
  }, [googleId, target]);
  // Inside the Android app Google's own page is blocked, so the app signs in natively and calls these.
  useEffect(() => {
    if (!inApp || target !== "customer") return;
    return registerNativeGoogle({
      ok: (idToken) => { void onGoogleSuccess(idToken); },
      fail: (message) => { setBusy(false); setError(message); },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inApp, target]);

  const title = target === "admin" ? "Admin sign in" : target === "rider" ? "Rider sign in" : register ? "Create your account" : "Welcome to Crescent";
  return <main className="container" style={{ maxWidth: 540, paddingTop: 20, paddingBottom: 40 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><Link className="text-link" href="/"><ArrowLeft size={17} /> Back to cafe</Link><span className="status-pill"><ShieldCheck size={13} /> Secure</span></div>
    <div className="panel" style={{ marginTop: 20, padding: 25 }}>
      <div style={{ textAlign: "center", marginBottom: 22 }}><SafeImage className="access-logo" src={ASSETS.logo} alt="Crescent Cafe" width={104} height={108} priority /><h1 style={{ fontFamily: "Georgia,serif", margin: "8px 0 5px", fontSize: 32 }}>{title}</h1><p className="muted" style={{ margin: 0, fontSize: 13 }}>{target === "admin" ? "Manage the cafe, orders and daily operations." : target === "rider" ? "Access your assigned deliveries securely." : "Sign in to order, save time and track your food."}</p></div>
      <form onSubmit={submit} className="portal-list" noValidate>
        <ErrorSummary items={[{ id: "acc-name", message: fieldErrors.name }, { id: "acc-email", message: fieldErrors.email }, { id: "acc-phone", message: fieldErrors.phone }, { id: "acc-password", message: fieldErrors.password }]} />
        {register && target === "customer" && <TextField id="acc-name" label="Full name" value={name} onChange={(e) => { setName(e.target.value); clearField("name"); }} autoComplete="name" error={fieldErrors.name} />}
        {target === "rider"
          ? <TextField id="acc-phone" label="Mobile number" value={phone} onChange={(e) => { setPhone(e.target.value); clearField("phone"); }} inputMode="tel" autoComplete="tel" error={fieldErrors.phone} />
          : <TextField id="acc-email" label="Email address" type="email" value={email} onChange={(e) => { setEmail(e.target.value); clearField("email"); }} autoComplete="email" error={fieldErrors.email} />}
        {register && target === "customer" && <TextField id="acc-phone" label="Mobile number" value={phone} onChange={(e) => { setPhone(e.target.value); clearField("phone"); }} inputMode="tel" autoComplete="tel" placeholder="e.g. 98765 43210" error={fieldErrors.phone} hint="So the cafe and your rider can reach you." />}
        <PasswordField id="acc-password" label="Password" value={password} onChange={(e) => { setPassword(e.target.value); clearField("password"); }} autoComplete={register ? "new-password" : "current-password"} error={fieldErrors.password} />
        {register && target === "customer" && <PasswordRules rules={passwordRules(password)} started={password.length > 0} />}
        {target === "customer" && !register && <div style={{ textAlign: "right", marginTop: -4 }}><Link className="text-link" href="/forgot-password" style={{ fontSize: 14 }}>Forgot password?</Link></div>}
        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="gold-button" style={{ width: "100%" }} disabled={busy} aria-busy={busy}>{busy ? "Please wait…" : register ? "Create account" : "Sign in"}</button>
      </form>
      {target === "customer" && !register && googleId && <><div style={{ display: "flex", alignItems: "center", gap: 12, margin: "18px 0", color: "#948a7d", fontSize: 12 }}><span style={{ flex: 1, height: 1, background: "#eee3d3" }} />OR<span style={{ flex: 1, height: 1, background: "#eee3d3" }} /></div>
        {inApp ? <button type="button" className="outline-button" style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 10 }} disabled={busy} onClick={() => { setError(""); startNativeGoogle(); }}><svg className="google-g-logo" width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Continue with Google</button> : <><Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={() => { const host = document.getElementById("google-signin-button"); if (!host || !window.google) return; host.innerHTML = ""; window.google.accounts.id.initialize({ client_id: googleId, callback: (r) => { void onGoogleSuccess(r.credential); } }); window.google.accounts.id.renderButton(host, { theme: "outline", size: "large", shape: "pill", width: 280, text: "continue_with" }); }} /><div id="google-signin-button" style={{ display: "flex", justifyContent: "center" }} /></>}</>}
      {target === "customer" && <p style={{ textAlign: "center", fontSize: 13, marginBottom: 0 }}>{register ? "Already have an account?" : "New to Crescent Cafe?"} <button className="text-link" onClick={() => { setRegister((v) => !v); setError(""); setFieldErrors({}); }} type="button">{register ? "Sign in" : "Create account"}</button></p>}
    </div>
    {target === "admin" && <p className="muted" style={{ textAlign: "center", fontSize: 13 }}>Need an admin account? Ask the cafe owner.</p>}
    {target === "rider" && <p className="muted" style={{ textAlign: "center", fontSize: 13 }}>Ask the cafe administrator for your rider login credentials.</p>}
  </main>;
}
