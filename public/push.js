const bytes = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const b64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** "unsupported" | "default" | "granted" | "denied" */
export const permission = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window ? Notification.permission : "unsupported";

/** Must start from a tap the first time: iPhone refuses to ask otherwise. */
export async function subscribe(vapidKey, save) {
  if (Notification.permission === "default" && (await Notification.requestPermission()) !== "granted") return false;
  if (Notification.permission !== "granted") return false;
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  const key = sub?.options.applicationServerKey;
  if (sub && key && b64(key) !== vapidKey) { await sub.unsubscribe(); sub = null; }
  sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(vapidKey) });
  await save({ endpoint: sub.endpoint, p256dh: b64(sub.getKey("p256dh")), auth: b64(sub.getKey("auth")) });
  return true;
}
