import * as React from "react"
import * as ProgressPrimitive from "@radix-ui/react-progress"

import { cn } from "@/lib/utils"

interface ProgressProps
  extends React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> {
  secondaryValue?: number
  indicatorClassName?: string
  secondaryIndicatorClassName?: string
}

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  ProgressProps
>(
  (
    {
      className,
      value,
      secondaryValue = 0,
      indicatorClassName,
      secondaryIndicatorClassName,
      ...props
    },
    ref
  ) => {
    const primaryPct = Math.max(0, Math.min(100, Number(value || 0)))
    const extraPct = Math.max(0, Math.min(100 - primaryPct, Number(secondaryValue || 0)))

    return (
      <ProgressPrimitive.Root
        ref={ref}
        className={cn(
          "relative h-4 w-full overflow-hidden rounded-full bg-secondary",
          className
        )}
        {...props}
      >
        <ProgressPrimitive.Indicator
          className={cn(
            "h-full bg-primary transition-all duration-300",
            indicatorClassName
          )}
          style={{ width: `${primaryPct}%` }}
        />
        {extraPct > 0 && (
          <div
            aria-hidden="true"
            className={cn(
              "absolute top-0 bottom-0 bg-vibe-stuck transition-all duration-300",
              secondaryIndicatorClassName
            )}
            style={{
              left: `${primaryPct}%`,
              width: `${extraPct}%`,
            }}
          />
        )}
      </ProgressPrimitive.Root>
    )
  }
)
Progress.displayName = ProgressPrimitive.Root.displayName

export { Progress }
