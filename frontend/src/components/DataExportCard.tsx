import { useState } from "react"
import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"
import { downloadFile } from "@/lib/api"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

// "Download my data" on the Profile page: everything stored about you and
// your account, as a ZIP of spreadsheets plus one JSON file
export default function DataExportCard() {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#ABA9A2]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const [isDownloading, setIsDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDownload() {
    setIsDownloading(true)
    setError(null)
    try {
      await downloadFile("/auth/export", "bere-bietjie-data.zip")
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not download your data")
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <section className="glass-strong rounded-2xl shadow-xl border p-4 xs:p-6 mb-4 xs:mb-6 w-full">
      <h2 className={cn("text-lg xs:text-xl font-semibold flex items-center gap-2", strongText)}>
        <Download className="h-5 w-5 flex-shrink-0 text-[#6BAF92]" />
        Download my data
      </h2>
      <p className={cn("text-sm mt-1", mutedText)}>
        A copy of everything we store about you and your account: a spreadsheet (CSV) for each kind of data, plus one complete JSON file. Passwords and login tokens are not included.
      </p>
      {error && <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>}
      <Button variant="outline" className="mt-4" onClick={handleDownload} disabled={isDownloading}>
        <Download className="h-4 w-4 mr-2" />
        {isDownloading ? "Preparing..." : "Download my data"}
      </Button>
    </section>
  )
}
