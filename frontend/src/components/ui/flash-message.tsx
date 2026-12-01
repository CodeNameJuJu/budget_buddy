import { cn } from "@/lib/utils"
import { useTheme } from "@/contexts/ThemeContext"
import type { FlashMessageState } from "@/hooks/useFlashMessage"

export function FlashMessage({ message }: { message: FlashMessageState | null }) {
  const { theme } = useTheme()
  if (!message) return null
  return (
    <div
      role={message.type === "error" ? "alert" : "status"}
      className={cn(
        "p-3 rounded-lg text-sm",
        message.type === "success"
          ? theme === "light" ? "bg-[#6BAF92]/20 text-[#6BAF92]" : "bg-[#6BAF92]/20 text-[#88B39B]"
          : "bg-red-500/20 text-red-400"
      )}
    >
      {message.text}
    </div>
  )
}
