import type { AccountProfile } from '@/types'
import type { MyProfessional } from '@/services/professionals'

export interface CompletionItem {
  key: string
  label: string
  done: boolean
  /** Items the database requires before a profile can be submitted for review. */
  required: boolean
  step: number
}

export function computeCompletion(account: AccountProfile | null, mine: MyProfessional): CompletionItem[] {
  const p = mine.profile
  return [
    { key: 'name', label: 'Full name', done: Boolean(account?.full_name.trim()), required: true, step: 1 },
    { key: 'phone', label: 'Phone number', done: Boolean(account?.phone), required: true, step: 1 },
    { key: 'category', label: 'Professional category', done: Boolean(p.category_id), required: true, step: 2 },
    { key: 'title', label: 'Professional title', done: Boolean(p.title), required: true, step: 2 },
    { key: 'experience', label: 'Years of experience', done: p.years_experience != null, required: true, step: 2 },
    { key: 'bio', label: 'Biography (30+ characters)', done: (p.bio?.trim().length ?? 0) >= 30, required: true, step: 2 },
    { key: 'skills', label: 'At least one skill', done: mine.skills.length > 0, required: true, step: 2 },
    { key: 'locations', label: 'At least one service location', done: mine.locations.length > 0, required: true, step: 3 },
    { key: 'languages', label: 'Languages', done: p.languages.length > 0, required: false, step: 3 },
    { key: 'photo', label: 'Profile photograph', done: Boolean(account?.avatar_path), required: false, step: 1 },
    { key: 'portfolio', label: 'At least one portfolio project', done: mine.portfolio.length > 0, required: false, step: 4 },
  ]
}

export const percentComplete = (items: CompletionItem[]): number =>
  Math.round((items.filter((i) => i.done).length / items.length) * 100)
