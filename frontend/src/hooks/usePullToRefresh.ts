import { useEffect, useRef, useState, type RefObject } from "react"

// How far to pull, after resistance, before letting go refreshes
export const PULL_THRESHOLD = 64
const MAX_PULL = 96

// Pull down from the top of a scrolling element to refresh, as in native apps.
// Returns how far it is pulled, for drawing the indicator.
export function usePullToRefresh(ref: RefObject<HTMLElement>, onRefresh: () => void): number {
  const [pull, setPull] = useState(0)
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    const element = ref.current
    if (!element) return
    let start: { x: number; y: number } | null = null
    let distance = 0

    const handleStart = (e: TouchEvent) => {
      start = element.scrollTop <= 0 && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      distance = 0
    }
    const handleMove = (e: TouchEvent) => {
      if (!start) return
      const dy = e.touches[0].clientY - start.y
      const dx = e.touches[0].clientX - start.x
      // A sideways swipe (such as on a transaction) is not a pull
      if (distance === 0 && Math.abs(dx) > Math.abs(dy)) {
        start = null
        return
      }
      if (dy <= 0 || element.scrollTop > 0) {
        distance = 0
        setPull(0)
        return
      }
      distance = Math.min(dy * 0.5, MAX_PULL)
      setPull(distance)
      if (e.cancelable) e.preventDefault()
    }
    const handleEnd = () => {
      if (start && distance >= PULL_THRESHOLD) onRefreshRef.current()
      start = null
      distance = 0
      setPull(0)
    }

    element.addEventListener("touchstart", handleStart, { passive: true })
    element.addEventListener("touchmove", handleMove, { passive: false })
    element.addEventListener("touchend", handleEnd)
    element.addEventListener("touchcancel", handleEnd)
    return () => {
      element.removeEventListener("touchstart", handleStart)
      element.removeEventListener("touchmove", handleMove)
      element.removeEventListener("touchend", handleEnd)
      element.removeEventListener("touchcancel", handleEnd)
    }
  }, [ref])

  return pull
}
