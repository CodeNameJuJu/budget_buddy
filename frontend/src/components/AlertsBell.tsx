import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AlertCircle, AlertTriangle, Bell, CheckCheck, Info, Settings, Trash2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAlerts } from "@/contexts/AlertsContext"
import { useTheme } from "@/contexts/ThemeContext"
import type { Alert } from "@/lib/api"
import { cn, formatDate } from "@/lib/utils"

function timeAgo(isoDate: string): string {
  const minutes = Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000)
  if (minutes < 1) return "Just now"
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`
  return formatDate(isoDate)
}

interface AlertsBellProps {
  // Which way the dropdown opens: from the right edge (header) or left (sidebar)
  align?: "left" | "right"
}

// Bell with the unread count. Opening it loads the latest alerts; clicking an
// alert marks it as read and opens the page it is about.
export default function AlertsBell({ align = "right" }: AlertsBellProps) {
  const { alerts, unreadCount, isLoading, error, loadAlerts, markAsRead, markAllAsRead, dismiss, clearAll } = useAlerts()
  const { theme } = useTheme()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    if (!isOpen) return
    function handleClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false)
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false)
    }
    document.addEventListener("mousedown", handleClick)
    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("mousedown", handleClick)
      document.removeEventListener("keydown", handleKey)
    }
  }, [isOpen])

  function toggle() {
    if (!isOpen) loadAlerts()
    setIsOpen(!isOpen)
  }

  function openAlert(alert: Alert) {
    markAsRead(alert.id)
    setIsOpen(false)
    if (alert.link) navigate(alert.link)
  }

  function openSettings() {
    setIsOpen(false)
    navigate("/profile#alerts")
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderIcon(alert: Alert) {
    if (alert.severity === "critical") return <AlertTriangle className="h-4 w-4 text-red-400" />
    if (alert.severity === "warning") return <AlertCircle className={cn("h-4 w-4", isLight ? "text-[#C97C5D]" : "text-[#D9A07F]")} />
    return <Info className={cn("h-4 w-4", isLight ? "text-[#6BAF92]" : "text-[#88B39B]")} />
  }

  function renderAlert(alert: Alert) {
    return (
      <li key={alert.id} className={cn("group relative flex gap-3 px-4 py-3 border-b glass-divider", !alert.is_read && (isLight ? "bg-[#6BAF92]/10" : "bg-[#6BAF92]/10"))}>
        <div className="mt-0.5 flex-shrink-0">{renderIcon(alert)}</div>
        <button type="button" onClick={() => openAlert(alert)} className="flex-1 min-w-0 text-left">
          <p className={cn("text-sm font-medium pr-6", strongText)}>{alert.title}</p>
          <p className={cn("text-xs mt-0.5", mutedText)}>{alert.message}</p>
          <p className={cn("text-[11px] mt-1", mutedText)}>{timeAgo(alert.created_date)}</p>
        </button>
        {!alert.is_read && <span className="absolute right-4 top-4 h-2 w-2 rounded-full bg-[#6BAF92]" aria-label="Unread" />}
        <button
          type="button"
          onClick={() => dismiss(alert.id)}
          className={cn("absolute right-3 bottom-3 p-1 rounded sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity", mutedText, "hover:text-red-400")}
          aria-label={`Dismiss ${alert.title}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </li>
    )
  }

  function renderList() {
    if (isLoading && alerts.length === 0) return <p className={cn("px-4 py-8 text-center text-sm", mutedText)}>Loading...</p>
    if (alerts.length === 0) {
      return (
        <div className="px-4 py-10 text-center">
          <Bell className={cn("h-8 w-8 mx-auto mb-2", mutedText)} />
          <p className={cn("text-sm font-medium", strongText)}>You're all caught up</p>
          <p className={cn("text-xs mt-1", mutedText)}>We'll let you know when a budget runs low, a bill is due or payday arrives.</p>
        </div>
      )
    }
    return <ul className="max-h-[60vh] overflow-y-auto">{alerts.map(renderAlert)}</ul>
  }

  function renderPanel() {
    return (
      <div
        role="dialog"
        aria-label="Alerts"
        className={cn("glass-strong absolute z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] rounded-xl overflow-hidden shadow-xl", align === "right" ? "right-0" : "left-0")}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b glass-divider">
          <p className={cn("font-semibold", strongText)}>Alerts</p>
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={markAllAsRead}>
                <CheckCheck className="h-3.5 w-3.5 mr-1" />
                Mark all as read
              </Button>
            )}
            {alerts.length > 0 && (
              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={clearAll}>
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Clear all
              </Button>
            )}
          </div>
        </div>
        {error && <p role="alert" className="px-4 py-2 text-xs text-red-400">{error}</p>}
        {renderList()}
        <button type="button" onClick={openSettings} className={cn("w-full flex items-center justify-center gap-2 px-4 py-3 text-xs font-medium hover:underline", mutedText)}>
          <Settings className="h-3.5 w-3.5" />
          Alert settings
        </button>
      </div>
    )
  }

  function render() {
    return (
      <div className="relative" ref={containerRef}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={isOpen}
          aria-label={unreadCount > 0 ? `Alerts, ${unreadCount} unread` : "Alerts"}
          className={cn("relative p-2.5 rounded-full transition-colors", mutedText, isLight ? "hover:bg-white/60" : "hover:bg-white/10")}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[1.25rem] h-5 px-1 rounded-full bg-red-500 text-white text-[11px] font-semibold flex items-center justify-center">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
        {isOpen && renderPanel()}
      </div>
    )
  }

  return render()
}
