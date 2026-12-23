/** Notifications of the browser. A push carries no content: the service worker then reads the notices. */

import { fromBase64 } from "./crypto/bytes.ts";

/** Whether this browser can wake the app. On an iPhone the app must be on the home screen first. */
export function pushExists(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function manager(): Promise<PushManager> {
  return (await navigator.serviceWorker.ready).pushManager;
}

/** Return the address of this browser at its push service, if it has one. */
export async function pushAddress(): Promise<string | null> {
  if (!pushExists() || !(await navigator.serviceWorker.getRegistration())) {
    return null;
  }
  return (await (await manager()).getSubscription())?.endpoint ?? null;
}

/** Ask the person, then the push service of the browser. */
export async function startPush(key: string): Promise<string> {
  if ((await window.Notification.requestPermission()) !== "granted") {
    throw new Error(
      "O navegador não deixa mostrar notificações. Muda a permissão nas definições deste site.",
    );
  }
  const subscription = await (
    await manager()
  ).subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64(key) });
  return subscription.endpoint;
}

/** Stop push in this browser. */
export async function stopPush(): Promise<void> {
  await (await (await manager()).getSubscription())?.unsubscribe();
}
