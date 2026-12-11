import { requireSupabase, supabase } from '@/lib/supabase'
import { AppError } from './errors'

export type Bucket = 'avatars' | 'portfolio' | 'verification-docs'

export function createUploadPath(userId: string, file: File): string {
  const mimeExtensions: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf',
  }
  const ext = mimeExtensions[file.type] ?? file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? 'bin'
  return `${userId}/${crypto.randomUUID()}.${ext}`
}

export async function uploadFileAtPath(bucket: Bucket, path: string, file: File): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw new AppError('Upload failed. Check the file type and size, then try again.')
}

/** Uploads into `<userId>/<random>.<ext>` — the folder convention the storage policies enforce. */
export async function uploadFile(bucket: Bucket, userId: string, file: File): Promise<string> {
  const path = createUploadPath(userId, file)
  await uploadFileAtPath(bucket, path, file)
  return path
}

/** Public URL for the two public buckets. Returns null when there is no file or no backend. */
export function publicUrl(bucket: 'avatars' | 'portfolio', path: string | null | undefined): string | null {
  if (!path || !supabase) return null
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

/** Short-lived link for private verification documents (owner and admins only, enforced by RLS). */
export async function signedDocumentUrl(path: string, seconds = 300): Promise<string | null> {
  const sb = requireSupabase()
  const { data, error } = await sb.storage.from('verification-docs').createSignedUrl(path, seconds)
  return error ? null : data.signedUrl
}

export async function verificationDocumentExists(path: string): Promise<boolean> {
  const [folder, name] = path.split('/')
  if (!folder || !name || path.split('/').length !== 2) return false
  const { data, error } = await requireSupabase().storage.from('verification-docs').list(folder, { search: name, limit: 100 })
  if (error) throw new AppError('Could not confirm whether the document still exists.')
  return (data ?? []).some((file) => file.name === name)
}

/** Removes one object and propagates errors so callers can retain recoverable references. */
export async function removeFile(bucket: Bucket, path: string): Promise<void> {
  const sb = requireSupabase()
  const { error } = await sb.storage.from(bucket).remove([path])
  if (error) throw new AppError('Could not remove the file. Please try again.')
}
