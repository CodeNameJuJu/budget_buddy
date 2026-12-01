import { useEffect, useRef, useState } from "react"
import { Bell } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { alertsApi, type AlertSetting, type AlertSettingType } from "@/lib/api"
import { getPushStatus, turnOffPush, turnOnPush, type PushStatus } from "@/lib/pushNotifications"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface SettingDescription {
  title: string
  description: string
  // Options for the setting's threshold, when it has one
  thresholdLabel?: string
  thresholdOptions?: { value: number; label: string }[]
}

const SETTINGS: Record<AlertSettingType, SettingDescription> = {
  budgets: {
    title: "Budget running low",
    description: "When a budget passes a percentage this month, and again if it goes over.",
    thresholdLabel: "Warn at",
    thresholdOptions: [50, 60, 70, 75, 80, 85, 90, 95, 100].map((value) => ({ value, label: `${value}%` })),
  },
  bills: {
    title: "Bills due and missed",
    description: "A reminder before a bill's due day, and a nudge if the day passes and it hasn't been captured.",
    thresholdLabel: "Remind me",
    thresholdOptions: [
      { value: 0, label: "On the day" },
      ...[1, 2, 3, 5, 7].map((value) => ({ value, label: `${value} day${value === 1 ? "" : "s"} before` })),
    ],
  },
  payday: {
    title: "Payday",
    description: "When your regular income is recorded, with what's safe to spend for the month.",
  },
  month_review: {
    title: "Month in review",
    description: "On payday, a summary of last month: what came in, what went out and any budgets that went over.",
  },
}

// Alert settings on the Profile page (opened from the bell). Each change is
// saved straight away and undone if saving fails.
export default function AlertSettingsCard() {
  const { theme } = useTheme()
  const isLight = theme === "light"
  const mutedText = isLight ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = isLight ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const cardRef = useRef<HTMLElement>(null)

  const [settings, setSettings] = useState<AlertSetting[]>([])
  const [savingType, setSavingType] = useState<AlertSettingType | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null)
  const [isChangingPush, setIsChangingPush] = useState(false)

  useEffect(() => {
    alertsApi.getSettings()
      .then((response) => setSettings(response.data || []))
      .catch(() => setError("Could not load your alert settings"))
  }, [])

  useEffect(() => {
    getPushStatus().then(setPushStatus).catch(() => setPushStatus("unsupported"))
  }, [])

  async function togglePush(enabled: boolean) {
    setIsChangingPush(true)
    setError(null)
    try {
      setPushStatus(enabled ? await turnOnPush() : await turnOffPush())
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not change notifications on this device")
    } finally {
      setIsChangingPush(false)
    }
  }

  // The bell's "Alert settings" link opens /profile#alerts
  useEffect(() => {
    if (window.location.hash === "#alerts" && settings.length > 0) {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
    }
  }, [settings.length])

  async function save(updated: AlertSetting) {
    const previous = settings
    setSettings(settings.map((s) => (s.type === updated.type ? updated : s)))
    setSavingType(updated.type)
    setError(null)
    try {
      await alertsApi.saveSetting(updated.type, { enabled: updated.enabled, threshold: updated.threshold })
    } catch (err) {
      setSettings(previous)
      setError(err instanceof Error && err.message ? err.message : "Could not save the setting")
    } finally {
      setSavingType(null)
    }
  }

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderSetting(setting: AlertSetting) {
    const description = SETTINGS[setting.type]
    if (!description) return null
    const switchID = `alert-setting-${setting.type}`
    return (
      <li key={setting.type} className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b glass-divider last:border-b-0">
        <div className="flex-1 min-w-0">
          <label htmlFor={switchID} className={cn("text-sm font-medium", strongText)}>{description.title}</label>
          <p className={cn("text-xs mt-0.5", mutedText)}>{description.description}</p>
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          {description.thresholdOptions && (
            <label className={cn("flex items-center gap-2 text-xs", mutedText)}>
              {description.thresholdLabel}
              <select
                className="glass-input h-8 rounded-md border px-2 text-sm shadow-sm disabled:opacity-50"
                value={setting.threshold ?? ""}
                disabled={!setting.enabled || savingType === setting.type}
                onChange={(e) => save({ ...setting, threshold: Number(e.target.value) })}
              >
                {description.thresholdOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          )}
          <Switch
            id={switchID}
            checked={setting.enabled}
            disabled={savingType === setting.type}
            onCheckedChange={(enabled: boolean) => save({ ...setting, enabled })}
          />
        </div>
      </li>
    )
  }

  function renderPushSetting() {
    if (pushStatus === null || pushStatus === "unavailable" || pushStatus === "unsupported") return null
    const notes: Partial<Record<PushStatus, string>> = {
      needs_install: "On iPhone and iPad, first add the app to your Home Screen (Share, then Add to Home Screen) and open it from there.",
      blocked: "Notifications are blocked for this site. Allow them in your browser or phone settings, then come back here.",
      off: "Get your alerts as notifications on this device, even when the app is closed.",
      on: "Your alerts are sent to this device as notifications.",
    }
    return (
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 py-4 border-b glass-divider">
        <div className="flex-1 min-w-0">
          <label htmlFor="alert-push" className={cn("text-sm font-medium", strongText)}>Notifications on this device</label>
          <p className={cn("text-xs mt-0.5", mutedText)}>{notes[pushStatus]}</p>
        </div>
        {(pushStatus === "on" || pushStatus === "off") && (
          <Switch id="alert-push" checked={pushStatus === "on"} disabled={isChangingPush} onCheckedChange={togglePush} />
        )}
      </div>
    )
  }

  function render() {
    return (
      <section id="alerts" ref={cardRef} className="glass-strong backdrop-blur-md rounded-2xl shadow-xl border p-4 xs:p-6 mb-4 xs:mb-6 w-full scroll-mt-6">
        <h2 className={cn("text-lg xs:text-xl font-semibold flex items-center gap-2", strongText)}>
          <Bell className="h-5 w-5 flex-shrink-0 text-[#6BAF92]" />
          Alerts
        </h2>
        <p className={cn("text-sm mt-1", mutedText)}>Choose what the bell tells you about. Changes are saved straight away.</p>
        {error && <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>}
        {renderPushSetting()}
        <ul className="mt-2">{settings.map(renderSetting)}</ul>
      </section>
    )
  }

  return render()
}
