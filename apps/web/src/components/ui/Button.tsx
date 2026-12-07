
import type { ComponentPropsWithRef, ReactNode } from 'react'

type ButtonVariant = 'primary' | 'secondary' | 'danger'

interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant
  children: ReactNode
  fullWidth?: boolean
}

const baseStyles =
  'rounded-xl px-6 py-4 text-lg font-bold ' +
  'transition-all duration-200 ' +
  'hover:scale-[1.02] active:scale-[0.98] ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'disabled:hover:scale-100'

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-game-primary text-game-bg hover:brightness-110',

  secondary:
    'border-2 border-game-secondary text-game-secondary ' +
    'hover:bg-game-secondary/10',

  danger:
    'bg-game-coral text-game-bg hover:brightness-110',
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
