import * as React from "react"
import { cn } from "@/lib/utils"

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, inputMode, ...props }, ref) => {
    // Phones show a number pad for numbers: with a decimal point for amounts
    // (fields with a step) and digits only for whole numbers such as days
    const defaultInputMode = type === "number" ? (props.step ? "decimal" : "numeric") : undefined
    return (
      <input
        type={type}
        inputMode={inputMode ?? defaultInputMode}
        className={cn(
          "glass-input flex h-9 w-full rounded-xl px-3 py-1 text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
