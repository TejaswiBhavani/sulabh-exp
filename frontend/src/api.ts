import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type Role = 'citizen' | 'officer' | 'admin' | 'ngo'
export const ROLES: Role[] = ['citizen', 'officer', 'admin', 'ngo']
export const CATEGORIES = ['sanitation', 'infrastructure', 'publicServices', 'utilities', 'transportation', 'other'] as const
export type Category = (typeof CATEGORIES)[number]
export const PRIORITIES = { low: 20, medium: 10, high: 5, urgent: 2 }
export type Priority = keyof typeof PRIORITIES
export type Status = 'pending' | 'inProgress' | 'resolved' | 'escalated' | 'closed'

export type User = { id: number; demo: boolean; email: string; name: string; phone?: string; role: Role; department?: Category }
export type Complaint = {
  id: number; code: string; category: Category; department: Category; subject: string; description: string; location: string; lat?: number; lng?: number
  priority: Priority; status: Status; createdAt: string; updatedAt: string; dueAt: string; resolvedAt?: string; rating?: number; citizen: string; phone?: string; officer?: string
}
export type Event = { actor: Role | 'system'; kind: string; detail?: string; message?: string; createdAt: string }
export type Photo = { id: number; byStaff: boolean }
export type Full = { complaint: Complaint; events: Event[]; photos: Photo[]; mine: boolean; handles: boolean }
export type Tracked = Pick<Complaint, 'code' | 'category' | 'department' | 'status' | 'priority' | 'createdAt' | 'updatedAt' | 'dueAt'> & { events: Event[] }
export type Page<T> = { items: T[]; total: number; pageSize: number }
export type SuggestionStatus = 'active' | 'review' | 'implemented' | 'rejected'
export type Suggestion = {
  id: number; userId: number; author: string; title: string; description: string; category: Category; status: SuggestionStatus; createdAt: string; supports: number; comments: number; supported: boolean
}
export type Comment = { id: number; userId: number; author: string; role: Role; body: string; createdAt: string }
export type Campaign = { id: number; userId: number; author: string; title: string; description: string; goal: number; closed: boolean; createdAt: string; members: number; joined: boolean }
export type Notice = { id: number; kind: string; subject: string; link: string; seen: boolean; createdAt: string }
export type Stats = {
  received: number; resolved: number; open: number; late: number; days?: number; rating?: number
  months: { month: string; received: number; resolved: number }[]
  departments: { department: Category; received: number; resolved: number; late: number; days?: number }[]
}

/** `code` is explained in the chosen language by <Problem>. */
export class ApiError extends Error {
  constructor(public code: string) { super(code) }
}

export async function api<T = void>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const form = body instanceof FormData
  const r = await fetch('/api' + path, {
    method, body: form ? body : body === undefined ? undefined : JSON.stringify(body), headers: form || body === undefined ? {} : { 'Content-Type': 'application/json' },
  }).catch(() => { throw new ApiError('offline') })
  const text = await r.text()
  let data: unknown
  try { data = text ? JSON.parse(text) : undefined } catch { throw new ApiError('server') }
  if (!r.ok) throw new ApiError((data as { error?: string } | undefined)?.error ?? 'server')
  return data as T
}

export const useGet = <T,>(path: string, options: { enabled?: boolean; refetchInterval?: number; keep?: boolean } = {}) => {
  const { keep, ...rest } = options
  return useQuery<T, ApiError>({ queryKey: [path], queryFn: () => api<T>(path), placeholderData: keep ? (old: T | undefined) => old : undefined, ...rest } as never) as ReturnType<typeof useQuery<T, ApiError>>
}

export const useMe = () => {
  const q = useGet<{ user?: User }>('/me')
  return { user: q.data?.user, ready: !q.isPending, error: q.isLoadingError ? q.error : null, retry: q.refetch }
}

/** Runs a change, then reloads what is on the screen. */
export function useAct<In = void, Out = unknown>(change: (input: In) => Promise<Out>, done?: (out: Out, input: In) => void) {
  const client = useQueryClient()
  return useMutation<Out, ApiError, In>({
    mutationFn: change,
    onSuccess: async (out, input) => { await client.invalidateQueries(); done?.(out, input) },
    onError: (e) => { if (e.code === 'changed' || e.code === 'signIn') void client.invalidateQueries() },
  })
}

/** Makes a photo small enough for a slow connection. Drawing it again also drops the hidden place and time inside the file. */
export async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new ApiError('photoType') })
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new ApiError('photoType'))), 'image/jpeg', 0.82))
}

export async function sendPhoto(code: string, photo: Blob) {
  const form = new FormData()
  form.append('photo', photo, 'photo.jpg')
  await api(`/complaints/${code}/photos`, 'POST', form)
}
