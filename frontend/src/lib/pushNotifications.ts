import { del, get, post, type APIResponse } from "./api"

// Phone notifications for alerts, using the browser's Push API. On iPhone and
// iPad they only work once the app has been added to the Home Screen.

export type PushStatus = "unsupported" | "needs_install" | "unavailable" | "blocked" | "off" | "on"

function urlBase64ToBytes(base64: string): ArrayBuffer {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes.buffer
}

function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

function isInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

async function getConfig(): Promise<{ enabled: boolean; public_key: string }> {
  const response = await get<APIResponse<{ enabled: boolean; public_key: string }>>("/push/config")
  return response.data
}

export async function getPushStatus(): Promise<PushStatus> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
  if (!supported) return isIOS() && !isInstalled() ? "needs_install" : "unsupported"
  if (!(await getConfig()).enabled) return "unavailable"
  if (Notification.permission === "denied") return "blocked"
  const registration = await navigator.serviceWorker.ready
  return (await registration.pushManager.getSubscription()) ? "on" : "off"
}

export async function turnOnPush(): Promise<PushStatus> {
  const permission = await Notification.requestPermission()
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off"

  const config = await getConfig()
  const registration = await navigator.serviceWorker.ready
  const subscription = (await registration.pushManager.getSubscription())
    || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(config.public_key) }))
  await post<APIResponse<null>>("/push/subscription", subscription.toJSON())
  return "on"
}

export async function turnOffPush(): Promise<PushStatus> {
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.getSubscription()
  if (subscription) {
    await del<APIResponse<null>>("/push/subscription", { endpoint: subscription.endpoint })
    await subscription.unsubscribe()
  }
  return "off"
}
