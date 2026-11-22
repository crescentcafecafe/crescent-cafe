"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageOf } from "@/lib/api";

/** Runs one mutation at a time with busy / error / success state. Returns true when it succeeded. */
export function useAction(onSuccess?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const callback = useRef(onSuccess);
  useEffect(() => { callback.current = onSuccess; });

  const run = useCallback(async (fn: () => Promise<unknown>, message = "") => {
    setBusy(true); setError(""); setSuccess("");
    try { await fn(); setSuccess(message); callback.current?.(); return true; }
    catch (e) { setError(messageOf(e)); return false; }
    finally { setBusy(false); }
  }, []);

  return { busy, error, success, run, setError, setSuccess };
}
