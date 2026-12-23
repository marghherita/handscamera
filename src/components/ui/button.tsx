// Bottone in stile shadcn/ui, colorato con la palette del progetto.
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-mono text-sm uppercase tracking-widest transition-colors outline-none focus-visible:ring-2 focus-visible:ring-rosso disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default: 'bg-nero text-carta hover:bg-rosso',
        outline: 'border border-nero text-nero hover:bg-nero hover:text-carta',
      },
      size: {
        default: 'h-12 px-6',
        sm: 'h-9 px-4 text-xs',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
