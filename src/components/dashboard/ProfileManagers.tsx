import { useRef, useState, type FormEvent } from 'react'
import { Trash2, X } from 'lucide-react'
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { AVAILABILITY_LABELS, WEEKDAYS } from '@/data/constants'
import { DISTRICTS } from '@/data/locations'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { hm } from '@/lib/format'
import { check, checkFile, IMAGE_TYPES } from '@/lib/validation'
import { friendlyMessage } from '@/services/errors'
import {
  addLocation, addPortfolioItem, addSkill, addSlot, removeLocation, removePortfolioItem, removeSkill, removeSlot,
  updateMyProfessional, type MyProfessional,
} from '@/services/professionals'
import { publicUrl, removeFile, uploadFile } from '@/services/storage'
import type { Availability } from '@/types'

interface ManagerProps { mine: MyProfessional; onChanged: () => void }

/** Runs an action, reports failures as a toast, and refreshes the parent on success. */
function useAction(onChanged: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  async function run(fn: () => Promise<void>, success?: string): Promise<boolean> {
    setBusy(true)
    try {
      await fn()
      if (success) toast.success(success)
      onChanged()
      return true
    } catch (err) {
      toast.error(friendlyMessage(err))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { busy, run }
}

export function SkillsEditor({ mine, onChanged }: ManagerProps) {
  const { busy, run } = useAction(onChanged)
  const [value, setValue] = useState('')
  const [error, setError] = useState<string>()

  async function add(e: FormEvent) {
    e.preventDefault()
    const problem = check.length(value, 'Skill', 2, 60) ?? (mine.skills.some((s) => s.skill.toLowerCase() === value.trim().toLowerCase()) ? 'You already added that skill.' : undefined)
    setError(problem)
    if (problem) return
    if (await run(() => addSkill(mine.profile.id, value))) setValue('')
  }

  return (
    <div>
      <form onSubmit={add} className="flex items-end gap-3">
        <div className="flex-1"><TextField label="Skills" placeholder="e.g. Structural design" value={value} onChange={(e) => setValue(e.target.value)} error={error} maxLength={60} /></div>
        <Button type="submit" variant="outline" size="lg" disabled={busy}>Add</Button>
      </form>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your skills">
        {mine.skills.length === 0 && <li className="text-sm text-silver">No skills added yet.</li>}
        {mine.skills.map((s) => (
          <li key={s.id} className="flex items-center gap-2 rounded-full border border-graphite py-1 pl-4 pr-1 text-sm text-white">
            {s.skill}
            <button type="button" aria-label={`Remove ${s.skill}`} disabled={busy} onClick={() => run(() => removeSkill(s.id))} className="rounded-full p-1.5 text-silver hover:text-white"><X size={14} /></button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LocationsEditor({ mine, onChanged }: ManagerProps) {
  const { busy, run } = useAction(onChanged)
  const [district, setDistrict] = useState('')
  const [area, setArea] = useState('')
  const [error, setError] = useState<string>()

  async function add(e: FormEvent) {
    e.preventDefault()
    const problem = check.required(district, 'District') ?? (area.trim() ? check.length(area, 'Area', 2, 80) : undefined)
    setError(problem)
    if (problem) return
    if (await run(() => addLocation(mine.profile.id, district, area))) { setArea('') }
  }

  return (
    <div>
      <form onSubmit={add} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <SelectField label="Service district" value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Choose a district" error={error}
          options={DISTRICTS.map((d) => ({ value: d, label: d }))} />
        <TextField label="Area (optional)" value={area} onChange={(e) => setArea(e.target.value)} maxLength={80} placeholder="e.g. Baneshwor" />
        <Button type="submit" variant="outline" size="lg" disabled={busy}>Add</Button>
      </form>
      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your service locations">
        {mine.locations.length === 0 && <li className="text-sm text-silver">No locations added yet.</li>}
        {mine.locations.map((l) => (
          <li key={l.id} className="flex items-center gap-2 rounded-full border border-graphite py-1 pl-4 pr-1 text-sm text-white">
            {l.area ? `${l.area}, ${l.district}` : l.district}
            <button type="button" aria-label={`Remove ${l.district}`} disabled={busy} onClick={() => run(() => removeLocation(l.id))} className="rounded-full p-1.5 text-silver hover:text-white"><X size={14} /></button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LanguagesPicker({ selected, onChange, options }: { selected: string[]; onChange: (next: string[]) => void; options: string[] }) {
  return (
    <fieldset>
      <legend className="mb-3 text-sm font-medium text-white">Languages you work in</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {options.map((l) => (
          <CheckboxField key={l} label={l} checked={selected.includes(l)} onChange={(e) => onChange(e.target.checked ? [...selected, l] : selected.filter((x) => x !== l))} />
        ))}
      </div>
    </fieldset>
  )
}

export function AvailabilityManager({ mine, onChanged }: ManagerProps) {
  const { user } = useAuth()
  const { busy, run } = useAction(onChanged)
  const [day, setDay] = useState('1')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('17:00')
  const [error, setError] = useState<string>()

  async function add(e: FormEvent) {
    e.preventDefault()
    const problem = !start || !end ? 'Choose a start and end time.' : end <= start ? 'End time must be after the start time.' : undefined
    setError(problem)
    if (problem) return
    await run(() => addSlot(mine.profile.id, Number(day), start, end))
  }

  return (
    <div className="space-y-10">
      <SelectField label="Current availability" value={mine.profile.availability}
        onChange={(e) => void run(() => updateMyProfessional(user!.id, { availability: e.target.value as Availability }), 'Availability updated.')}
        options={(Object.keys(AVAILABILITY_LABELS) as Availability[]).map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))}
        hint="Shown on your public profile." />
      <div>
        <h3 className="text-xs font-medium uppercase tracking-[0.12em] text-silver">Weekly working hours</h3>
        <form onSubmit={add} noValidate className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <SelectField label="Day" value={day} onChange={(e) => setDay(e.target.value)} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))} />
          <TextField label="From" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          <TextField label="To" type="time" value={end} onChange={(e) => setEnd(e.target.value)} error={error} />
          <Button type="submit" variant="outline" size="lg" disabled={busy}>Add hours</Button>
        </form>
        <ul className="mt-5 divide-y divide-graphite rounded-2xl border border-graphite">
          {mine.slots.length === 0 && <li className="p-4 text-sm text-silver">No working hours added yet.</li>}
          {mine.slots.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 p-4 text-sm text-white">
              <span>{WEEKDAYS[s.day_of_week]} · {hm(s.start_time)}–{hm(s.end_time)}</span>
              <button type="button" aria-label={`Remove ${WEEKDAYS[s.day_of_week]} hours`} disabled={busy} onClick={() => run(() => removeSlot(s.id))} className="rounded-full p-2 text-silver hover:text-white"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function PortfolioManager({ mine, onChanged }: ManagerProps) {
  const { user } = useAuth()
  const toast = useToast()
  const { busy, run } = useAction(onChanged)
  const fileRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [errors, setErrors] = useState<{ title?: string; file?: string }>({})

  async function add(e: FormEvent) {
    e.preventDefault()
    const found = { title: check.length(title, 'Project title', 2, 120), file: file ? checkFile(file, { types: IMAGE_TYPES, maxMb: 5 }) : 'Choose an image.' }
    setErrors(found)
    if (found.title || found.file || !file) return
    let path = ''
    const ok = await run(async () => {
      path = await uploadFile('portfolio', user!.id, file)
      try {
        await addPortfolioItem(mine.profile.id, { title, description, imagePath: path, sortOrder: mine.portfolio.length })
      } catch (err) {
        await removeFile('portfolio', path).catch(() => undefined) // do not leave an orphaned upload behind
        throw err
      }
    }, 'Portfolio project added.')
    if (ok) { setTitle(''); setDescription(''); setFile(null); if (fileRef.current) fileRef.current.value = '' }
    else toast.error('The project was not added.')
  }

  return (
    <div className="space-y-10">
      <form onSubmit={add} noValidate className="grid gap-5 rounded-3xl border border-graphite p-6">
        <TextField label="Project title" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={120} />
        <TextAreaField label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} className="min-h-20" />
        <TextField label="Project image" type="file" accept={IMAGE_TYPES.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} error={errors.file} hint="JPG, PNG or WebP, up to 5 MB. Only upload images you have the right to share." />
        <div><Button type="submit" size="lg" disabled={busy}>{busy ? 'Uploading…' : 'Add project'}</Button></div>
      </form>
      <ul className="grid gap-5 sm:grid-cols-2">
        {mine.portfolio.length === 0 && <li className="text-sm text-silver">No projects yet.</li>}
        {mine.portfolio.map((item) => (
          <li key={item.id} className="rounded-2xl border border-graphite bg-charcoal p-3">
            <img src={publicUrl('portfolio', item.image_path) ?? ''} alt={item.title} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover" />
            <div className="flex items-start justify-between gap-3 p-2 pt-4">
              <div className="min-w-0"><p className="truncate text-sm font-medium text-white">{item.title}</p>{item.description && <p className="mt-1 text-xs text-silver">{item.description}</p>}</div>
              <button type="button" aria-label={`Delete ${item.title}`} disabled={busy} onClick={() => run(() => removePortfolioItem(item), 'Project removed.')} className="rounded-full p-2 text-silver hover:text-white"><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
