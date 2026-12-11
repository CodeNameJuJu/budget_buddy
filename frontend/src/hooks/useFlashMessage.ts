import { useCallback, useEffect, useRef, useState } from "react"
import { haptic } from "@/lib/utils"

export interface FlashMessageAction {
  label: string
  onClick: () => void
}

export interface FlashMessageState {
  type: "success" | "error"
  text: string
  // Optional button shown with the message, such as Undo
  action?: FlashMessageAction
}

// A short-lived success or error message for a page, so failed saves are shown
// to the user instead of only being logged
export function useFlashMessage(durationMs = 4000) {
  const [message, setMessage] = useState<FlashMessageState | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const clearMessage = useCallback(() => {
    clearTimeout(timer.current)
    setMessage(null)
  }, [])

  const showMessage = useCallback((type: FlashMessageState["type"], text: string, action?: FlashMessageAction) => {
    clearTimeout(timer.current)
    // A buzz on phones confirms a save without having to read the message
    if (type === "success") haptic()
    setMessage({ type, text, action })
    // Leave time to reach the action button
    timer.current = setTimeout(() => setMessage(null), action ? durationMs * 2 : durationMs)
  }, [durationMs])

  const showError = useCallback((error: unknown, fallback: string) => {
    showMessage("error", error instanceof Error && error.message ? error.message : fallback)
  }, [showMessage])

  useEffect(() => () => clearTimeout(timer.current), [])

  return { message, showMessage, showError, clearMessage }
}
