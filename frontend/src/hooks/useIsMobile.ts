import { useEffect, useState } from "react"

const MOBILE_QUERY = "(max-width: 767px)"

// Tracks whether the viewport is below Tailwind's md breakpoint, for layouts
// that need different markup on phones rather than just different classes.
export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_QUERY).matches)

  useEffect(() => {
    const query = window.matchMedia(MOBILE_QUERY)
    const update = () => setIsMobile(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  return isMobile
}
