"use client";
import { ASSETS } from "@/lib/assets";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, MailCheck } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import { SafeImage } from "@/components/ui/SafeImage";
import { secondsLeft } from "@/lib/validate";
import { emailProblem, formatCountdown, maskEmail, passwordProblem, passwordRules } from "@/lib/forms";
import { ErrorSummary, focusField, PasswordField, PasswordRules, TextField } from "@/components/ui/Field";

type Step = "email" | "reset" | "done";
type ForgotResponse = { message: string; resend_after_seconds: number; otp_length: number; expires_in_seconds: number };
type VerifyResponse = { reset_token: string; expires_in: number };

/**
 * Password reset in two screens: (1) e-mail, (2) code + new password on one page.
 * The server still verifies the code first and then sets the password; this screen does both in one tap.
 * The server answers step 1 the same way for unknown e-mails, so we never say whether an account exists.
 * The reset token lives only in component state.
 */
export function ForgotPasswordExperience() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [otpLength, setOtpLength] = useState(4);
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [expiresAt, setExpiresAt] = useState(0);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!resendAt && !expiresAt) return;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [resendAt, expiresAt]);
  useEffect(() => {
    if (step !== "done") return;
    const timer = setTimeout(() => router.replace("/login"), 2500);
    return () => clearTimeout(timer);
  }, [step, router]);

  useEffect(() => { if (step === "reset") { const t = window.setTimeout(() => focusField("fp-otp"), 120); return () => window.clearTimeout(t); } }, [step]);

  const wait = secondsLeft(resendAt);
  const validFor = secondsLeft(expiresAt);
  const expired = step === "reset" && expiresAt > 0 && validFor === 0;
  const clear = (k: string) => setErrors((p) => ({ ...p, [k]: "" }));

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault(); setError("");
    const problem = emailProblem(email);
    if (problem) { setErrors({ email: problem }); focusField("fp-email"); return; }
    setErrors({}); setBusy(true);
    try {
      const r = await api<ForgotResponse>("/auth/password/forgot", { method: "POST", body: JSON.stringify({ email: email.trim() }), retryAuth: false });
      setOtpLength(r.otp_length || 4);
      setResendAt(Date.now() + (r.resend_after_seconds || 60) * 1000);
      setExpiresAt(Date.now() + (r.expires_in_seconds || 300) * 1000);
      setOtp(""); setResetToken(""); setStep("reset");
    } catch (err) { setError(messageOf(err)); }
    finally { setBusy(false); }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    const found: Record<string, string> = {};
    if (!resetToken) {
      if (expired) found.otp = "This code has expired. Tap “Send a new code”.";
      else if (otp.length < otpLength) found.otp = `Enter the ${otpLength}-digit code from your email.`;
    }
    const pw = passwordProblem(password); if (pw) found.password = pw;
    if (!found.password && confirm !== password) found.confirm = "The two passwords do not match.";
    setErrors(found);
    const first = (["otp", "password", "confirm"] as const).find((k) => found[k]);
    if (first) { focusField(`fp-${first}`); return; }
    setBusy(true);
    let verified = Boolean(resetToken);
    try {
      let token = resetToken;
      if (!token) {
        const v = await api<VerifyResponse>("/auth/password/verify-otp", { method: "POST", body: JSON.stringify({ email: email.trim(), otp }), retryAuth: false });
        token = v.reset_token; setResetToken(token); verified = true;
      }
      await api("/auth/password/reset", { method: "POST", body: JSON.stringify({ reset_token: token, new_password: password }), retryAuth: false });
      setResetToken(""); setPassword(""); setConfirm(""); setStep("done");
    } catch (err) {
      if (!verified) {
        // Wrong code: keep what was typed in the password fields and clear only the code.
        setOtp("");
        setErrors({ otp: expired ? "This code has expired. Tap “Send a new code”." : "That code is not right. Check the latest email we sent." });
        focusField("fp-otp");
      } else setError(`${messageOf(err)} If this keeps happening, tap “Send a new code”.`);
    } finally { setBusy(false); }
  };

  const heading = step === "email" ? "Forgot your password?" : step === "reset" ? "Set a new password" : "Password updated";
  return (
    <main className="container" style={{ maxWidth: 520, paddingTop: 20, paddingBottom: 40 }}>
      <Link className="text-link" href="/login"><ArrowLeft size={17} /> Back to sign in</Link>
      <div className="panel" style={{ marginTop: 20, padding: 25 }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <SafeImage className="access-logo" src={ASSETS.logo} alt="Crescent Cafe" width={84} height={88} priority />
          <h1 style={{ fontFamily: "Georgia,serif", margin: "8px 0 5px", fontSize: 28 }}>{heading}</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            {step === "email" && "Enter your email and we will send you a code."}
            {step === "reset" && `We sent a ${otpLength}-digit code to ${maskEmail(email)}.`}
            {step === "done" && "You have been signed out on all devices. Taking you to sign in…"}
          </p>
        </div>

        {step === "email" && (
          <form onSubmit={sendCode} className="portal-list" noValidate>
            <TextField id="fp-email" label="Email address" type="email" value={email} onChange={(e) => { setEmail(e.target.value); clear("email"); }} autoComplete="email" error={errors.email} />
            {error && <div className="error-box" role="alert">{error}</div>}
            <button className="gold-button" style={{ width: "100%" }} disabled={busy} aria-busy={busy}>{busy ? "Sending…" : "Send code"}</button>
            <p className="muted" style={{ fontSize: 13, textAlign: "center", margin: 0 }}>Staff and riders: ask the cafe owner to reset your password.</p>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={reset} className="portal-list" noValidate>
            <ErrorSummary items={[{ id: "fp-otp", message: errors.otp }, { id: "fp-password", message: errors.password }, { id: "fp-confirm", message: errors.confirm }]} />
            <div className="notice" role="status"><MailCheck size={14} style={{ display: "inline", marginRight: 6 }} aria-hidden="true" />Didn’t get it? Check your spam or junk folder. It can take a minute to arrive. <a className="text-link" href="mailto:">Open my email app</a></div>
            <TextField id="fp-otp" label="Code from your email" className="otp-field" value={otp} disabled={Boolean(resetToken)} onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 8)); clear("otp"); }} inputMode="numeric" autoComplete="one-time-code" placeholder={"•".repeat(otpLength)} error={errors.otp}
              hint={resetToken ? "Code accepted." : expired ? "This code has expired." : `Valid for ${formatCountdown(validFor)}`} />
            <PasswordField id="fp-password" label="New password" value={password} onChange={(e) => { setPassword(e.target.value); clear("password"); }} autoComplete="new-password" error={errors.password} />
            <PasswordRules rules={passwordRules(password)} started={password.length > 0} />
            <PasswordField id="fp-confirm" label="Confirm new password" value={confirm} onChange={(e) => { setConfirm(e.target.value); clear("confirm"); }} autoComplete="new-password" error={errors.confirm} />
            {error && <div className="error-box" role="alert">{error}</div>}
            <button className="gold-button" style={{ width: "100%" }} disabled={busy} aria-busy={busy}>{busy ? "Saving…" : "Update password"}</button>
            <div className="action-row" style={{ justifyContent: "space-between" }}>
              <button type="button" className="text-link" onClick={() => { setStep("email"); setError(""); setErrors({}); }}>Use a different email</button>
              <button type="button" className="text-link" disabled={busy || wait > 0} onClick={() => void sendCode()}>{wait > 0 ? `Send a new code in ${formatCountdown(wait)}` : "Send a new code"}</button>
            </div>
          </form>
        )}

        {step === "done" && <div className="success-box" role="status">Your password was changed. Use your new password to sign in.</div>}
      </div>
    </main>
  );
}
