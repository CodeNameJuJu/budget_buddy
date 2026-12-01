import { useState } from "react"
import { Smartphone, X } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import InstallAppDialog from "@/components/InstallAppDialog"
import { isPhoneOrTablet, useInstallApp } from "@/lib/installApp"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

const DISMISSED_KEY = "install-app-card-dismissed"

// "Install the app" on Home, for people on a phone or tablet who haven't
// installed it. It can be dismissed; the profile menu keeps the option.
export default function InstallAppCard() {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const { isInstalled, canPrompt, promptInstall } = useInstallApp()
  const [isDismissed, setIsDismissed] = useState(() => localStorage.getItem(DISMISSED_KEY) === "true")
  const [showSteps, setShowSteps] = useState(false)

  if (isInstalled || isDismissed || !isPhoneOrTablet()) return null

  async function handleInstall() {
    if (!(await promptInstall())) setShowSteps(true)
  }

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "true")
    setIsDismissed(true)
  }

  return (
    <Card className="glass-card mb-6">
      <CardContent className="pt-6 flex items-start gap-3">
        <div className="p-2 rounded-full bg-[#6BAF92]/20 text-[#6BAF92] flex-shrink-0">
          <Smartphone className="h-5 w-5" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <p className={cn("text-sm font-semibold", strongText)}>Get the app on your phone</p>
          <p className={cn("text-xs", mutedText)}>Add Bêre Bietjie to your home screen to open it in one tap and get alerts as notifications.</p>
          <Button size="sm" onClick={handleInstall}>{canPrompt ? "Install app" : "Show me how"}</Button>
        </div>
        <button type="button" onClick={dismiss} className={cn("p-1 rounded flex-shrink-0", mutedText)} aria-label="Hide">
          <X className="h-4 w-4" />
        </button>
        <InstallAppDialog open={showSteps} onOpenChange={setShowSteps} />
      </CardContent>
    </Card>
  )
}
