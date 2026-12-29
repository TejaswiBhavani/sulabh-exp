import { Check, LoaderCircle, Mic, Square, Star, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { ApiError, type Event, type Status } from './api'
import en from './locales/en.json'
import { useLang, type Key } from './i18n'

export function usePage(title: string) {
  useEffect(() => { document.title = title === 'Sulabh' ? title : `${title} · Sulabh` }, [title])
}

export function Problem({ error, retry }: { error: Error | null | undefined; retry?: () => unknown }) {
  const { t } = useLang()
  if (!error) return null
  const code = error instanceof ApiError ? error.code : 'server'
  const key = 'err' + code[0]!.toUpperCase() + code.slice(1)
  return (
    <p className="problem" role="alert">
      <TriangleAlert size={18} /> <span>{t(key in en ? (key as Key) : 'errServer')}</span>
      {retry && <button className="link" onClick={() => retry()}>{t('retry')}</button>}
    </p>
  )
}

export function Loading() {
  const { t } = useLang()
  return <p className="loading" role="status"><LoaderCircle className="spin" size={20} /> {t('loading')}</p>
}

export function Button({ busy, kind = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; kind?: string }) {
  return <button type="button" {...rest} className={`button ${kind}`} disabled={busy || rest.disabled}>{busy && <LoaderCircle className="spin" size={18} />}{children}</button>
}

type FieldProps = {
  label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; type?: string; lines?: number; max?: number; auto?: string; speak?: boolean; placeholder?: string
}
export function Field({ label, value, onChange, error, hint, type = 'text', lines, max, auto, speak, placeholder }: FieldProps) {
  const id = useId()
  const common = {
    id, value, maxLength: max, placeholder, 'aria-invalid': !!error, 'aria-describedby': error || hint ? id + 'n' : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  }
  return (
    <div className="field">
      <div className="label"><label htmlFor={id}>{label}</label>{speak && <Speak value={value} onChange={onChange} />}</div>
      {lines ? <textarea {...common} rows={lines} /> : <input {...common} type={type} autoComplete={auto} />}
      {(error || hint) && <p id={id + 'n'} className={error ? 'wrong' : 'hint'}>{error || hint}</p>}
    </div>
  )
}

/** Returns an error for every text that is too short, or null when all are fine. */
export function useCheck() {
  const { t } = useLang()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const check = (rules: Record<string, [string, number]>) => {
    const found = Object.fromEntries(Object.entries(rules).filter(([, [v, min]]) => v.trim().length < min).map(([k, [v, min]]) => [k, v.trim() ? t('tooShort', { n: min }) : t('required')]))
    setErrors(found)
    if (Object.keys(found).length) requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
    return Object.keys(found).length === 0
  }
  return { errors, check }
}

type Recognition = {
  lang: string; interimResults: boolean; start(): void; stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null
}
const Recogniser = ((w: Record<string, unknown>) => w.SpeechRecognition ?? w.webkitSpeechRecognition)(window as never) as (new () => Recognition) | undefined

function Speak({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t, lang } = useLang()
  const [on, setOn] = useState<Recognition | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => () => on?.stop(), [on])
  if (!Recogniser) return null
  const start = () => {
    const r = new Recogniser()
    r.lang = lang + '-IN'
    r.interimResults = true
    r.onresult = (e) => onChange([value.trim(), Array.from(e.results, (x) => x[0]!.transcript).join(' ')].filter(Boolean).join(' '))
    r.onerror = (e) => setFailed(e.error !== 'aborted' && e.error !== 'no-speech')
    r.onend = () => setOn(null)
    setFailed(false)
    try { r.start(); setOn(r) } catch { setFailed(true) }
  }
  return (
    <span className="speak">
      {failed && <span role="alert" className="wrong">{t('speakFailed')}</span>}
      <button type="button" className="link" onClick={() => (on ? on.stop() : start())}>{on ? <Square size={15} /> : <Mic size={16} />} {t(on ? 'listening' : 'speak')}</button>
    </span>
  )
}

export function Ask({ text, yes, busy, error, onYes, onClose }: { text: string; yes: string; busy: boolean; error: Error | null; onYes: () => void; onClose: () => void }) {
  const { t } = useLang()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose}>
      <p>{text}</p>
      <Problem error={error} />
      <div className="row end"><Button onClick={onClose}>{t('cancel')}</Button><Button kind="danger" busy={busy} onClick={onYes}>{yes}</Button></div>
    </dialog>
  )
}

export function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const { t } = useLang()
  return (
    <fieldset className="stars"><legend>{t('rate')}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n}><input type="radio" name="rating" checked={value === n} onChange={() => onChange(n)} aria-label={`${n} / 5`} /><Star size={30} className={n <= value ? 'on' : ''} /></label>
      ))}
    </fieldset>
  )
}

/** A milestone, the white stone with a coloured cap beside every Indian highway. */
export const Stone = ({ className = '' }: { className?: string }) => (
  <svg className={'stone ' + className} viewBox="0 0 20 24" aria-hidden="true"><path d="M2 23V10a8 8 0 0 1 16 0v13z" /><path className="cap" d="M2 11v-1a8 8 0 0 1 16 0v1z" /></svg>
)

export function StatusTag({ status }: { status: Status }) {
  const { t } = useLang()
  return <span className={'status ' + status}><Stone /> {t(status)}</span>
}

/** Shows how far a complaint has come as four milestones along a road. */
export function Road({ status, events, dueAt }: { status: Status; events: Event[]; dueAt: string }) {
  const { t, day } = useLang()
  const at = (...kinds: string[]) => events.findLast((e) => kinds.includes(e.kind))?.createdAt
  const withdrawn = events.some((e) => e.kind === 'withdrawn')
  const step = { pending: 0, inProgress: 1, escalated: 1, resolved: 2, closed: 3 }[status]
  const stones: { name: Key; date?: string }[] = [
    { name: 'pending', date: at('created') }, { name: status === 'escalated' ? 'escalated' : 'inProgress', date: status === 'escalated' ? at('escalated') : at('started', 'reopened') },
    { name: 'resolved', date: at('resolved') }, { name: withdrawn ? 'evWithdrawn' : 'closed', date: at('accepted', 'withdrawn') },
  ]
  return (
    <ol className="road">
      {stones.map(({ name, date }, i) => {
        const reached = i <= step && !(withdrawn && (i === 2 || (i === 1 && !date)))
        return (
          <li key={i} className={(reached ? 'reached ' : '') + (i === step ? 'here ' + status : '')} aria-current={i === step ? 'step' : undefined}>
            <span className="milestone" aria-hidden="true">{reached && i < step ? <Check size={20} /> : i + 1}</span>
            <strong>{t(name)}</strong>
            <span>{reached && date ? day(date) : i === 2 && step < 2 ? `${t('due')}: ${day(dueAt)}` : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function Timeline({ events }: { events: Event[] }) {
  const { t, time } = useLang()
  return (
    <ol className="timeline">
      {[...events].reverse().map((e, i) => {
        const key = ('ev' + e.kind[0]!.toUpperCase() + e.kind.slice(1)) as Key
        return (
          <li key={i} className={e.kind}>
            <strong>{t(key, { x: e.kind === 'transferred' && e.detail ? t(e.detail as Key) : e.detail ?? '' })}</strong>
            <span className="hint">{t(e.actor)}, {time(e.createdAt)}</span>
            {e.message && <p className="text">{e.message}</p>}
          </li>
        )
      })}
    </ol>
  )
}
