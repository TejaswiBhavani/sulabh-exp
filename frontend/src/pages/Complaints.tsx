import { Calendar, CheckCircle, Clock, FileText, MapPin, MessageSquare, Mic, Plus, Search, TrendingUp } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, CATEGORIES, PRIORITIES, sendFiles, STATUSES, useAct, useGet, useMe, type Complaint, type ComplaintPage, type Priority, type Tracked } from '../api'
import { FilePicker, VoiceInput } from '../files'
import { useLang } from '../i18n'
import { CATEGORY, PRIORITY, STATUS } from '../labels'
import { Alert, Area, Button, Empty, Heading, Input, Loading, Page, Pager, PriorityBadge, Problem, Select, Stat, StatusBadge, useCheck, usePage, useToastError } from '../ui'
import { Help, Timeline } from './ComplaintDetails'

export function Facts({ c }: { c: Complaint }) {
  const { day } = useLang()
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
      <div className="flex items-center space-x-1"><Calendar className="w-4 h-4" /><span>{day(c.createdAt)}</span></div>
      <div className="flex items-center space-x-1 min-w-0"><MapPin className="w-4 h-4 flex-shrink-0" /><span className="min-w-0 break-words">{c.location}</span></div>
      <div className="flex items-center space-x-1"><span className="font-medium">ID:</span><span>{c.code}</span></div>
    </div>
  )
}

const Item = ({ c }: { c: Complaint }) => {
  const { t } = useLang()
  return (
    <div className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors duration-200">
      <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2"><h3 className="text-lg font-medium text-gray-900 min-w-0">{c.subject}</h3><StatusBadge status={c.status} /></div>
          <p className="text-gray-600 mb-3 line-clamp-2">{c.description}</p>
          <Facts c={c} />
        </div>
        <Link to={`/complaint/${c.code}`} className="text-primary-600 hover:text-primary-700 text-sm font-medium whitespace-nowrap">{t('View Details')}</Link>
      </div>
    </div>
  )
}

const First = () => {
  const { t } = useLang()
  return <Empty icon={FileText} title={t('No complaints yet')}><p className="text-gray-600 mb-6">{t("You haven't submitted any complaints yet. Start by submitting your first grievance.")}</p><Link to="/submit-complaint" className="btn-primary inline-block">{t('Submit Your First Complaint')}</Link></Empty>
}

export function Dashboard() {
  const { t } = useLang()
  const user = useMe().user!
  const { data, error, refetch } = useGet<ComplaintPage>('/complaints?mine=true', { refetchInterval: 60_000 })
  const n = data?.counts ?? {}
  usePage(t('Dashboard'))
  return (
    <Page>
      <Heading title={`${t('Welcome to your Dashboard')}, ${user.firstName}!`} text={t('Track and manage your grievances from your personal dashboard')} />
      <div className="mb-8 flex flex-col sm:flex-row gap-4">
        <Link to="/submit-complaint" className="btn-primary flex items-center justify-center space-x-2"><Plus className="w-5 h-5" /><span>{t('Submit Complaint')}</span></Link>
        <Link to="/track" className="btn-outline flex items-center justify-center space-x-2"><FileText className="w-5 h-5" /><span>{t('Track Complaint')}</span></Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Stat label={t('Total Complaints')} value={Object.values(n).reduce((a, b) => a + b, 0)} icon={FileText} />
        <Stat label={t('Pending')} value={n.pending ?? 0} icon={Clock} tone="warning" />
        <Stat label={t('In Progress')} value={(n.inProgress ?? 0) + (n.escalated ?? 0)} icon={TrendingUp} tone="secondary" />
        <Stat label={t('Resolved')} value={(n.resolved ?? 0) + (n.closed ?? 0)} icon={CheckCircle} tone="success" />
      </div>
      <div className="card">
        <div className="flex items-center justify-between mb-6"><h2 className="text-xl font-semibold text-gray-900">{t('My Complaints')}</h2>{!!data?.total && <Link to="/complaints" className="text-primary-600 hover:text-primary-700 text-sm font-medium">{t('View All')}</Link>}</div>
        <Problem error={error} retry={refetch} />
        {!data && !error && <Loading />}
        {data?.total === 0 && <First />}
        <div className="space-y-4">{data?.items.slice(0, 5).map((c) => <Item key={c.code} c={c} />)}</div>
      </div>
    </Page>
  )
}

/** Waits until somebody stops typing. */
export function useLate(value: string) {
  const [late, setLate] = useState(value)
  useEffect(() => { const x = setTimeout(() => setLate(value), 300); return () => clearTimeout(x) }, [value])
  return late
}

export function Complaints() {
  const { t } = useLang()
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const late = useLate(search)
  const { data, error, refetch } = useGet<ComplaintPage>('/complaints?' + new URLSearchParams({ mine: 'true', status, search: late, page: String(page) }), { keep: true })
  usePage(t('My Complaints'))
  return (
    <Page>
      <Heading title={t('My Complaints')} text={t('Everything you have submitted')}><Link to="/submit-complaint" className="btn-primary flex items-center space-x-2"><Plus className="w-5 h-5" /><span>{t('Submit Complaint')}</span></Link></Heading>
      <div className="card mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input icon={Search} type="search" aria-label={t('Search')} placeholder={t('Search by subject, place or ID')} value={search} onValue={(v) => { setSearch(v); setPage(0) }} />
        <Select aria-label={t('Status')} value={status} onValue={(v) => { setStatus(v); setPage(0) }} options={[['', t('All Status')], ...STATUSES.map((s) => [s, t(STATUS[s])] as [string, string])]} />
      </div>
      <div className="card">
        <Problem error={error} retry={refetch} />
        {!data && !error && <Loading />}
        {data?.total === 0 && (status || late ? <Empty icon={FileText} title={t('No complaints found')} /> : <First />)}
        <div className="space-y-4">{data?.items.map((c) => <Item key={c.code} c={c} />)}</div>
        {data && <Pager page={page} total={data.total} size={data.pageSize} onPage={setPage} />}
      </div>
    </Page>
  )
}

const COLORS: Record<Priority, string> = { low: 'text-success-600', medium: 'text-warning-600', high: 'text-error-600', urgent: 'text-error-800' }

export function SubmitComplaint() {
  const { t } = useLang()
  const go = useNavigate()
  const say = useToastError()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ category: '', subject: '', description: '', location: '', priority: 'medium' as Priority })
  const [files, setFiles] = useState<File[]>([])
  const [voice, setVoice] = useState(false)
  const set = (key: keyof typeof f) => (v: string) => setF((old) => ({ ...old, [key]: v }))
  const act = useAct(async () => {
    const { code } = await api<{ code: string }>('/complaints', 'POST', f)
    return { code, failed: await sendFiles(`/complaints/${code}/files`, files) }
  }, ({ failed }) => {
    toast.success(t('Complaint submitted successfully!'))
    if (failed) toast.error(t('{n} files could not be added.', { n: failed }))
    scrollTo({ top: 0 })
  })
  const code = act.data?.code
  useEffect(() => { if (!code) return; const x = setTimeout(() => go(`/complaint/${code}`, { replace: true }), 3000); return () => clearTimeout(x) }, [code, go])
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!code && check({ subject: [f.subject, 10], description: [f.description, 50], location: [f.location, 3] }, { category: !f.category && t('Please select a category') })) act.mutate(undefined, { onError: (x) => { say(x); scrollTo({ top: 0 }) } })
  }
  usePage(t('Submit New Complaint'))
  return (
    <Page width="max-w-3xl">
      <Heading title={t('Submit New Complaint')} text={t('Provide detailed information about your grievance to help us resolve it quickly')} />
      <div className="card">
        <Problem error={act.error} />
        {code && <Alert kind="success">{t('Complaint submitted successfully! Your complaint ID is: {id}', { id: code })}</Alert>}
        <form noValidate onSubmit={send} className="space-y-6">
          <Select label={t('Category') + ' *'} value={f.category} onValue={set('category')} error={errors.category} options={[['', t('Select a category')], ...CATEGORIES.map((c) => [c, t(CATEGORY[c])] as [string, string])]} />
          <Input label={t('Subject') + ' *'} maxLength={120} placeholder={t('Brief summary of your complaint')} value={f.subject} onValue={set('subject')} error={errors.subject} />
          <div>
            {voice && <div className="mb-4"><VoiceInput onText={(x) => setF((old) => ({ ...old, description: `${old.description} ${x}`.trim().slice(0, 4000) }))} /></div>}
            <Area label={t('Description') + ' *'} rows={6} maxLength={4000} value={f.description} onValue={set('description')} error={errors.description}
              placeholder={t('Provide detailed information about your complaint, including when it occurred, what happened, and any other relevant details...')}
              extra={<button type="button" aria-expanded={voice} onClick={() => setVoice(!voice)} className="flex items-center space-x-1 text-sm text-primary-600 hover:text-primary-700"><Mic className="w-4 h-4" /><span>{t('Voice Input')}</span></button>} />
          </div>
          <Input label={t('Location') + ' *'} icon={MapPin} maxLength={200} placeholder={t('Enter the specific location (address, landmark, area)')} value={f.location} onValue={set('location')} error={errors.location} />
          <fieldset>
            <legend className="block text-sm font-medium text-gray-700 mb-2">{t('Priority')} *</legend>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(Object.keys(PRIORITIES) as Priority[]).map((p) => (
                <label key={p} className="relative">
                  <input type="radio" name="priority" value={p} checked={f.priority === p} onChange={() => set('priority')(p)} className="sr-only peer" />
                  <div className="h-full border-2 border-gray-200 rounded-lg p-3 cursor-pointer peer-checked:border-primary-500 peer-checked:bg-primary-50 hover:bg-gray-50 transition-colors duration-200"><div className={`text-sm font-medium ${COLORS[p]}`}>{t(PRIORITY[p])}</div><div className="text-xs text-gray-500">{t('within {n} days', { n: PRIORITIES[p] })}</div></div>
                </label>
              ))}
            </div>
          </fieldset>
          <div><p className="block text-sm font-medium text-gray-700 mb-2">{t('Attachments')} ({t('Optional')})</p><FilePicker files={files} onFiles={setFiles} max={5} busy={act.isPending && files.length > 0} /></div>
          <div className="flex items-center justify-between pt-6 border-t border-gray-200"><Button className="btn-outline" onClick={() => go('/dashboard')}>{t('Cancel')}</Button><Button type="submit" icon={FileText} busy={act.isPending} disabled={!!code}>{t('Submit')}</Button></div>
        </form>
      </div>
    </Page>
  )
}

export function Track() {
  const { t, long } = useLang()
  const { id = '' } = useParams()
  const { user } = useMe()
  const go = useNavigate()
  const [code, setCode] = useState(id)
  const { data: c, error, isFetching } = useGet<Tracked>('/track/' + encodeURIComponent(id), { enabled: !!id })
  // The owner and the staff can open everything about it
  const full = useGet('/complaints/' + encodeURIComponent(id), { enabled: !!user && !!c })
  usePage(t('Track Complaint'))
  const fact = (Icon: typeof Calendar, label: string, value: string) => <div className="flex items-center space-x-3"><Icon className="w-5 h-5 text-gray-400" /><div><p className="text-sm text-gray-600">{label}</p><p className="font-medium">{value}</p></div></div>
  return (
    <Page width="max-w-4xl">
      <div className="mb-8 text-center"><h1 className="text-3xl font-bold text-gray-900 mb-2">{t('Track Complaint')}</h1><p className="text-gray-600">{t('Enter your complaint ID to check the current status and updates')}</p></div>
      <div className="card mb-8">
        <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) go('/track/' + encodeURIComponent(code.trim().toUpperCase())) }}>
          <label htmlFor="complaintId" className="block text-sm font-medium text-gray-700 mb-2">{t('Enter Complaint ID')}</label>
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1"><Input id="complaintId" icon={FileText} autoCapitalize="characters" placeholder={t('Enter complaint ID (e.g., {id})', { id: 'SUL7K2M9P4X' })} value={code} onValue={setCode} /></div>
            <Button type="submit" icon={Search} busy={isFetching}>{t('Track Complaint')}</Button>
          </div>
        </form>
        {error && <div className="mt-4 -mb-6">{error instanceof ApiError && error.code === 'notFound' ? <Alert>{t('Complaint not found. Please check the ID and try again.')}</Alert> : <Problem error={error} />}</div>}
      </div>
      {id && c && (
        <div className="space-y-6">
          <div className="card">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
              <div><h2 className="text-2xl font-bold text-gray-900 mb-2">{t(CATEGORY[c.category])}</h2><p className="text-gray-600">{t('Complaint ID:')} <span className="font-medium">{c.code}</span></p></div>
              <div className="flex items-center space-x-3"><StatusBadge status={c.status} big /><PriorityBadge priority={c.priority} big /></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {fact(Calendar, t('Submitted On'), long(c.createdAt))}{fact(Clock, t('Last Updated'), long(c.updatedAt))}{!['resolved', 'closed'].includes(c.status) && fact(Clock, t('Due'), long(c.dueAt))}
            </div>
            <div className="mt-6 p-4 bg-gray-50 rounded-lg"><p className="text-sm text-gray-600">{t('Assigned To')}: <span className="font-medium text-gray-900">{t(CATEGORY[c.department])}</span></p></div>
            <div className="mt-6 flex items-start space-x-2 text-sm text-gray-600">
              <MessageSquare className="w-4 h-4 mt-0.5 flex-shrink-0" />
              {full.data ? <Link to={`/complaint/${c.code}`} className="text-primary-600 hover:text-primary-700 font-medium">{t('Open the description, messages and files')}</Link>
                : <p>{t('The description, place, messages and files are private.')} {!user && <Link to={`/login?next=/complaint/${c.code}`} className="text-primary-600 hover:text-primary-700 font-medium">{t('Is it your complaint? Log in to see everything.')}</Link>}</p>}
            </div>
          </div>
          <div className="card"><h3 className="text-lg font-medium text-gray-900 mb-4">{t('Status Updates')}</h3><Timeline events={c.events} /></div>
        </div>
      )}
      <div className="mt-12"><Help /></div>
    </Page>
  )
}
