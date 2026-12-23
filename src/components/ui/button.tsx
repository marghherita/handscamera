// shadcn/ui-style button, restyled to match the tracking-overlay look:
// square corners, hairline border, small uppercase label.
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap border font-mono text-[11px] tracking-widest uppercase transition-colors outline-none focus-visible:ring-1 focus-visible:ring-cyan disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'border-paper bg-paper text-ink hover:bg-cyan hover:border-cyan',
        outline: 'border-paper/60 bg-ink/60 text-paper hover:border-paper hover:bg-paper hover:text-ink',
        ghost: 'border-transparent text-paper/70 hover:text-paper',
      },
      size: {
        default: 'h-8 px-3',
        sm: 'h-7 px-2',
      },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
