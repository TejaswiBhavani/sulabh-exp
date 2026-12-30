import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

export type Role = 'citizen' | 'officer' | 'admin' | 'ngo'
export const ROLES: Role[] = ['citizen', 'officer', 'admin', 'ngo']
export const CATEGORIES = ['sanitation', 'infrastructure', 'publicServices', 'utilities', 'transportation', 'other'] as const
export type Category = (typeof CATEGORIES)[number]
/** Days to resolve a complaint */
export const PRIORITIES = { low: 20, medium: 10, high: 5, urgent: 2 }
export type Priority = keyof typeof PRIORITIES
export type Status = 'pending' | 'inProgress' | 'resolved' | 'escalated' | 'closed'

export const STATUSES: Status[] = ['pending', 'inProgress', 'resolved', 'escalated', 'closed']

export type User = { id: number; demo: boolean; email: string; username: string; firstName: string; name: string; phone?: string; emailUpdates: boolean; role: Role; department?: Category }
export type Complaint = {
  id: number; code: string; category: Category; department: Category; subject: string; description: string; location: string; lat?: number; lng?: number
  priority: Priority; status: Status; createdAt: string; updatedAt: string; dueAt: string; resolvedAt?: string; rating?: number; feedback?: string; citizen: string; phone?: string; officer?: string
}
export type Event = { id: number; actor: Role | 'system'; person?: string; kind: string; detail?: string; message?: string; createdAt: string }
export type Attachment = { id: number; eventId?: number; byStaff: boolean; name: string; type: string }
export type Full = { complaint: Complaint; events: Event[]; files: Attachment[]; mine: boolean; handles: boolean }
export type Tracked = Pick<Complaint, 'code' | 'category' | 'department' | 'status' | 'priority' | 'createdAt' | 'updatedAt' | 'dueAt'> & { events: Event[] }
export type Page<T> = { items: T[]; total: number; pageSize: number }
export type ComplaintPage = Page<Complaint> & { counts: Partial<Record<Status, number>>; latest: Record<string, Event> }
export type Line = Pick<Complaint, 'code' | 'subject' | 'category' | 'department' | 'priority' | 'status' | 'createdAt' | 'updatedAt' | 'dueAt' | 'resolvedAt' | 'rating' | 'feedback'>
export type SuggestionStatus = 'active' | 'review' | 'implemented' | 'rejected'
export type Suggestion = {
  id: number; userId: number; author: string; title: string; description: string; category: Category; status: SuggestionStatus; createdAt: string; updatedAt: string; supports: number; comments: number; supported: boolean
}
export type Comment = { id: number; userId: number; author: string; role: Role; body: string; createdAt: string }
export type Campaign = {
  code: string; userId: number; author: string; title: string; description: string; category: Category; audience: string; goals: string; startsOn: string; endsOn: string
  isPublic: boolean; closed: boolean; createdAt: string; members: number; hearts: number; image?: number; joined: boolean; hearted: boolean
}
export type Post = { id: number; userId: number; author: string; body: string; createdAt: string }
export type Notice = { id: number; kind: string; subject: string; link: string; seen: boolean; createdAt: string }
export type Stats = {
  received: number; resolved: number; open: number; late: number; users: number; newUsers: number; days?: number; rating?: number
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
  const q = useGet<{ mail: boolean; user?: User }>('/me')
  return { user: q.data?.user, mail: !!q.data?.mail, ready: !q.isPending, error: q.isLoadingError ? q.error : null, retry: q.refetch }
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
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new ApiError('fileType') })
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new ApiError('fileType'))), 'image/jpeg', 0.82))
}

/** Sends the files one after the other and returns how many could not be added. */
export async function sendFiles(path: string, files: File[]) {
  let failed = 0
  for (const file of files) {
    try {
      const form = new FormData()
      if (file.type.startsWith('image/')) form.append('file', await shrink(file), file.name.replace(/\.\w+$/, '') + '.jpg')
      else form.append('file', file)
      await api(path, 'POST', form)
    } catch { failed++ }
  }
  return failed
}
