/** New-order alarm helpers. Kept free of React so the rules are easy to test. */

export type PendingLike = { id: string };

/** Orders that should still make noise: waiting for a decision and not silenced by the admin. */
export function ringingOrders<T extends PendingLike>(pending: T[], muted: ReadonlySet<string>): T[] {
  return pending.filter((o) => !muted.has(o.id));
}

/** Keep only mute choices that still matter, so a muted order that was decided can never hide a later one. */
export function pruneMuted(muted: ReadonlySet<string>, pending: PendingLike[]): Set<string> {
  const live = new Set(pending.map((o) => o.id));
  return new Set([...muted].filter((id) => live.has(id)));
}

type AudioCtor = typeof AudioContext;
let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
  }
  return context;
}

/** Browsers only allow sound after a click or tap, so this must be called from a user gesture. */
export async function unlockAudio(): Promise<boolean> {
  const ctx = audioContext();
  if (!ctx) return false;
  try { if (ctx.state !== "running") await ctx.resume(); } catch { return false; }
  return ctx.state === "running";
}

export function audioUnlocked(): boolean { return context?.state === "running"; }

/** Two-tone doorbell, about 0.7 seconds. */
export function playAlarmTone(): void {
  const ctx = audioContext();
  if (!ctx || ctx.state !== "running") return;
  const start = ctx.currentTime + 0.02;
  [[880, 0], [660, 0.32]].forEach(([freq, offset]) => {
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = "sine"; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.35, start + offset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + offset); osc.stop(start + offset + 0.32);
  });
}

let orderAudio: HTMLAudioElement | null = null;

/** Plays the cafe's order tune (public/assets/new_order.mp3). Falls back to the built-in doorbell if the file cannot play. */
export function playOrderSound(): void {
  if (typeof window === "undefined") return;
  try {
    if (!orderAudio) { orderAudio = new Audio("/assets/new_order.mp3"); orderAudio.preload = "auto"; }
    orderAudio.currentTime = 0;
    const p = orderAudio.play();
    if (p && typeof p.catch === "function") p.catch(() => playAlarmTone());
  } catch { playAlarmTone(); }
}