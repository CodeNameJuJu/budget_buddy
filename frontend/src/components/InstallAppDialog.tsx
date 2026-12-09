import { Download, Share, PlusSquare, MoreVertical } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { isIOSDevice } from "@/lib/installApp"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

interface InstallAppDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

// Step-by-step install instructions, for browsers without an install prompt
// (Safari on iPhone and iPad, or when Chrome has not offered one yet)
export default function InstallAppDialog({ open, onOpenChange }: InstallAppDialogProps) {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const isIOS = isIOSDevice()

  const steps = isIOS
    ? [
        { icon: Share, text: "Open this page in Safari and tap the Share button (the square with an arrow)." },
        { icon: PlusSquare, text: "Scroll down and tap Add to Home Screen, then Add." },
        { icon: Download, text: "Open Bêre Bietjie from your Home Screen. To get alerts as notifications, turn them on under Profile, Alerts." },
      ]
    : [
        { icon: MoreVertical, text: "Open this page in Chrome and tap the menu (three dots) at the top right." },
        { icon: PlusSquare, text: "Tap Install app or Add to Home screen, then Install." },
        { icon: Download, text: "Open Bêre Bietjie from your home screen or app list." },
      ]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className={strongText}>Install Bêre Bietjie</DialogTitle>
          <DialogDescription className={mutedText}>
            Add the app to your home screen. It opens full screen like any other app, and can send you notifications.
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-3">
          {steps.map((step, index) => (
            <li key={step.text} className="flex items-start gap-3">
              <span className="flex-shrink-0 h-7 w-7 rounded-full bg-[#6BAF92] text-white text-xs font-bold flex items-center justify-center">{index + 1}</span>
              <p className={cn("text-sm pt-1", strongText)}>
                <step.icon className={cn("inline h-4 w-4 mr-1 -mt-0.5", mutedText)} />
                {step.text}
              </p>
            </li>
          ))}
        </ol>
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Got it</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
