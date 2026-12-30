import { AlertTriangle, CheckCircle, Clock, Download, FileText, Filter, MessageSquare, Search, TrendingUp, User, UserCog } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { api, CATEGORIES, PRIORITIES, ROLES, STATUSES, useAct, useGet, useMe, type Category, type ComplaintPage, type Line, type Page as Paged, type Role, type Status } from '../api'
import { toCsv, useLines } from '../export'
import { useLang } from '../i18n'
import { CATEGORY, EVENT, PRIORITY, ROLE, STATUS } from '../labels'
import { Badge, Button, Empty, Heading, Input, Loading, Page, Pager, PriorityBadge, Problem, Select, Stat, STATUS_LOOK, StatusBadge, tab, TABS, TH, usePage, useToastError } from '../ui'
import { Facts, useLate } from './Complaints'

function Counts({ n, label }: { n: Partial<Record<Status, number>>; label: string }) {
  const { t } = useLang()
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
      <Stat label={label} value={Object.values(n).reduce((a, b) => a + b, 0)} icon={FileText} />
      <Stat label={t('Pending')} value={n.pending ?? 0} icon={Clock} tone="warning" />
      <Stat label={t('In Progress')} value={n.inProgress ?? 0} icon={TrendingUp} tone="secondary" />
      <Stat label={t('Resolved')} value={(n.resolved ?? 0) + (n.closed ?? 0)} icon={CheckCircle} tone="success" />
      <Stat label={t('Escalated')} value={n.escalated ?? 0} icon={AlertTriangle} tone="error" />
    </div>
  )
}

export function AuthorityDashboard() {
  const { t, time } = useLang()
  const user = useMe().user!
  const [at, setAt] = useState('')
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const late = useLate(search)
  const { data, error, refetch } = useGet<ComplaintPage>('/complaints?' + new URLSearchParams({ status: at, page: String(page), search: late }), { keep: true, refetchInterval: 60_000 })
  const n = data?.counts ?? {}
  usePage(t('Authority Dashboard'))
  return (
    <Page>
      <Heading title={t('Authority Dashboard')} text={t('Manage complaints assigned to {department}', { department: user.department ? t(CATEGORY[user.department]) : '' })} />
      <Counts n={n} label={t('Total Assigned')} />
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <h3 className="text-lg font-semibold text-gray-900">{t('Assigned Complaints')}</h3>
          <div className="flex space-x-1 bg-gray-100 p-1 rounded-lg overflow-x-auto max-w-full" role="tablist">
            {(['', ...STATUSES] as const).map((s) => <button key={s} role="tab" aria-selected={at === s} onClick={() => { setAt(s); setPage(0) }} className={TABS + 'whitespace-nowrap ' + tab(at === s)}>{s ? t(STATUS[s]) : t('All')} ({s ? n[s] ?? 0 : Object.values(n).reduce((a, b) => a + b, 0)})</button>)}
          </div>
        </div>
        <div className="mb-6"><Input icon={Search} type="search" aria-label={t('Search')} placeholder={t('Search by subject, place or ID')} value={search} onValue={(v) => { setSearch(v); setPage(0) }} /></div>
        <Problem error={error} retry={refetch} />
        {!data && !error && <Loading />}
        {data?.total === 0 && <Empty icon={FileText} title={t('No complaints found')}><p className="text-gray-600">{at || late ? t('Try another filter.') : t('No complaints have been assigned to your department yet.')}</p></Empty>}
        <div className="space-y-4">
          {data?.items.map((c) => {
            const last = data.latest[c.code], [label, status] = (last && EVENT[last.kind]) ?? ['', c.status], [Icon, look] = STATUS_LOOK[status]
            return (
              <div key={c.code} className="border border-gray-200 rounded-lg p-4 sm:p-6 hover:bg-gray-50 transition-colors duration-200">
                <div className="flex flex-col lg:flex-row items-start justify-between gap-4 mb-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2"><h4 className="text-lg font-medium text-gray-900 min-w-0 break-words">{c.subject}</h4><StatusBadge status={c.status} /><PriorityBadge priority={c.priority} /></div>
                    <p className="text-gray-600 mb-3 line-clamp-2">{c.description}</p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1"><Facts c={c} />{c.officer && <div className="flex items-center space-x-1 text-sm text-gray-500"><User className="w-4 h-4" /><span>{c.officer}</span></div>}</div>
                  </div>
                  <div className="flex items-center space-x-2">
                    {c.status !== 'closed' && <Link to={`/complaint/${c.code}?update=1`} className="btn-outline text-sm flex items-center"><MessageSquare className="w-4 h-4 mr-1" />{t('Update')}</Link>}
                    <Link to={`/complaint/${c.code}`} className="btn-primary text-sm">{t('View Details')}</Link>
                  </div>
                </div>
                {last && (
                  <div className="border-t border-gray-200 pt-3 flex items-start space-x-3">
                    <div className={`flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${look}`}><Icon className="w-3 h-3" /></div>
                    <div className="flex-1 min-w-0"><p className="text-sm text-gray-900 break-words">{t(label, { x: last.kind === 'transferred' ? t(CATEGORY[last.detail as Category]) : last.detail ?? '' })}{last.message && `: ${last.message}`}</p><p className="text-xs text-gray-500 mt-1">{time(last.createdAt)} · {last.person ?? t(ROLE[last.actor])}</p></div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {data && <Pager page={page} total={data.total} size={data.pageSize} onPage={setPage} />}
      </div>
    </Page>
  )
}

const BARS = { low: 'bg-success-600', medium: 'bg-warning-600', high: 'bg-error-600', urgent: 'bg-error-800' }
export const Bars = ({ rows, of }: { rows: [string, number, string][]; of: number }) => (
  <div className="space-y-3">
    {rows.map(([name, n, color]) => (
      <div key={name} className="flex items-center justify-between"><span className="text-sm text-gray-600">{name}</span><div className="flex items-center space-x-2"><div className="w-24 bg-gray-200 rounded-full h-2"><div className={`${color} h-2 rounded-full`} style={{ width: `${of ? (n / of) * 100 : 0}%` }} /></div><span className="text-sm font-medium text-gray-900 w-8 text-right">{n}</span></div></div>
    ))}
  </div>
)

const back = (days: string) => new Date(Date.now() - (Number(days) - 1) * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

export function AdminDashboard() {
  const { t, day } = useLang()
  const table = useLines()
  const [period, setPeriod] = useState('30')
  const [filter, setFilter] = useState(false)
  const [f, setF] = useState({ search: '', status: '', department: '' })
  const [page, setPage] = useState(0)
  const search = useLate(f.search)
  const report = useGet<Line[]>('/report?from=' + back(period), { keep: true })
  const { data, error, refetch } = useGet<ComplaintPage>('/complaints?' + new URLSearchParams({ ...f, search, page: String(page) }), { keep: true })
  const lines = report.data ?? []
  const n: Partial<Record<Status, number>> = {}
  for (const l of lines) n[l.status] = (n[l.status] ?? 0) + 1
  const set = (key: keyof typeof f) => (v: string) => { setF({ ...f, [key]: v }); setPage(0) }
  usePage(t('Admin Dashboard'))
  return (
    <Page>
      <Heading title={t('Admin Dashboard')} text={t('Monitor and manage all complaints across the system')}>
        <Select aria-label={t('Period')} value={period} onValue={setPeriod} options={[['7', t('Last 7 days')], ['30', t('Last 30 days')], ['90', t('Last 90 days')], ['365', t('Last year')]]} />
        <Button className="btn-outline" icon={Download} disabled={!lines.length} onClick={() => toCsv(table(t('Complaints'), lines))}>{t('Export')}</Button>
      </Heading>
      <Problem error={report.error} retry={report.refetch} />
      <Counts n={n} label={t('Total Complaints')} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('Complaints by Category')}</h3><Bars of={lines.length} rows={CATEGORIES.map((c) => [t(CATEGORY[c]), lines.filter((l) => l.category === c).length, 'bg-primary-600'])} /></div>
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('Complaints by Priority')}</h3><Bars of={lines.length} rows={(Object.keys(PRIORITIES) as (keyof typeof BARS)[]).map((p) => [t(PRIORITY[p]), lines.filter((l) => l.priority === p).length, BARS[p]])} /></div>
      </div>
      <div className="card mb-8">
        <div className="flex items-center justify-between mb-6"><h3 className="text-lg font-semibold text-gray-900">{t('Recent Complaints')}</h3><Button className="btn-outline" icon={Filter} aria-expanded={filter} onClick={() => setFilter(!filter)}>{t('Filter')}</Button></div>
        {filter && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <Input icon={Search} type="search" aria-label={t('Search')} placeholder={t('Search by subject, place or ID')} value={f.search} onValue={set('search')} />
            <Select aria-label={t('Status')} value={f.status} onValue={set('status')} options={[['', t('All Status')], ...STATUSES.map((s) => [s, t(STATUS[s])] as [string, string])]} />
            <Select aria-label={t('Department')} value={f.department} onValue={set('department')} options={[['', t('All Departments')], ...CATEGORIES.map((c) => [c, t(CATEGORY[c])] as [string, string])]} />
          </div>
        )}
        <Problem error={error} retry={refetch} />
        {data?.total === 0 ? <Empty icon={FileText} title={t('No complaints found')} /> : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50"><tr>{[t('Complaint'), t('Category'), t('Priority'), t('Status'), t('Submitted'), t('Actions')].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {data?.items.map((c) => (
                  <tr key={c.code} className="hover:bg-gray-50">
                    <td className="px-6 py-4 min-w-[14rem]"><div className="text-sm font-medium text-gray-900">{c.subject}</div><div className="text-sm text-gray-500">ID: {c.code}</div></td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">{t(CATEGORY[c.category])}</td><td className="px-6 py-4"><PriorityBadge priority={c.priority} /></td><td className="px-6 py-4"><StatusBadge status={c.status} /></td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{day(c.createdAt)}</td><td className="px-6 py-4 whitespace-nowrap text-sm font-medium"><Link to={`/complaint/${c.code}`} className="text-primary-600 hover:text-primary-900">{t('View')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && <Pager page={page} total={data.total} size={data.pageSize} onPage={setPage} />}
      </div>
      <UsersCard />
    </Page>
  )
}

type Person = { id: number; name: string; username: string; email: string; role: Role; department?: Category; active: boolean; createdAt: string }

/** The administrator decides who is an authority or an NGO. */
function UsersCard() {
  const { t } = useLang()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const late = useLate(search)
  const { data, error, refetch } = useGet<Paged<Person>>('/admin/users?' + new URLSearchParams({ search: late, page: String(page) }), { keep: true })
  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2"><UserCog className="w-5 h-5 text-primary-600" /><span>{t('User Management')}</span></h3>
        <div className="w-full sm:w-72"><Input icon={Search} type="search" aria-label={t('Search')} placeholder={t('Search by name or email')} value={search} onValue={(v) => { setSearch(v); setPage(0) }} /></div>
      </div>
      <Problem error={error} retry={refetch} />
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50"><tr>{[t('User'), t('Role'), t('Department'), t('Joined'), t('Account')].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody className="bg-white divide-y divide-gray-200">{data?.items.map((p) => <PersonRow key={`${p.id} ${p.role} ${p.department}`} p={p} />)}</tbody>
        </table>
      </div>
      {data && <Pager page={page} total={data.total} size={data.pageSize} onPage={setPage} />}
    </div>
  )
}

function PersonRow({ p }: { p: Person }) {
  const { t, day } = useLang()
  const me = useMe().user!
  const say = useToastError()
  const [role, setRole] = useState(p.role)
  const act = useAct((x: { role: Role; department?: string; active: boolean }) => api('/admin/users/' + p.id, 'PUT', x), () => { toast.success(t('Saved')) })
  const save = (role: Role, department?: string, active = p.active) => act.mutate({ role, department: role === 'officer' ? department : undefined, active }, { onError: (e) => { setRole(p.role); say(e) } })
  const own = p.id === me.id
  return (
    <tr>
      <td className="px-6 py-4"><div className="text-sm font-medium text-gray-900">{p.name}</div><div className="text-sm text-gray-500">{p.email} · @{p.username}</div></td>
      <td className="px-6 py-4 min-w-[11rem]"><Select aria-label={`${t('Role')}: ${p.name}`} disabled={own || act.isPending} value={role} onValue={(v) => { setRole(v as Role); if (v !== 'officer') save(v as Role) }} options={ROLES.map((r) => [r, t(ROLE[r])])} /></td>
      <td className="px-6 py-4 min-w-[12rem]">{role === 'officer' && <Select aria-label={`${t('Department')}: ${p.name}`} disabled={act.isPending} value={p.department ?? ''} onValue={(v) => save('officer', v)} options={[...(p.department ? [] : [['', t('Choose a department')] as [string, string]]), ...CATEGORIES.map((c) => [c, t(CATEGORY[c])] as [string, string])]} />}</td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{day(p.createdAt)}</td>
      <td className="px-6 py-4 whitespace-nowrap"><div className="flex items-center space-x-3"><Badge look={p.active ? 'bg-success-100 text-success-800' : 'bg-error-100 text-error-800'}>{p.active ? t('Active') : t('Switched off')}</Badge>{!own && <button disabled={act.isPending} onClick={() => save(p.role, p.department, !p.active)} className="text-sm font-medium text-primary-600 hover:text-primary-900">{p.active ? t('Switch off') : t('Switch on')}</button>}</div></td>
    </tr>
  )
}
