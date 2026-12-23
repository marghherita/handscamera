// shadcn/ui-style textarea, restyled to match the tracking-overlay look.
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-28 w-full resize-y border border-paper/40 bg-ink/70 px-3 py-2 font-mono text-sm text-paper outline-none placeholder:text-paper/35 focus-visible:border-cyan',
        className,
      )}
      {...props}
    />
  )
}
