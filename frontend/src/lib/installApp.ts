import { useEffect, useState } from "react"

// Installing the app on a phone's home screen. Chrome and Edge fire
// beforeinstallprompt once, early, so it is captured as soon as this module
// loads and kept until the user presses Install. Safari on iPhone has no
// prompt, so the app shows the Share > Add to Home Screen steps instead.

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

let deferredPrompt: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((listener) => listener())
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    deferredPrompt = event as InstallPromptEvent
    notify()
  })
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null
    notify()
  })
}

export function isAppInstalled(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function isIOSDevice(): boolean {
  // iPadOS reports itself as a Mac, so also check for a touch screen
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
}

export function isPhoneOrTablet(): boolean {
  return isIOSDevice() || /android|mobile/i.test(navigator.userAgent)
}

export function useInstallApp() {
  const [, setVersion] = useState(0)

  useEffect(() => {
    const listener = () => setVersion((v) => v + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  // Shows the browser's own install prompt; returns false when there is none
  async function promptInstall(): Promise<boolean> {
    if (!deferredPrompt) return false
    const event = deferredPrompt
    deferredPrompt = null
    notify()
    await event.prompt()
    await event.userChoice
    return true
  }

  return {
    isInstalled: isAppInstalled(),
    canPrompt: deferredPrompt !== null,
    isIOS: isIOSDevice(),
    promptInstall,
  }
}
