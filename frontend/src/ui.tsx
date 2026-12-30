import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle, Clock, Eye, EyeOff, FileText, TrendingUp, XCircle, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { ApiError, type Priority, type Status, type SuggestionStatus } from './api'
import { useLang } from './i18n'
import { ERROR, PRIORITY, STATUS, SUGGESTION } from './labels'

export function usePage(title: string) {
  useEffect(() => { document.title = title === 'SULABH' ? 'SULABH - Online Grievance Redressal System' : `${title} - SULABH` }, [title])
}

export function useProblem() {
  const { t } = useLang()
  return (e: unknown) => t((e instanceof ApiError && ERROR[e.code]) || ERROR.server!)
}

/** Shows a failed action as a toast. */
export function useToastError() {
  const say = useProblem()
  return (e: unknown) => { toast.error(say(e)) }
}

export const Page = ({ width = 'max-w-7xl', children }: { width?: string; children: ReactNode }) => (
  <div className="min-h-screen bg-gray-50 py-8"><div className={`${width} mx-auto px-4 sm:px-6 lg:px-8`}>{children}</div></div>
)

export const Heading = ({ title, text, children }: { title: string; text?: string; children?: ReactNode }) => (
  <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
    <div className="min-w-0">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">{title}</h1>
      {text && <p className="text-gray-600">{text}</p>}
    </div>
    {children && <div className="flex flex-wrap items-center gap-4">{children}</div>}
  </div>
)

export const Spinner = ({ className = 'h-5 w-5 border-white' }: { className?: string }) => <div className={`animate-spin rounded-full border-b-2 ${className}`} />

export function Loading({ page }: { page?: boolean }) {
  const { t } = useLang()
  return (
    <div className={page ? 'min-h-screen bg-gray-50 flex items-center justify-center' : 'text-center py-12'} role="status">
      <div><Spinner className="h-12 w-12 border-primary-600 mx-auto mb-4" /><p className="text-gray-600">{t('Loading...')}</p></div>
    </div>
  )
}

const ALERTS = {
  error: [AlertCircle, 'bg-error-50 border-error-200 text-error-700'], success: [CheckCircle, 'bg-success-50 border-success-200 text-success-700'], warning: [Clock, 'bg-warning-50 border-warning-200 text-warning-700'],
} as const
export function Alert({ kind = 'error', children }: { kind?: keyof typeof ALERTS; children: ReactNode }) {
  const [Icon, look] = ALERTS[kind]
  return <div role="alert" className={`mb-6 border px-4 py-3 rounded-lg flex items-center space-x-2 ${look}`}><Icon className="w-5 h-5 flex-shrink-0" /><div className="min-w-0">{children}</div></div>
}

export function Problem({ error, retry }: { error: Error | null | undefined; retry?: () => unknown }) {
  const { t } = useLang()
  const say = useProblem()
  if (!error) return null
  const wait = error instanceof ApiError && error.code === 'tooMany'
  return <Alert kind={wait ? 'warning' : 'error'}>{say(error)}{retry && <button type="button" className="ml-3 underline font-medium" onClick={() => retry()}>{t('Try again')}</button>}</Alert>
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="text-center py-12">
      <Icon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
      <h3 className="text-lg font-medium text-gray-900 mb-2">{title}</h3>
      {children}
    </div>
  )
}

export function Missing({ title, text, to, back }: { title: string; text: string; to: string; back: string }) {
  const go = useNavigate()
  usePage(title)
  return (
    <Page width="max-w-4xl">
      <div className="text-center">
        <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-gray-900 mb-2">{title}</h2>
        <p className="text-gray-600 mb-6">{text}</p>
        <button onClick={() => go(to)} className="btn-primary">{back}</button>
      </div>
    </Page>
  )
}

export function Back() {
  const { t } = useLang()
  const go = useNavigate()
  return (
    <button onClick={() => (window.history.state?.idx > 0 ? go(-1) : go('/'))} className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-4">
      <ArrowLeft className="w-5 h-5" /><span>{t('Back')}</span>
    </button>
  )
}

export function Button({ busy, className = 'btn-primary', icon: Icon, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; icon?: LucideIcon }) {
  return (
    <button type="button" {...rest} disabled={busy || rest.disabled} className={`${className} flex items-center justify-center space-x-2 disabled:opacity-60`}>
      {busy ? <Spinner className={`h-5 w-5 ${className.includes('btn-primary') ? 'border-white' : 'border-primary-600'}`} /> : <>{Icon && <Icon className="w-5 h-5 flex-shrink-0" />}<span>{children}</span></>}
    </button>
  )
}

const TONES = { gray: ['text-gray-900', 'text-primary-600'], warning: ['text-warning-600', 'text-warning-600'], secondary: ['text-secondary-600', 'text-secondary-600'], success: ['text-success-600', 'text-success-600'], error: ['text-error-600', 'text-error-600'] }
export const Stat = ({ label, value, icon: Icon, tone = 'gray' }: { label: string; value: ReactNode; icon: LucideIcon; tone?: keyof typeof TONES }) => (
  <div className="card">
    <div className="flex items-center justify-between">
      <div className="min-w-0"><p className="text-sm font-medium text-gray-600">{label}</p><p className={`text-3xl font-bold ${TONES[tone][0]}`}>{value}</p></div>
      <Icon className={`w-8 h-8 flex-shrink-0 ${TONES[tone][1]}`} />
    </div>
  </div>
)

export const STATUS_LOOK: Record<Status, [LucideIcon, string]> = {
  pending: [Clock, 'text-warning-600 bg-warning-100'], inProgress: [TrendingUp, 'text-secondary-600 bg-secondary-100'], resolved: [CheckCircle, 'text-success-600 bg-success-100'],
  escalated: [AlertTriangle, 'text-error-600 bg-error-100'], closed: [CheckCircle, 'text-gray-600 bg-gray-100'],
}
const SUGGESTION_LOOK: Record<SuggestionStatus, [LucideIcon, string]> = {
  active: [TrendingUp, 'text-secondary-600 bg-secondary-100'], review: [Clock, 'text-warning-600 bg-warning-100'], implemented: [CheckCircle, 'text-success-600 bg-success-100'], rejected: [XCircle, 'text-error-600 bg-error-100'],
}
const PRIORITY_LOOK: Record<Priority, string> = { low: 'text-success-600 bg-success-100', medium: 'text-warning-600 bg-warning-100', high: 'text-error-600 bg-error-100', urgent: 'text-error-800 bg-error-200' }

export const Badge = ({ look, icon: Icon, big, children }: { look: string; icon?: LucideIcon; big?: boolean; children: ReactNode }) => (
  <span className={`inline-flex items-center rounded-full font-medium whitespace-nowrap ${big ? 'px-3 py-1 text-sm' : 'px-2.5 py-0.5 text-xs'} ${look}`}>{Icon && <Icon className={`${big ? 'w-4 h-4' : 'w-3 h-3'} mr-1`} />}{children}</span>
)
export function StatusBadge({ status, big }: { status: Status; big?: boolean }) {
  const { t } = useLang()
  const [icon, look] = STATUS_LOOK[status]
  return <Badge look={look} icon={icon} big={big}>{t(STATUS[status])}</Badge>
}
export function PriorityBadge({ priority, big }: { priority: Priority; big?: boolean }) {
  const { t } = useLang()
  return <Badge look={PRIORITY_LOOK[priority]} big={big}>{t(PRIORITY[priority])}</Badge>
}
export function SuggestionBadge({ status, big }: { status: SuggestionStatus; big?: boolean }) {
  const { t } = useLang()
  const [icon, look] = SUGGESTION_LOOK[status]
  return <Badge look={look} icon={icon} big={big}>{t(SUGGESTION[status])}</Badge>
}

type Wrap = { label?: string; error?: string; hint?: string; icon?: LucideIcon; extra?: ReactNode; onValue?: (v: string) => void }
function Frame({ id, label, error, hint, icon: Icon, extra, children }: Wrap & { id: string; children: ReactNode }) {
  return (
    <div>
      {(label || extra) && <div className="flex items-center justify-between mb-1">{label && <label htmlFor={id} className="block text-sm font-medium text-gray-700">{label}</label>}{extra}</div>}
      <div className="relative">
        {Icon && <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none"><Icon className="h-5 w-5 text-gray-400" /></div>}
        {children}
      </div>
      {error && <p id={id + 'e'} className="mt-1 text-sm text-error-600">{error}</p>}
      {hint && !error && <p id={id + 'e'} className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  )
}
export function Input({ label, error, hint, icon, extra, onValue, type, className = '', ...rest }: Wrap & InputHTMLAttributes<HTMLInputElement>) {
  const own = useId(), id = rest.id ?? own
  const { t } = useLang()
  const [show, setShow] = useState(false)
  const secret = type === 'password'
  return (
    <Frame {...{ id, label, error, hint, icon, extra }}>
      <input {...rest} id={id} type={secret && show ? 'text' : type ?? 'text'} aria-invalid={!!error} aria-describedby={error || hint ? id + 'e' : undefined} onChange={(e) => onValue?.(e.target.value)}
        className={`input-field ${icon ? 'pl-10' : ''} ${secret ? 'pr-10' : ''} ${className}`} />
      {secret && (
        <button type="button" className="absolute inset-y-0 right-0 pr-3 flex items-center" onClick={() => setShow(!show)} aria-label={show ? t('Hide password') : t('Show password')}>
          {show ? <EyeOff className="h-5 w-5 text-gray-400" /> : <Eye className="h-5 w-5 text-gray-400" />}
        </button>
      )}
    </Frame>
  )
}
export function Area({ label, error, hint, extra, onValue, ...rest }: Wrap & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <Frame {...{ id, label, error, hint, extra }}>
      <textarea {...rest} id={id} aria-invalid={!!error} aria-describedby={error || hint ? id + 'e' : undefined} onChange={(e) => onValue?.(e.target.value)} className="input-field resize-none" />
    </Frame>
  )
}
/** `options` are value and label. The label is already translated. */
export function Select({ label, error, hint, onValue, options, className = '', ...rest }: Wrap & { options: [string, string][] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <Frame {...{ id, label, error, hint }}>
      <select {...rest} id={id} aria-invalid={!!error} onChange={(e) => onValue?.(e.target.value)} className={`input-field ${className}`}>
        {options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
      </select>
    </Frame>
  )
}
export function Check({ checked, onValue, disabled, children, text }: { checked: boolean; onValue: (v: boolean) => void; disabled?: boolean; children: ReactNode; text?: string }) {
  const id = useId()
  return (
    <div className="flex items-center">
      <input id={id} type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onValue(e.target.checked)} className="h-4 w-4 flex-shrink-0 text-primary-600 focus:ring-primary-500 border-gray-300 rounded" />
      <div className="ml-3"><label htmlFor={id} className={text ? 'font-medium text-gray-700' : 'block text-sm text-gray-700'}>{children}</label>{text && <p className="text-gray-500 text-sm">{text}</p>}</div>
    </div>
  )
}

/** Checks texts before they are sent. A rule is [text, shortest length]. */
export function useCheck() {
  const { t } = useLang()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const check = (rules: Record<string, [string, number]>, more: Record<string, string | false> = {}) => {
    const found: Record<string, string> = {}
    for (const [name, [v, min]] of Object.entries(rules)) if (v.trim().length < min) found[name] = v.trim() ? t('Please write at least {n} characters.', { n: min }) : t('Please fill this in.')
    for (const [name, wrong] of Object.entries(more)) if (wrong && !found[name]) found[name] = wrong
    setErrors(found)
    if (Object.keys(found).length) requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    return !Object.keys(found).length
  }
  return { errors, check }
}

export function Ask({ text, yes, busy, onYes, onClose }: { text: string; yes: string; busy?: boolean; onYes: () => void; onClose: () => void }) {
  const { t } = useLang()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} className="rounded-lg shadow-xl p-6 max-w-md w-[calc(100%-2rem)] backdrop:bg-black/50">
      <p className="text-gray-900 mb-6">{text}</p>
      <div className="flex justify-end space-x-3">
        <Button className="btn-outline" onClick={onClose}>{t('Cancel')}</Button>
        <Button busy={busy} className="bg-error-600 hover:bg-error-700 text-white font-medium py-2 px-4 rounded-lg" onClick={onYes}>{yes}</Button>
      </div>
    </dialog>
  )
}

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (n: number) => void }) {
  const { t } = useLang()
  if (total <= size) return null
  return (
    <div className="flex items-center justify-between pt-6">
      <Button className="btn-outline" disabled={page === 0} onClick={() => onPage(page - 1)}>{t('Previous')}</Button>
      <span className="text-sm text-gray-600">{page + 1} / {Math.ceil(total / size)}</span>
      <Button className="btn-outline" disabled={(page + 1) * size >= total} onClick={() => onPage(page + 1)}>{t('Next')}</Button>
    </div>
  )
}

export const TABS = 'px-3 py-1 text-sm font-medium rounded-md transition-colors duration-200 '
export const tab = (on: boolean) => (on ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900')
export const TH = 'px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
export const initials = (name: string) => name.split(/\s+/).filter((_, i, all) => i === 0 || i === all.length - 1).map((w) => [...w][0] ?? '').join('').toUpperCase()

/** A translated sentence with links or bold words in it. `parts` fill its {gaps}. */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return <>{text.split(/(\{\w+\})/).map((piece, i) => <span key={i}>{parts[piece.slice(1, -1)] ?? piece}</span>)}</>
}
export const gaps = (...names: string[]) => Object.fromEntries(names.map((n) => [n, `{${n}}`]))

/** Closes a menu when somebody clicks elsewhere or presses Escape. */
export function useMenu() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away)
    addEventListener('keydown', away)
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away) }
  }, [open])
  return { open, setOpen, box }
}
