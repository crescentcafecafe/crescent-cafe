import { api } from "@/lib/api";

export type PushSetupResult =
  | { status: "enabled"; installId: string }
  | { status: "not-configured" }
  | { status: "unsupported" }
  | { status: "denied" }
  | { status: "unavailable"; message: string };

function firebaseConfig() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  };
  return Object.values(config).every(Boolean) ? config : null;
}

function installId() {
  const key = "cc_install_id";
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

export async function enableBrowserPush(): Promise<PushSetupResult> {
  if (!firebaseConfig() || !process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY) return { status: "not-configured" };
  if (typeof window === "undefined" || !("Notification" in window) || !("serviceWorker" in navigator)) return { status: "unsupported" };
  try {
    const messagingSdk = await import("firebase/messaging");
    if (!(await messagingSdk.isSupported())) return { status: "unsupported" };
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return { status: "denied" };

    const appSdk = await import("firebase/app");
    const config = firebaseConfig();
    if (!config) return { status: "not-configured" };
    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(config);
    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    const messaging = messagingSdk.getMessaging(app);
    const token = await messagingSdk.getToken(messaging, {
      vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return { status: "unavailable", message: "Firebase did not return a browser notification token." };
    const id = installId();
    await api("/notifications/devices", {
      method: "POST",
      body: JSON.stringify({
        install_id: id,
        fcm_token: token,
        platform: "web",
        device_model: navigator.userAgent.slice(0, 120),
        app_version: "web-1.0.0",
        locale: navigator.language.slice(0, 20),
        notifications_enabled: true,
      }),
    });
    messagingSdk.onMessage(messaging, (payload) => {
      window.dispatchEvent(new CustomEvent("crescent:push", { detail: payload }));
    });
    return { status: "enabled", installId: id };
  } catch (error) {
    return { status: "unavailable", message: error instanceof Error ? error.message : "Browser notifications could not be enabled." };
  }
}
