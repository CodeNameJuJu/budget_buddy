import { useEffect, useRef, useState, type ReactNode } from "react"
import { Trash2 } from "lucide-react"
import { haptic } from "@/lib/utils"

const ACTION_WIDTH = 88

interface SwipeableRowProps {
  children: ReactNode
  onDelete: () => void
  deleteLabel: string
  // While selecting rows, swiping is off
  disabled?: boolean
}

// Swipe a row to the left on a phone to show its Delete button
export default function SwipeableRow({ children, onDelete, deleteLabel, disabled }: SwipeableRowProps) {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const touch = useRef<{ x: number; y: number; startOffset: number; horizontal: boolean | null } | null>(null)

  useEffect(() => {
    if (disabled) setOffset(0)
  }, [disabled])

  function handleTouchStart(e: React.TouchEvent) {
    if (disabled) return
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, startOffset: offset, horizontal: null }
  }

  function handleTouchMove(e: React.TouchEvent) {
    const current = touch.current
    if (!current) return
    const dx = e.touches[0].clientX - current.x
    const dy = e.touches[0].clientY - current.y
    // Decide once whether this is a swipe or a scroll, so scrolling the list
    // doesn't nudge rows sideways
    if (current.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      current.horizontal = Math.abs(dx) > Math.abs(dy)
    }
    if (!current.horizontal) return
    setDragging(true)
    setOffset(Math.max(-ACTION_WIDTH * 1.5, Math.min(0, current.startOffset + dx)))
  }

  function handleTouchEnd() {
    const wasSwipe = touch.current?.horizontal
    touch.current = null
    setDragging(false)
    if (!wasSwipe) return
    const opened = offset < -ACTION_WIDTH / 2
    if (opened && offset !== -ACTION_WIDTH) haptic(8)
    setOffset(opened ? -ACTION_WIDTH : 0)
  }

  // While open, a tap on the row closes it instead of opening the transaction
  function handleClickCapture(e: React.MouseEvent) {
    if (offset === 0) return
    e.stopPropagation()
    e.preventDefault()
    setOffset(0)
  }

  return (
    <div className="relative overflow-hidden">
      {offset < 0 && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={deleteLabel}
          className={`absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-1 bg-red-500 text-white text-xs font-semibold overflow-hidden ${dragging ? "" : "transition-[width] duration-200"}`}
          style={{ width: -offset }}
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </button>
      )}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onClickCapture={handleClickCapture}
        className={dragging ? "" : "transition-transform duration-200"}
        style={{ transform: `translateX(${offset}px)` }}
      >
        {children}
      </div>
    </div>
  )
}
