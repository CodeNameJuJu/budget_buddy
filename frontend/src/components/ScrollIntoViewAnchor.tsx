import { useEffect, useRef } from "react"

interface ScrollIntoViewAnchorProps {
  // Scrolls again whenever this changes, e.g. the ID of the item being edited
  trigger?: unknown
}

// Placed just above a form that opens on the page (such as an edit form), it
// brings the form into view when it appears, so clicking Edit on an item far
// down the page doesn't leave the form off-screen
export default function ScrollIntoViewAnchor({ trigger }: ScrollIntoViewAnchorProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }, [trigger])

  // scroll-mt keeps the form clear of the sticky mobile header
  return <div ref={ref} aria-hidden="true" className="scroll-mt-24" />
}
