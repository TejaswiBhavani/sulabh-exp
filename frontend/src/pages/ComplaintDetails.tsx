import { Calendar, CheckCircle, Clock, MapPin, MessageSquare, Send, Star, User, Bell, Phone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, CATEGORIES, sendFiles, STATUSES, useAct, useGet, useMe, type Attachment, type Complaint, type Event, type Full, type Status } from '../api'
import { FilePicker, fileIcon } from '../files'
import { useLang } from '../i18n'
import { CATEGORY, EVENT, ROLE, STATUS } from '../labels'
import { ISSUES } from '../layout'
import { Alert, Area, Ask, Back, Button, Loading, Missing, Page, PriorityBadge, Problem, Select, STATUS_LOOK, StatusBadge, useCheck, usePage, useToastError } from '../ui'

export function Help() {
  const { t } = useLang()
  return (
    <div className="card bg-primary-50 border-primary-200">
      <h3 className="text-lg font-medium text-primary-900 mb-2">{t('Need Help?')}</h3>
      <p className="text-primary-700 text-sm mb-4">{t('The Help Center explains every step. For questions about a complaint, send a message on its page.')}</p>
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm font-medium text-primary-700"><Link to="/help" className="underline">{t('Help Center')}</Link><a href={ISSUES} className="underline">{t('Write to us on GitHub')}</a></div>
    </div>
  )
}

function FileLinks({ code, files }: { code: string; files: Attachment[] }) {
  if (!files.length) return null
  const url = (f: Attachment) => `/api/complaints/${code}/files/${f.id}`
  return (
    <div className="flex flex-wrap gap-3 mt-2">
      {files.map((f) => {
        const Icon = fileIcon(f.type)
        return (
          <a key={f.id} href={url(f)} target="_blank" rel="noreferrer" title={f.name} className="text-xs text-primary-600 hover:text-primary-700 hover:underline max-w-[10rem]">
            {f.type.startsWith('image/') && <img src={url(f)} alt={f.name} className="w-28 h-20 object-cover rounded-lg border border-gray-200 mb-1" />}
            <span className="flex items-center space-x-1"><Icon className="w-3 h-3 flex-shrink-0" /><span className="truncate">{f.name}</span></span>
          </a>
        )
      })}
    </div>
  )
}

export function Timeline({ events, files = [], code = '' }: { events: Event[]; files?: Attachment[]; code?: string }) {
  const { t, time } = useLang()
  return (
    <div className="space-y-6">
      {events.map((e, i) => {
        const [label, status] = EVENT[e.kind] ?? [e.kind, 'pending' as Status]
        const [Icon, look] = STATUS_LOOK[status]
        const detail = e.kind === 'transferred' ? t(CATEGORY[e.detail as 'other']) : e.detail ?? ''
        return (
          <div key={e.id} className="relative">
            {i < events.length - 1 && <div className="absolute left-4 top-8 w-0.5 bottom-[-1.5rem] bg-gray-200" />}
            <div className="flex items-start space-x-4">
              <div className={`relative flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${look}`}>{e.kind === 'message' ? <MessageSquare className="w-4 h-4" /> : <Icon className="w-4 h-4" />}</div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-x-4 mb-1"><p className="text-sm font-medium text-gray-900">{t(label, { x: detail })}</p><p className="text-sm text-gray-500">{time(e.createdAt)}</p></div>
                {e.message && <p className="text-sm text-gray-700 whitespace-pre-line mb-1">{e.message}</p>}
                <p className="text-sm text-gray-600">{t('Updated by:')} {e.person ? `${e.person} (${t(ROLE[e.actor])})` : t(ROLE[e.actor])}</p>
                {code && <FileLinks code={code} files={files.filter((f) => f.eventId === e.id)} />}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** For the staff: a message, a status, and files. */
function UpdateForm({ c, onDone }: { c: Complaint; onDone: () => void }) {
  const { t } = useLang()
  const say = useToastError()
  const admin = useMe().user?.role === 'admin'
  const { errors, check } = useCheck()
  const [status, setStatus] = useState<Status>(c.status)
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const act = useAct(async () => { await api(`/complaints/${c.code}/act`, 'POST', { action: 'update', status, message }); return sendFiles(`/complaints/${c.code}/files`, files) },
    (failed) => { toast.success(t('Update added successfully')); if (failed) toast.error(t('{n} files could not be added.', { n: failed })); onDone() })
  // After a missed deadline only an administrator gives more time
  const locked = (s: Status) => !admin && c.status === 'escalated' && (s === 'pending' || s === 'inProgress')
  return (
    <div className="card">
      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center space-x-2"><MessageSquare className="w-5 h-5 text-primary-600" /><span>{t('Add Update')}</span></h3>
      <Problem error={act.error} />
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (check({ message: [message, 10] })) act.mutate(undefined, { onError: say }) }}>
        <fieldset>
          <legend className="block text-sm font-medium text-gray-700 mb-2">{t('Update Status')}</legend>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
            {STATUSES.map((s) => {
              const [Icon, look] = STATUS_LOOK[s]
              return (
                <label key={s} className="relative">
                  <input type="radio" name="status" value={s} checked={status === s} disabled={locked(s)} onChange={() => setStatus(s)} className="sr-only peer" />
                  <div className={`h-full border-2 border-gray-200 rounded-lg p-3 cursor-pointer peer-checked:border-primary-500 peer-disabled:opacity-40 peer-disabled:cursor-not-allowed hover:bg-gray-50 transition-colors duration-200 flex flex-col items-center text-center space-y-1 ${status === s ? look : ''}`}><Icon className="w-5 h-5" /><div className="text-xs font-medium">{t(STATUS[s])}</div></div>
                </label>
              )
            })}
          </div>
          {locked('pending') && <p className="mt-1 text-xs text-gray-500">{t('The deadline has passed, so only an administrator can set this complaint back to work.')}</p>}
        </fieldset>
        <Area label={t('Update Message')} rows={4} maxLength={2000} placeholder={t('Provide details about this update...')} value={message} onValue={setMessage} error={errors.message} />
        <div><p className="block text-sm font-medium text-gray-700 mb-2">{t('Attachments')} ({t('Optional')})</p><FilePicker files={files} onFiles={setFiles} max={3} busy={act.isPending && files.length > 0} /></div>
        <div className="flex justify-end space-x-3"><Button className="btn-outline" onClick={onDone}>{t('Cancel')}</Button><Button type="submit" icon={Send} busy={act.isPending}>{t('Add Update')}</Button></div>
      </form>
    </div>
  )
}

function Transfer({ c }: { c: Complaint }) {
  const { t } = useLang()
  const say = useToastError()
  const [to, setTo] = useState('')
  const act = useAct(() => api(`/complaints/${c.code}/act`, 'POST', { action: 'transfer', department: to }), () => { toast.success(t('Sent to the other department')) })
  return (
    <div className="card">
      <h3 className="text-lg font-medium text-gray-900 mb-2">{t('Wrong department?')}</h3>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (to) act.mutate(undefined, { onError: say }) }}>
        <Select aria-label={t('Department')} value={to} onValue={setTo} options={[['', t('Choose a department')], ...CATEGORIES.filter((d) => d !== c.department).map((d) => [d, t(CATEGORY[d])] as [string, string])]} />
        <Button type="submit" className="btn-outline w-full" disabled={!to} busy={act.isPending}>{t('Send there')}</Button>
      </form>
    </div>
  )
}

/** The person who complained decides whether it is really solved. */
function Feedback({ code }: { code: string }) {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [solved, setSolved] = useState<boolean>()
  const [rating, setRating] = useState(0)
  const [message, setMessage] = useState('')
  const act = useAct(() => api(`/complaints/${code}/act`, 'POST', solved ? { action: 'accept', rating, message } : { action: 'reopen', message }), () => { toast.success(solved ? t('Thank you for your feedback!') : t('It went back to the department.')) })
  const send = (e: FormEvent) => { e.preventDefault(); if (check(solved ? {} : { message: [message, 1] }, { rating: !!solved && !rating && t('Please choose a rating.') })) act.mutate() }
  return (
    <div className="card">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">{t('Is the problem solved?')}</h2>
      <p className="text-gray-600 mb-4">{t('The department has marked your complaint as resolved. Please check it.')}</p>
      <div className="flex flex-wrap gap-3 mb-4"><Button className={solved ? 'btn-primary' : 'btn-outline'} aria-pressed={solved === true} icon={CheckCircle} onClick={() => setSolved(true)}>{t('Yes, it is solved')}</Button><Button className={solved === false ? 'btn-primary' : 'btn-outline'} aria-pressed={solved === false} onClick={() => setSolved(false)}>{t('Not solved')}</Button></div>
      {solved !== undefined && (
        <form noValidate onSubmit={send} className="space-y-4">
          <Problem error={act.error} />
          {solved && (
            <fieldset>
              <legend className="block text-sm font-medium text-gray-700 mb-1">{t('Rating')}</legend>
              <div className="flex space-x-1">{[1, 2, 3, 4, 5].map((n) => <label key={n} className="cursor-pointer"><input type="radio" name="rating" className="sr-only peer" checked={rating === n} onChange={() => setRating(n)} aria-label={`${n}/5`} /><div className="rounded"><Star className={`w-8 h-8 ${n <= rating ? 'text-warning-400 fill-current' : 'text-gray-300'}`} /></div></label>)}</div>
              {errors.rating && <p className="mt-1 text-sm text-error-600">{errors.rating}</p>}
            </fieldset>
          )}
          <Area label={solved ? `${t('Comment')} (${t('Optional')})` : t('What is still wrong?')} rows={3} maxLength={2000} value={message} onValue={setMessage} error={errors.message} />
          <Button type="submit" icon={Send} busy={act.isPending}>{solved ? t('Send Feedback') : t('Send it back')}</Button>
        </form>
      )}
    </div>
  )
}

function Message({ code }: { code: string }) {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const act = useAct(async () => { await api(`/complaints/${code}/act`, 'POST', { action: 'message', message }); return sendFiles(`/complaints/${code}/files`, files) },
    (failed) => { setMessage(''); setFiles([]); toast.success(t('Message sent')); if (failed) toast.error(t('{n} files could not be added.', { n: failed })) })
  return (
    <div className="card">
      <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Write to the Department')}</h2>
      <Problem error={act.error} />
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (check({ message: [message, 1] })) act.mutate() }}>
        <Area aria-label={t('Message')} rows={3} maxLength={2000} placeholder={t('Ask a question or add something you forgot...')} value={message} onValue={setMessage} error={errors.message} />
        <FilePicker files={files} onFiles={setFiles} max={5} busy={act.isPending && files.length > 0} />
        <div className="flex justify-end"><Button type="submit" icon={Send} busy={act.isPending}>{t('Send Message')}</Button></div>
      </form>
    </div>
  )
}

export function ComplaintDetails() {
  const { t, long } = useLang()
  const { id = '' } = useParams()
  const user = useMe().user!
  const { mail } = useMe()
  const [params, setParams] = useSearchParams()
  const [ask, setAsk] = useState(false)
  const say = useToastError()
  const { data, error, refetch } = useGet<Full>('/complaints/' + encodeURIComponent(id), { refetchInterval: 30_000 })
  const withdraw = useAct(() => api(`/complaints/${id}/act`, 'POST', { action: 'withdraw' }), () => { setAsk(false); toast.success(t('Complaint withdrawn')) })
  usePage(data?.complaint.subject ?? t('Complaint Details'))
  if (error?.code === 'notFound') return <Missing title={t('Complaint Not Found')} text={t("The complaint you're looking for doesn't exist or you don't have permission to view it.")} to="/dashboard" back={t('Back to Dashboard')} />
  if (!data) return error ? <Page width="max-w-4xl"><Problem error={error} retry={refetch} /></Page> : <Loading page />
  const { complaint: c, events, files, mine, handles } = data
  const update = params.has('update'), first = events[0]?.id
  const open = c.status !== 'resolved' && c.status !== 'closed', mayUpdate = handles && (c.status !== 'closed' || user.role === 'admin')
  const fact = (Icon: typeof Calendar, label: string, value: string, look = 'text-gray-400') => <div className="flex items-center space-x-3"><Icon className={`w-5 h-5 flex-shrink-0 ${look}`} /><div className="min-w-0"><p className="text-sm text-gray-600">{label}</p><p className="font-medium break-words">{value}</p></div></div>
  const emails = mail && user.emailUpdates && !user.demo
  return (
    <Page width="max-w-4xl">
      <div className="mb-6">
        <Back />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h1 className="text-3xl font-bold text-gray-900 mb-2">{c.subject}</h1><p className="text-gray-600">{t('Complaint ID:')} <span className="font-medium">{c.code}</span></p></div>
          <div className="flex items-center space-x-3"><StatusBadge status={c.status} big /><PriorityBadge priority={c.priority} big /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          {mine && c.status === 'resolved' && <Feedback code={c.code} />}
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Complaint Details')}</h2>
            <div className="space-y-4">
              <div><h3 className="text-sm font-medium text-gray-700 mb-1">{t('Category')}</h3><p className="text-gray-900">{t(CATEGORY[c.category])}</p></div>
              <div><h3 className="text-sm font-medium text-gray-700 mb-1">{t('Description')}</h3><p className="text-gray-900 leading-relaxed whitespace-pre-line">{c.description}</p></div>
              <div className="flex items-center space-x-3"><MapPin className="w-5 h-5 text-gray-400 flex-shrink-0" /><div className="min-w-0"><h3 className="text-sm font-medium text-gray-700">{t('Location')}</h3><p className="text-gray-900">{c.location}</p></div></div>
              {files.some((f) => f.eventId === first || !f.eventId) && <div><h3 className="text-sm font-medium text-gray-700 mb-2">{t('Attachments')}</h3><FileLinks code={c.code} files={files.filter((f) => f.eventId === first || !f.eventId)} /></div>}
            </div>
          </div>
          <div className="card"><h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Status Timeline')}</h2><Timeline events={events} files={files.filter((f) => f.eventId !== first)} code={c.code} /></div>
          {mayUpdate && (update ? <UpdateForm key={c.status} c={c} onDone={() => setParams({}, { replace: true })} /> : <Button className="btn-primary w-full" onClick={() => setParams({ update: '1' }, { replace: true })}>{t('Add Update')}</Button>)}
          {mine && !handles && c.status !== 'closed' && <Message code={c.code} />}
          {c.rating !== undefined && (
            <div className="card">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">{mine ? t('Your Feedback') : t('Feedback')}</h2>
              <div className="flex items-center space-x-2"><span className="text-sm text-gray-600">{t('Rating')}:</span><div className="flex space-x-1">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-5 h-5 ${n <= c.rating! ? 'text-warning-400 fill-current' : 'text-gray-300'}`} />)}</div><span className="text-sm font-medium">{c.rating}/5</span></div>
              {c.feedback && <div className="mt-3"><h3 className="text-sm font-medium text-gray-700 mb-1">{t('Comment')}</h3><p className="text-gray-900 whitespace-pre-line">{c.feedback}</p></div>}
            </div>
          )}
        </div>
        <div className="space-y-6 min-w-0">
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">{t('Quick Information')}</h3>
            <div className="space-y-4">
              {fact(Calendar, t('Submitted'), long(c.createdAt))}
              {fact(Clock, t('Last Updated'), long(c.updatedAt))}
              {open && fact(Clock, t('Due'), long(c.dueAt), new Date(c.dueAt) < new Date() ? 'text-error-500' : undefined)}
              {c.resolvedAt && fact(CheckCircle, t('Resolved'), long(c.resolvedAt), 'text-success-500')}
              {c.officer && fact(User, t('Assigned To'), c.officer)}
              {handles && fact(User, t('Submitted by'), c.citizen)}
              {handles && c.phone && fact(Phone, t('Phone Number'), c.phone)}
              <div className="p-3 bg-gray-50 rounded-lg"><p className="text-sm text-gray-600">{t('Department')}</p><p className="font-medium text-gray-900">{t(CATEGORY[c.department])}</p></div>
            </div>
          </div>
          {handles && open && <Transfer key={c.department} c={c} />}
          {mine && (
            <div className="card bg-secondary-50 border-secondary-200">
              <h3 className="text-lg font-medium text-secondary-900 mb-2">{t('Updates')}</h3>
              <p className="text-secondary-700 text-sm mb-4">{t("You are told about every change of this complaint's status.")}</p>
              <div className="flex items-center space-x-3">
                <Bell className="w-5 h-5 text-secondary-600 flex-shrink-0" />
                <p className="flex-1 text-sm font-medium text-secondary-900">{emails ? t('In the app and by email') : t('In the app, at the bell above')}</p>
                {mail && !emails && !user.demo ? <Link to="/settings" className="text-xs text-secondary-700 underline">{t('Add emails')}</Link> : <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-success-100 text-success-800">{t('Enabled')}</span>}
              </div>
            </div>
          )}
          {mine && open && <Button className="btn-outline w-full" onClick={() => setAsk(true)}>{t('Withdraw Complaint')}</Button>}
          <Help />
        </div>
      </div>
      {ask && <Ask text={t('Do you really want to withdraw this complaint? Nobody will work on it any more.')} yes={t('Withdraw Complaint')} busy={withdraw.isPending} onYes={() => withdraw.mutate(undefined, { onError: say })} onClose={() => setAsk(false)} />}
      {withdraw.error && <Alert>{t('Something went wrong. Please try again.')}</Alert>}
    </Page>
  )
}
