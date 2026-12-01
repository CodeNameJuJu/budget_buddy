import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { alertsApi, type Alert } from "@/lib/api"

const UNREAD_POLL_MS = 60_000

interface AlertsContextType {
  alerts: Alert[]
  unreadCount: number
  isLoading: boolean
  error: string | null
  loadAlerts: () => Promise<void>
  markAsRead: (alertID: number) => Promise<void>
  markAllAsRead: () => Promise<void>
  dismiss: (alertID: number) => Promise<void>
  clearAll: () => Promise<void>
}

const AlertsContext = createContext<AlertsContextType | undefined>(undefined)

// One place for alerts, so the bell badge always matches the list: marking an
// alert as read anywhere updates the count straight away
export function AlertsProvider({ children }: { children: ReactNode }) {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshCount = useCallback(async () => {
    try {
      const response = await alertsApi.unreadCount()
      setUnreadCount(response.data?.unread || 0)
    } catch {
      // Keep the last known count; the next poll tries again
    }
  }, [])

  // Keep the badge current while the app is open
  useEffect(() => {
    refreshCount()
    const interval = setInterval(refreshCount, UNREAD_POLL_MS)
    window.addEventListener("focus", refreshCount)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refreshCount)
    }
  }, [refreshCount])

  const loadAlerts = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const response = await alertsApi.list()
      const list = response.data || []
      setAlerts(list)
      setUnreadCount(list.filter((a) => !a.is_read).length)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not load your alerts")
    } finally {
      setIsLoading(false)
    }
  }, [])

  // Each change is shown immediately and undone if the server rejects it
  async function applyOptimistically(nextAlerts: Alert[], request: () => Promise<unknown>, failure: string) {
    const previous = alerts
    setAlerts(nextAlerts)
    setUnreadCount(nextAlerts.filter((a) => !a.is_read).length)
    try {
      await request()
    } catch {
      setAlerts(previous)
      setUnreadCount(previous.filter((a) => !a.is_read).length)
      setError(failure)
    }
  }

  async function markAsRead(alertID: number) {
    const target = alerts.find((a) => a.id === alertID)
    if (!target || target.is_read) return
    await applyOptimistically(
      alerts.map((a) => (a.id === alertID ? { ...a, is_read: true } : a)),
      () => alertsApi.markAsRead(alertID),
      "Could not mark the alert as read"
    )
  }

  async function markAllAsRead() {
    await applyOptimistically(alerts.map((a) => ({ ...a, is_read: true })), () => alertsApi.markAllAsRead(), "Could not mark your alerts as read")
  }

  async function dismiss(alertID: number) {
    await applyOptimistically(alerts.filter((a) => a.id !== alertID), () => alertsApi.dismiss(alertID), "Could not dismiss the alert")
  }

  async function clearAll() {
    await applyOptimistically([], () => alertsApi.clearAll(), "Could not clear your alerts")
  }

  return (
    <AlertsContext.Provider value={{ alerts, unreadCount, isLoading, error, loadAlerts, markAsRead, markAllAsRead, dismiss, clearAll }}>
      {children}
    </AlertsContext.Provider>
  )
}

export function useAlerts() {
  const context = useContext(AlertsContext)
  if (!context) throw new Error("useAlerts must be used inside AlertsProvider")
  return context
}
