import { Link } from "react-router-dom"
import { ArrowLeft } from "lucide-react"
import { useTheme } from "@/contexts/ThemeContext"
import { cn } from "@/lib/utils"

export interface LegalSection {
  heading: string
  paragraphs?: string[]
  points?: string[]
}

interface LegalPageProps {
  title: string
  effectiveDate: string
  intro: string
  sections: LegalSection[]
}

export const legalContactEmail = "julianstone98@gmail.com"

// Shared layout for the terms of service and privacy policy. Public pages,
// so people can read them before signing up.
export default function LegalPage({ title, effectiveDate, intro, sections }: LegalPageProps) {
  const { theme } = useTheme()
  const mutedText = theme === "light" ? "text-[#6C7A73]" : "text-[#B5AD9F]"
  const strongText = theme === "light" ? "text-[#1F2A24]" : "text-[#EDEBE6]"
  const accentText = theme === "light" ? "text-[#6BAF92]" : "text-[#88B39B]"

  /* -------------------------------- */
  /* RENDER METHODS */
  /* -------------------------------- */

  function renderSection(section: LegalSection, index: number) {
    return (
      <section key={section.heading} className="space-y-2">
        <h2 className={cn("text-lg font-semibold", strongText)}>{index + 1}. {section.heading}</h2>
        {section.paragraphs?.map((paragraph) => (
          <p key={paragraph} className={cn("text-sm leading-relaxed", mutedText)}>{paragraph}</p>
        ))}
        {section.points && (
          <ul className={cn("list-disc pl-5 space-y-1 text-sm leading-relaxed", mutedText)}>
            {section.points.map((point) => <li key={point}>{point}</li>)}
          </ul>
        )}
      </section>
    )
  }

  function render() {
    return (
      <div className="app-backdrop min-h-screen px-4 py-8 sm:px-6 mobile-safe-area">
        <article className="glass-card mx-auto max-w-3xl space-y-6 p-5 sm:p-8">
          <Link to="/" className={cn("inline-flex items-center gap-1 text-sm hover:underline", accentText)}>
            <ArrowLeft className="h-4 w-4" />
            Bêre Bietjie
          </Link>
          <header className="space-y-2">
            <h1 className={cn("text-2xl sm:text-3xl font-bold", strongText)}>{title}</h1>
            <p className={cn("text-xs", mutedText)}>Effective {effectiveDate}</p>
            <p className={cn("text-sm leading-relaxed", mutedText)}>{intro}</p>
          </header>
          {sections.map(renderSection)}
          <footer className={cn("border-t glass-divider pt-4 text-sm", mutedText)}>
            Questions? Email <a href={`mailto:${legalContactEmail}`} className={cn("hover:underline", accentText)}>{legalContactEmail}</a>.
            {" "}See also the <Link to={title.startsWith("Privacy") ? "/terms" : "/privacy"} className={cn("hover:underline", accentText)}>{title.startsWith("Privacy") ? "terms of service" : "privacy policy"}</Link>.
          </footer>
        </article>
      </div>
    )
  }

  return render()
}
