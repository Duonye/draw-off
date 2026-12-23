
import type { HTMLAttributes, ReactNode } from 'react'

type CardVariant = 'default' | 'highlighted' | 'subtle'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  children: ReactNode
}

const baseStyles = 'rounded-2xl p-6'

const variantStyles: Record<CardVariant, string> = {
  default:
    'border border-slate-200 bg-game-surface shadow-sm',

  highlighted:
    'border-2 border-game-primary bg-game-surface shadow-sm',

  subtle:
    'border border-slate-200 bg-game-bg',
}

export default function Card({
  variant = 'default',
  children,
  className = '',
  ...props
}: CardProps) {
  const styles = [
    baseStyles,
    variantStyles[variant],
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={styles} {...props}>
      {children}
    </div>
  )
}
