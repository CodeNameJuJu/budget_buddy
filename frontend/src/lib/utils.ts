import type React from "react"
import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount
  return new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)
}

// Short form for chart axes, e.g. R12,3k or R1,2m
export function formatCompactCurrency(amount: number): string {
  const compact = new Intl.NumberFormat('en-ZA', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(amount))
  return `${amount < 0 ? '-' : ''}R${compact.toLowerCase()}`
}

export function formatDate(date: string | Date): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat('en-ZA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(dateObj)
}

export function formatPercentage(value: number | string): string {
  const num = typeof value === 'string' ? parseFloat(value) : value
  return `${num.toFixed(1)}%`
}

// Quotes a value for CSV so commas, quotes and line breaks stay inside their
// column. Text starting with a formula character is prefixed with an
// apostrophe so spreadsheets do not run it as a formula.
function escapeCsvValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ""
  let text = String(value)
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text) && isNaN(Number(text))) {
    text = `'${text}`
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  return [headers, ...rows].map((row) => row.map(escapeCsvValue).join(",")).join("\r\n")
}

// Today's date as YYYY-MM-DD in the user's own timezone. toISOString() gives
// the UTC date, which is still yesterday shortly after midnight in South Africa.
export function todayLocal(): string {
  return toLocalDateString(new Date())
}

// Inline style that sets a card's tone (see .tone-* in index.css) from a
// colour such as a category's, or nothing when the colour isn't a #RRGGBB hex
export function toneStyle(colour?: string): React.CSSProperties | undefined {
  const match = colour?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  if (!match) return undefined
  const [, red, green, blue] = match
  return { "--tone": `${parseInt(red, 16)} ${parseInt(green, 16)} ${parseInt(blue, 16)}` } as React.CSSProperties
}

// A short buzz to confirm a save on phones that support it
export function haptic(pattern: number | number[] = 15) {
  // Browsers refuse (and warn) before the user has touched the page, such as
  // when a bill is captured straight from a notification
  if ("vibrate" in navigator && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(pattern)
}

// A date as YYYY-MM-DD in the user's own timezone
export function toLocalDateString(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}
