import * as React from 'react'
import { cn } from '@/lib/utils'

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline'
  children?: React.ReactNode
}

const badgeVariants = {
  default: 'bg-primary text-primary-foreground px-2.5 py-0.5 rounded-md text-xs font-medium',
  secondary: 'bg-secondary text-secondary-foreground px-2.5 py-0.5 rounded-md text-xs font-medium',
  destructive:
    'bg-destructive text-destructive-foreground px-2.5 py-0.5 rounded-md text-xs font-medium',
  outline: 'border border-input bg-background px-2.5 py-0.5 rounded-md text-xs font-medium',
}

const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = 'default', ...props }, ref) => (
    <div
      ref={ref}
      className={cn('inline-flex items-center rounded-full', badgeVariants[variant], className)}
      {...props}
    />
  )
)
Badge.displayName = 'Badge'

export { Badge }
