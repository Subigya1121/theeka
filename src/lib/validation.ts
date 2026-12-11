/** Centralised form validation. Each check returns an error message, or undefined when valid. */
export type Check = string | undefined
export type FieldErrors<T extends string> = Partial<Record<T, string>>

export const check = {
  required: (value: string | null | undefined, label: string): Check =>
    value && value.trim() ? undefined : `${label} is required.`,
  length: (value: string, label: string, min: number, max: number): Check => {
    const n = value.trim().length
    if (n < min) return `${label} must be at least ${min} characters.`
    if (n > max) return `${label} must be at most ${max} characters.`
    return undefined
  },
  email: (value: string): Check =>
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim()) ? undefined : 'Enter a valid email address.',
  phone: (value: string): Check => {
    const digits = value.replace(/[\s-]/g, '')
    return /^\+?\d{7,15}$/.test(digits) ? undefined : 'Enter a valid phone number (7–15 digits).'
  },
  password: (value: string): Check => {
    if (value.length < 8) return 'Password must be at least 8 characters.'
    if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Password must include a letter and a number.'
    return undefined
  },
  number: (value: string, label: string, min: number, max: number): Check => {
    if (value.trim() === '') return `${label} is required.`
    const n = Number(value)
    if (!Number.isInteger(n) || n < min || n > max) return `${label} must be a whole number from ${min} to ${max}.`
    return undefined
  },
  futureDate: (value: string, label: string): Check => {
    if (!value) return undefined
    const today = new Date().toISOString().slice(0, 10)
    return value >= today ? undefined : `${label} cannot be in the past.`
  },
}

/** Keep only the entries that actually carry an error message. */
export function collectErrors<T extends string>(entries: Record<T, Check>): FieldErrors<T> {
  const out: FieldErrors<T> = {}
  for (const key of Object.keys(entries) as T[]) {
    if (entries[key]) out[key] = entries[key]
  }
  return out
}

export const hasErrors = (errors: object): boolean => Object.keys(errors).length > 0

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const DOC_TYPES = [...IMAGE_TYPES, 'application/pdf']

export function checkFile(file: File, opts: { types: string[]; maxMb: number }): Check {
  if (!opts.types.includes(file.type)) {
    return opts.types.includes('application/pdf') ? 'Use a JPG, PNG, WebP or PDF file.' : 'Use a JPG, PNG or WebP image.'
  }
  if (file.size > opts.maxMb * 1024 * 1024) return `File must be smaller than ${opts.maxMb} MB.`
  return undefined
}
