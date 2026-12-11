import { cn } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import type { FlashMessageState } from "@/hooks/useFlashMessage"

interface FlashMessageProps {
  message: FlashMessageState | null
  // Float over the bottom of the screen instead of taking up space in the
  // page, so the content doesn't move when the message appears and goes
  floating?: boolean
}

export function FlashMessage({ message, floating }: FlashMessageProps) {
  const { theme } = useTheme()
  if (!message) return null
  const isLight = theme === "light"
  const colours = message.type === "success"
    ? floating
      ? isLight ? "bg-[#E6F2EC] text-[#2F6B50] border-[#6BAF92]/40" : "bg-[#1F2A24] text-[#88B39B] border-[#6BAF92]/40"
      : isLight ? "bg-[#6BAF92]/20 text-[#6BAF92]" : "bg-[#6BAF92]/20 text-[#88B39B]"
    : floating
      ? isLight ? "bg-[#FBE9E9] text-red-600 border-red-400/40" : "bg-[#2A1F1F] text-red-400 border-red-400/40"
      : "bg-red-500/20 text-red-400"
  return (
    <div
      role={message.type === "error" ? "alert" : "status"}
      className={cn(
        "p-3 rounded-lg text-sm flex items-center justify-between gap-3",
        floating && "fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-6 inset-x-4 z-[60] border shadow-lg sm:left-auto sm:right-6 sm:w-96",
        colours
      )}
    >
      <span>{message.text}</span>
      {message.action && (
        <button type="button" className="font-semibold underline underline-offset-2 flex-shrink-0" onClick={message.action.onClick}>
          {message.action.label}
        </button>
      )}
    </div>
  )
}
