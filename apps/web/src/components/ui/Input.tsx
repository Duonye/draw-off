
import { useId } from 'react'
import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: string
  fullWidth?: boolean
}

export default function Input({
  label,
  error,
  fullWidth = false,
  className = '',
  id,
  required,
  ...props
}: InputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const errorId = `${inputId}-error`

  const styles = [
    'rounded-xl border bg-game-surface px-4 py-3',
    'text-game-text placeholder:text-slate-400',
    'outline-none transition-colors',
    'focus:border-game-secondary focus:ring-2',
    'focus:ring-game-secondary/30',
    'disabled:cursor-not-allowed disabled:opacity-50',
    error ? 'border-game-coral' : 'border-slate-600',
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={fullWidth ? 'w-full' : ''}>
      <label
        htmlFor={inputId}
        className="mb-2 block text-sm font-semibold text-game-text"
      >
        {label}
        {required && (
          <span className="ml-1 text-game-coral" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <input
        {...props}
        id={inputId}
        required={required}
        className={styles}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : props['aria-describedby']}
      />

      {error && (
        <p
          id={errorId}
          role="alert"
          className="mt-2 text-sm text-game-coral"
        >
          {error}
        </p>
      )}
    </div>
  )
}
