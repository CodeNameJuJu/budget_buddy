import { useCallback, useEffect, useRef, useState } from "react"

export interface FlashMessageState {
  type: "success" | "error"
  text: string
}

// A short-lived success or error message for a page, so failed saves are shown
// to the user instead of only being logged
export function useFlashMessage(durationMs = 4000) {
  const [message, setMessage] = useState<FlashMessageState | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  const showMessage = useCallback((type: FlashMessageState["type"], text: string) => {
    clearTimeout(timer.current)
    setMessage({ type, text })
    timer.current = setTimeout(() => setMessage(null), durationMs)
  }, [durationMs])

  const showError = useCallback((error: unknown, fallback: string) => {
    showMessage("error", error instanceof Error && error.message ? error.message : fallback)
  }, [showMessage])

  useEffect(() => () => clearTimeout(timer.current), [])

  return { message, showMessage, showError }
}
