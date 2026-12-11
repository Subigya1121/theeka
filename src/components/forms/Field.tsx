import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

const control =
  'w-full rounded-xl border bg-charcoal px-4 text-sm text-white placeholder:text-ash transition-colors focus:border-white disabled:opacity-60'

interface ShellProps {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
}

function Shell({ id, label, error, hint, required, children }: ShellProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-white">
        {label}
        {required && <span aria-hidden="true" className="text-silver"> *</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-silver">{hint}</p>}
      {error && <p id={`${id}-error`} className="text-xs font-medium text-white">⚠ {error}</p>}
    </div>
  )
}

const describe = (id: string, error?: string, hint?: string) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined

interface BaseProps { label: string; error?: string; hint?: string }

export function TextField({ label, error, hint, className, required, ...rest }: BaseProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required}>
      <input
        id={id} required={required} aria-invalid={Boolean(error)} aria-describedby={describe(id, error, hint)}
        className={cn(control, 'h-12', error ? 'border-white' : 'border-graphite', className)} {...rest}
      />
    </Shell>
  )
}

export function TextAreaField({ label, error, hint, className, required, ...rest }: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required}>
      <textarea
        id={id} required={required} aria-invalid={Boolean(error)} aria-describedby={describe(id, error, hint)}
        className={cn(control, 'min-h-28 py-3', error ? 'border-white' : 'border-graphite', className)} {...rest}
      />
    </Shell>
  )
}

export interface Option { value: string; label: string }

export function SelectField({
  label, error, hint, options, placeholder, className, required, ...rest
}: BaseProps & { options: Option[]; placeholder?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required}>
      <select
        id={id} required={required} aria-invalid={Boolean(error)} aria-describedby={describe(id, error, hint)}
        className={cn(control, 'h-12', error ? 'border-white' : 'border-graphite', className)} {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Shell>
  )
}

export function CheckboxField({ label, error, className, ...rest }: { label: ReactNode; error?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId()
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className={cn('flex cursor-pointer items-start gap-3 text-sm text-silver', className)}>
        <input id={id} type="checkbox" aria-invalid={Boolean(error)} className="mt-0.5 h-5 w-5 shrink-0 accent-white" {...rest} />
        <span>{label}</span>
      </label>
      {error && <p className="text-xs font-medium text-white">⚠ {error}</p>}
    </div>
  )
}
