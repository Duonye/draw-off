
import type { ComponentPropsWithRef, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'danger'

interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant
  children: ReactNode
  fullWidth?: boolean
}

const baseStyles =
  'rounded-xl px-5 py-3 text-base font-semibold transition-colors ' +
  'disabled:cursor-not-allowed disabled:opacity-60'

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-game-primary text-white enabled:hover:brightness-90',

  secondary:
    'border bg-game-surface border-game-secondary text-game-secondary ' +
    'enabled:hover:bg-game-secondary/10',

  danger:
    'bg-game-coral text-white enabled:hover:brightness-90',
}

export default function Button({
  variant = 'primary',
  children,
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const styles = [
    baseStyles,
    variantStyles[variant],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={styles}
      {...props}
    >
      {children}
    </button>
  )
}
