import { ArcElement, BarElement, CategoryScale, Chart, Filler, Legend, LinearScale, LineElement, PointElement, RadialLinearScale, Tooltip, type ChartOptions } from 'chart.js'
import { AlertTriangle, BarChart3, Calendar, CheckCircle, Clock, Download, FileText, Filter, Lightbulb, RefreshCw, Star, Table as TableIcon, UserPlus, Users } from 'lucide-react'
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Bar, Doughnut, Line as Lines, Radar } from 'react-chartjs-2'
import { Link } from 'react-router-dom'
import { CATEGORIES, PRIORITIES, ROLES, STATUSES, useGet, useMe, type Category, type Line, type Role, type Stats } from '../api'
import { toCsv, toExcel, toPdf, took, useLines, type Table } from '../export'
import { useLang } from '../i18n'
import { CATEGORY, PRIORITY, ROLE, STATUS } from '../labels'
import { Badge, Button, Empty, Heading, Input, Loading, Page, PriorityBadge, Problem, Select, Stat, StatusBadge, tab, TH, usePage, useToastError } from '../ui'
import { Bars } from './Staff'

Chart.register(CategoryScale, LinearScale, RadialLinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, Filler)
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily
// Drawn at once, so an export never catches a half-drawn chart
Chart.defaults.animation = false

const C = { primary: '#ea580c', secondary: '#0284c7', success: '#16a34a', warning: '#f59e0b', error: '#dc2626', purple: '#7c3aed' }
const TIP = { backgroundColor: 'rgba(0, 0, 0, 0.8)', cornerRadius: 8, padding: 12 }
const KEY = { usePointStyle: true, padding: 20, font: { size: 12 } }
const options: ChartOptions<'line' | 'bar'> = {
  responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'top', labels: KEY }, tooltip: TIP },
  scales: { x: { grid: { display: false }, ticks: { font: { size: 11 } } }, y: { beginAtZero: true, grid: { color: 'rgba(0, 0, 0, 0.1)' }, ticks: { precision: 0, font: { size: 11 } } } },
}
const curve = (label: string, data: (number | null)[], color: string, more = {}) => ({ label, data, borderColor: color, backgroundColor: color + '20', fill: true, cubicInterpolationMode: 'monotone' as const, ...more })
const bar = (label: string, data: number[], color: string) => ({ label, data, backgroundColor: color + '80', borderColor: color, borderWidth: 1 })

const DAY = 86_400_000
const PERIODS = { week: 7, month: 30, quarter: 91, year: 365 }
type Period = keyof typeof PERIODS
const mean = (n: number[]) => (n.length ? n.reduce((a, b) => a + b, 0) / n.length : undefined)
const isOpen = (l: Line) => l.status !== 'resolved' && l.status !== 'closed'
const ym = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const months = (n: number) => { const now = new Date(); return Array.from({ length: n }, (_, i) => ym(new Date(now.getFullYear(), now.getMonth() - n + 1 + i, 1))) }

function Exporter({ table, chart }: { table: Table; chart?: RefObject<HTMLDivElement | null> }) {
  const { t, long } = useLang()
  const say = useToastError()
  const [busy, setBusy] = useState('')
  const made = t('Generated on {date}', { date: long(new Date().toISOString()) })
  const run = (kind: string, make: () => unknown) => async () => { setBusy(kind); try { await make() } catch (e) { say(e) } finally { setBusy('') } }
  const kinds = [['PDF', FileText, () => toPdf(table, made, chart?.current)], ['Excel', TableIcon, () => toExcel(table, made)], ['CSV', Download, () => toCsv(table)]] as const
  return (
    <div className="flex items-center gap-2">
      {kinds.map(([name, Icon, make]) => <button key={name} disabled={!!busy || !table.rows.length} onClick={run(name, make)} title={t('Export as {kind}', { kind: name })} aria-label={`${t('Export as {kind}', { kind: name })}: ${table.title}`} className="btn-outline flex items-center space-x-2 text-sm px-3 disabled:opacity-50"><Icon className={`w-4 h-4 ${busy === name ? 'animate-pulse' : ''}`} /><span className="hidden sm:inline">{name}</span></button>)}
    </div>
  )
}

function ChartCard({ title, table, children }: { title: string; table: Table; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div className="card min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><h3 className="text-lg font-semibold text-gray-900">{title}</h3><Exporter table={table} chart={ref} /></div>
      <div ref={ref} className="h-80 relative" role="img" aria-label={title}>{children}</div>
    </div>
  )
}

const Grid = ({ head, rows }: { head: string[]; rows: ReactNode[][] }) => (
  <div className="overflow-x-auto">
    <table className="min-w-full divide-y divide-gray-200">
      <thead className="bg-gray-50"><tr>{head.map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
      <tbody className="bg-white divide-y divide-gray-200">{rows.map((r, i) => <tr key={i} className="hover:bg-gray-50">{r.map((c, j) => <td key={j} className={`px-6 py-4 text-sm ${j ? 'text-gray-500' : 'font-medium text-gray-900'}`}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
)

const BIG = { primary: ['from-primary-500 to-primary-600', 'text-primary-100'], success: ['from-success-500 to-success-600', 'text-success-100'], warning: ['from-warning-500 to-warning-600', 'text-warning-100'], secondary: ['from-secondary-500 to-secondary-600', 'text-secondary-100'] }
const Big = ({ tone, label, value, note, icon: Icon }: { tone: keyof typeof BIG; label: string; value: string; note: string; icon: typeof Star }) => (
  <div className={`card bg-gradient-to-br text-white ${BIG[tone][0]}`}><div className="flex items-center justify-between"><div className="min-w-0"><p className={`text-sm font-medium ${BIG[tone][1]}`}>{label}</p><p className="text-3xl font-bold">{value}</p><p className={`text-xs mt-1 ${BIG[tone][1]}`}>{note}</p></div><Icon className={`w-10 h-10 flex-shrink-0 ${BIG[tone][1]}`} /></div></div>
)

export default function Reports() {
  const { t } = useLang()
  const user = useMe().user!
  const table = useLines()
  const [at, setAt] = useState('dashboard')
  const [period, setPeriod] = useState<Period>('month')
  const { data, error, refetch } = useGet<Line[]>('/report')
  usePage(t('Reports'))
  const since = Date.now() - PERIODS[period] * DAY
  const lines = data?.filter((l) => new Date(l.createdAt).getTime() >= since)
  const tabs = [
    ['dashboard', t('Executive Dashboard'), BarChart3], ['predictive', t('Predictive Analytics'), Lightbulb], ['escalation', t('Escalation Analysis'), AlertTriangle], ['complaints', t('Detailed Complaints'), FileText],
    ['feedback', t('Satisfaction Analysis'), Star], ...(user.role === 'admin' ? [['users', t('User Analytics'), Users] as const] : []),
  ] as const
  return (
    <Page>
      <Heading title={t('Advanced Reports & Analytics')} text={user.department ? t('Insights into the complaints of {department}', { department: t(CATEGORY[user.department]) }) : t('Comprehensive insights and data visualization for the SULABH system')}>
        <Select aria-label={t('Period')} value={period} onValue={(v) => setPeriod(v as Period)} options={[['week', t('Last 7 days')], ['month', t('Last 30 days')], ['quarter', t('Last 90 days')], ['year', t('Last year')]]} />
        <Exporter table={table(t('Complaints'), lines ?? [])} />
      </Heading>
      <div className="mb-8 flex space-x-1 bg-gray-100 p-1 rounded-lg overflow-x-auto" role="tablist">
        {tabs.map(([id, name, Icon]) => <button key={id} role="tab" aria-selected={at === id} onClick={() => setAt(id)} className={`flex items-center space-x-2 px-4 py-2 text-sm font-medium rounded-md whitespace-nowrap transition-colors duration-200 ${tab(at === id)}`}><Icon className="w-4 h-4" /><span>{name}</span></button>)}
      </div>
      <Problem error={error} retry={refetch} />
      {!lines || !data ? !error && <Loading /> : at === 'dashboard' ? <Dashboard lines={lines} all={data} period={period} /> : at === 'escalation' ? <Escalation lines={lines} /> : at === 'feedback' ? <Satisfaction lines={lines} /> : at === 'users' ? <People days={PERIODS[period]} /> : <Detailed predict={at === 'predictive'} />}
    </Page>
  )
}

const byDepartment = (lines: Line[]) => CATEGORIES.map((d) => {
  const own = lines.filter((l) => l.department === d), done = own.filter((l) => l.resolvedAt)
  return { d, total: own.length, resolved: done.length, open: own.filter(isOpen).length, days: mean(done.map((l) => took(l)!)), rating: mean(own.flatMap((l) => l.rating ?? [])), rated: own.filter((l) => l.rating).length }
}).filter((x) => x.total)

/** Splits the period into days, weeks or months. */
function useSteps(period: Period) {
  const { short, month } = useLang()
  if (period === 'year') return months(12).map((m) => ({ name: month(m), has: (iso: string) => ym(new Date(iso)) === m }))
  const size = { week: 1, month: 3, quarter: 7 }[period], end = new Date().setHours(24, 0, 0, 0), n = Math.ceil(PERIODS[period] / size)
  return Array.from({ length: n }, (_, i) => { const to = end - (n - 1 - i) * size * DAY, from = to - size * DAY; return { name: short(new Date(from)), has: (iso: string) => { const x = new Date(iso).getTime(); return x >= from && x < to } } })
}

function Dashboard({ lines, all, period }: { lines: Line[]; all: Line[]; period: Period }) {
  const { t, num } = useLang()
  const user = useMe().user!
  const { data: stats } = useGet<Stats>('/stats?days=' + PERIODS[period])
  const steps = useSteps(period)
  const trend = steps.map((s) => ({ name: s.name, submitted: all.filter((l) => s.has(l.createdAt)).length, resolved: all.filter((l) => l.resolvedAt && s.has(l.resolvedAt)).length, pending: all.filter((l) => s.has(l.createdAt) && isOpen(l)).length }))
  const kinds = CATEGORIES.map((c) => [t(CATEGORY[c]), lines.filter((l) => l.category === c).length] as [string, number]).filter(([, n]) => n)
  const done = lines.filter((l) => l.resolvedAt), days = mean(done.map((l) => took(l)!)), score = mean(lines.flatMap((l) => l.rating ?? []))
  const parts = byDepartment(lines), name = (d: Category) => t(CATEGORY[d]), some = (n: number | undefined) => (n === undefined ? '–' : num(n))
  const metrics: Table = { title: t('Detailed Department Metrics'), columns: [t('Department'), t('Total Assigned'), t('Resolved'), t('Pending'), t('Resolution Rate'), t('Avg. Resolution Time'), t('Satisfaction Score')],
    rows: parts.map((p) => [name(p.d), p.total, p.resolved, p.open, Math.round((p.resolved / p.total) * 100) + '%', p.days === undefined ? '' : t('{n} days', { n: num(p.days) }), p.rating === undefined ? '' : num(p.rating)]) }
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Big tone="primary" icon={FileText} label={t('Total Complaints')} value={num(lines.length)} note={t('{n}% resolution rate', { n: lines.length ? num((done.length / lines.length) * 100) : 0 })} />
        <Big tone="success" icon={Clock} label={t('Avg. Resolution')} value={some(days)} note={t('days to resolve')} />
        <Big tone="warning" icon={Star} label={t('Satisfaction')} value={some(score)} note={t('out of 5')} />
        <Big tone="secondary" icon={Users} label={t('Active Users')} value={stats ? num(stats.users) : '…'} note={t('+{n} in this period', { n: stats?.newUsers ?? 0 })} />
      </div>
      {!lines.length && <div className="card"><Empty icon={FileText} title={t('No complaints in this period')} /></div>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <ChartCard title={t('Complaint Trends')} table={{ title: t('Complaint Trends'), columns: [t('Period'), t('Submitted'), t('Resolved'), t('Pending')], rows: trend.map((s) => [s.name, s.submitted, s.resolved, s.pending]) }}>
          <Lines options={options as ChartOptions<'line'>} data={{ labels: steps.map((s) => s.name), datasets: [curve(t('Submitted'), trend.map((s) => s.submitted), C.primary), curve(t('Resolved'), trend.map((s) => s.resolved), C.success), curve(t('Pending'), trend.map((s) => s.pending), C.warning)] }} />
        </ChartCard>
        {kinds.length > 0 && (
          <ChartCard title={t('Category Distribution')} table={{ title: t('Complaints by Category'), columns: [t('Category'), t('Count')], rows: kinds }}>
            <Doughnut options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: innerWidth < 640 ? 'bottom' : 'right', labels: KEY }, tooltip: TIP } }}
              data={{ labels: kinds.map(([k, n]) => `${k}: ${n} (${Math.round((n / lines.length) * 100)}%)`), datasets: [{ data: kinds.map(([, n]) => n), backgroundColor: Object.values(C), borderWidth: 2, borderColor: '#fff' }] }} />
          </ChartCard>
        )}
      </div>
      {user.role === 'admin' && parts.length > 0 && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <ChartCard title={t('Department Performance')} table={{ ...metrics, title: t('Department Performance') }}>
              <Bar options={options as ChartOptions<'bar'>} data={{ labels: parts.map((p) => name(p.d)), datasets: [bar(t('Total Assigned'), parts.map((p) => p.total), C.primary), bar(t('Resolved'), parts.map((p) => p.resolved), C.success), bar(t('Pending'), parts.map((p) => p.open), C.warning)] }} />
            </ChartCard>
            <Radars lines={lines} />
          </div>
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><h3 className="text-lg font-semibold text-gray-900">{metrics.title}</h3><Exporter table={metrics} /></div>
            <Grid head={metrics.columns} rows={parts.map((p) => {
              const rate = (p.resolved / p.total) * 100
              return [name(p.d), p.total, <Badge key="r" look="bg-success-100 text-success-800">{p.resolved}</Badge>, <Badge key="o" look="bg-warning-100 text-warning-800">{p.open}</Badge>,
                <div key="x" className="flex items-center"><div className="w-16 bg-gray-200 rounded-full h-2 mr-2"><div className={`h-2 rounded-full ${rate >= 80 ? 'bg-success-600' : rate >= 60 ? 'bg-warning-600' : 'bg-error-600'}`} style={{ width: rate + '%' }} /></div><span className="text-xs font-medium">{Math.round(rate)}%</span></div>,
                p.days === undefined ? '–' : <Badge key="d" look={p.days <= 3 ? 'bg-success-100 text-success-800' : p.days <= 7 ? 'bg-warning-100 text-warning-800' : 'bg-error-100 text-error-800'}>{t('{n} days', { n: num(p.days) })}</Badge>,
                <div key="s" className="flex items-center"><Star className="w-4 h-4 text-warning-400 mr-1" /><span className="font-medium">{some(p.rating)}/5</span></div>]
            })} />
          </div>
        </>
      )}
    </div>
  )
}

function Radars({ lines }: { lines: Line[] }) {
  const { t, num } = useLang()
  const parts = byDepartment(lines).filter((p) => p.rated), title = t('Satisfaction by Department')
  const data = { labels: parts.map((p) => t(CATEGORY[p.d])), datasets: [{ label: t('Satisfaction Score'), data: parts.map((p) => p.rating!), backgroundColor: C.primary + (parts.length < 3 ? '80' : '20'), borderColor: C.primary, borderWidth: 2, pointBackgroundColor: C.primary, pointBorderColor: '#fff' }] }
  return (
    <ChartCard title={title} table={{ title, columns: [t('Department'), t('Satisfaction Score'), t('Ratings')], rows: parts.map((p) => [t(CATEGORY[p.d]), num(p.rating!), p.rated]) }}>
      {!parts.length ? <Empty icon={Star} title={t('No ratings yet')} />
        // A radar needs three corners
        : parts.length < 3 ? <Bar data={data} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: TIP }, scales: { y: { min: 0, max: 5 } } }} />
          : <Radar data={data} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: TIP }, scales: { r: { min: 0, max: 5, ticks: { stepSize: 1 } } } }} />}
    </ChartCard>
  )
}

function Escalation({ lines }: { lines: Line[] }) {
  const { t, num, day } = useLang()
  const table = useLines()
  const now = Date.now(), over = (l: Line) => isOpen(l) && new Date(l.dueAt).getTime() < now
  const hot = lines.filter((l) => l.status === 'escalated' || over(l)).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  const late = lines.filter((l) => l.resolvedAt && l.resolvedAt > l.dueAt).length, title = t('Escalated and Overdue Complaints')
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Stat label={t('Escalated')} value={lines.filter((l) => l.status === 'escalated').length} icon={AlertTriangle} tone="error" />
        <Stat label={t('Overdue')} value={lines.filter(over).length} icon={Clock} tone="warning" />
        <Stat label={t('Resolved late')} value={late} icon={CheckCircle} tone="secondary" />
        <Stat label={t('Escalation Rate')} value={lines.length ? Math.round((hot.length / lines.length) * 100) + '%' : '–'} icon={BarChart3} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('By Department')}</h3><Bars of={hot.length} rows={CATEGORIES.map((c) => [t(CATEGORY[c]), hot.filter((l) => l.department === c).length, 'bg-error-600'])} /></div>
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('By Priority')}</h3><Bars of={hot.length} rows={(Object.keys(PRIORITIES) as (keyof typeof PRIORITIES)[]).map((p) => [t(PRIORITY[p]), hot.filter((l) => l.priority === p).length, 'bg-error-600'])} /></div>
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><h3 className="text-lg font-semibold text-gray-900">{title} ({hot.length})</h3><Exporter table={table(title, hot)} /></div>
        {!hot.length ? <Empty icon={CheckCircle} title={t('Nothing is overdue')} /> : <Grid head={[t('Complaint'), t('Department'), t('Priority'), t('Status'), t('Due'), t('Days late')]} rows={hot.slice(0, 50).map((l) => [<Subject key="s" l={l} />, t(CATEGORY[l.department]), <PriorityBadge key="p" priority={l.priority} />, <StatusBadge key="t" status={l.status} />, day(l.dueAt), num(Math.max(0, Math.round((now - new Date(l.dueAt).getTime()) / DAY)))])} />}
      </div>
    </div>
  )
}

const Subject = ({ l }: { l: Line }) => <div className="min-w-[12rem]"><Link to={`/complaint/${l.code}`} className="text-gray-900 hover:text-primary-600">{l.subject}</Link><div className="text-gray-500 font-normal">ID: {l.code}</div></div>

function Satisfaction({ lines }: { lines: Line[] }) {
  const { t, num } = useLang()
  const rated = lines.filter((l) => l.rating), score = mean(rated.map((l) => l.rating!)), said = rated.filter((l) => l.feedback), done = lines.filter((l) => l.resolvedAt).length, title = t('Feedback from Citizens')
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Stat label={t('Average Rating')} value={score === undefined ? '–' : `${num(score)}/5`} icon={Star} tone="warning" />
        <Stat label={t('Ratings')} value={rated.length} icon={FileText} />
        <Stat label={t('Resolved complaints with a rating')} value={done ? Math.round((rated.length / done) * 100) + '%' : '–'} icon={CheckCircle} tone="success" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('Rating Distribution')}</h3><Bars of={rated.length} rows={[5, 4, 3, 2, 1].map((n) => ['★'.repeat(n) + '☆'.repeat(5 - n), rated.filter((l) => l.rating === n).length, 'bg-warning-500'])} /></div>
        <Radars lines={lines} />
      </div>
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><h3 className="text-lg font-semibold text-gray-900">{title}</h3><Exporter table={{ title, columns: [t('Complaint ID'), t('Subject'), t('Department'), t('Rating'), t('Comment')], rows: rated.map((l) => [l.code, l.subject, t(CATEGORY[l.department]), l.rating!, l.feedback ?? '']) }} /></div>
        {!said.length ? <Empty icon={Star} title={t('No comments yet')} /> : <div className="space-y-4">{said.slice(0, 50).map((l) => <div key={l.code} className="border border-gray-200 rounded-lg p-4"><div className="flex flex-wrap items-center justify-between gap-2 mb-2"><Subject l={l} /><span className="flex">{[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${n <= l.rating! ? 'text-warning-400 fill-current' : 'text-gray-300'}`} />)}</span></div><p className="text-gray-700 whitespace-pre-line">{l.feedback}</p></div>)}</div>}
      </div>
    </div>
  )
}

function People({ days }: { days: number }) {
  const { t, month } = useLang()
  const { data, error, refetch } = useGet<{ roles: Partial<Record<Role, number>>; months: { month: string; people: number }[]; active: number; reporters: number }>('/admin/activity')
  const { data: stats } = useGet<Stats>('/stats?days=' + days)
  if (!data) return error ? <Problem error={error} retry={refetch} /> : <Loading />
  const total = Object.values(data.roles).reduce((a, b) => a + b, 0), title = t('New Users per Month')
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <Stat label={t('Total Users')} value={total} icon={Users} /><Stat label={t('New in this period')} value={stats?.newUsers ?? '…'} icon={UserPlus} tone="success" />
        <Stat label={t('Signed in now')} value={data.active} icon={Clock} tone="secondary" /><Stat label={t('Users with complaints')} value={data.reporters} icon={FileText} tone="warning" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card"><h3 className="text-lg font-semibold text-gray-900 mb-4">{t('Users by Role')}</h3><Bars of={total} rows={ROLES.map((r) => [t(ROLE[r]), data.roles[r] ?? 0, 'bg-secondary-600'])} /></div>
        <ChartCard title={title} table={{ title, columns: [t('Month'), t('New Users')], rows: data.months.map((m) => [month(m.month), m.people]) }}><Bar options={{ ...options, plugins: { legend: { display: false }, tooltip: TIP } } as ChartOptions<'bar'>} data={{ labels: data.months.map((m) => month(m.month)), datasets: [bar(t('New Users'), data.months.map((m) => m.people), C.secondary)] }} /></ChartCard>
      </div>
    </div>
  )
}

const NONE = { from: '', to: '', category: '', department: '', status: '', priority: '' }

/** The filters belong to the list of complaints and to the prediction. */
function Detailed({ predict }: { predict: boolean }) {
  const { t, num, day } = useLang()
  const user = useMe().user!
  const table = useLines()
  const [f, setF] = useState(NONE)
  const [used, setUsed] = useState(NONE)
  const { data, error, refetch, isFetching } = useGet<Line[]>('/report?' + new URLSearchParams(used), { keep: true })
  const set = (key: keyof typeof f) => (v: string) => setF({ ...f, [key]: v })
  const pick = <T extends string>(all: string, list: readonly T[], names: Record<T, string>) => [['', all], ...list.map((x) => [x, t(names[x])])] as [string, string][]
  const title = t('Detailed Complaint Report')
  return (
    <div className="space-y-6">
      <form className="card" onSubmit={(e) => { e.preventDefault(); setUsed(f) }}>
        <div className="flex items-center space-x-2 mb-4"><Filter className="w-5 h-5 text-gray-600" /><h3 className="text-lg font-semibold text-gray-900">{t('Report Filters')}</h3></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {!predict && <><Input label={t('Start Date')} type="date" icon={Calendar} value={f.from} onValue={set('from')} /><Input label={t('End Date')} type="date" icon={Calendar} value={f.to} onValue={set('to')} /></>}
          <Select label={t('Category')} value={f.category} onValue={set('category')} options={pick(t('All Categories'), CATEGORIES, CATEGORY)} />
          {user.role === 'admin' && <Select label={t('Department')} value={f.department} onValue={set('department')} options={pick(t('All Departments'), CATEGORIES, CATEGORY)} />}
          {!predict && <Select label={t('Status')} value={f.status} onValue={set('status')} options={pick(t('All Status'), STATUSES, STATUS)} />}
          <Select label={t('Priority')} value={f.priority} onValue={set('priority')} options={pick(t('All Priorities'), Object.keys(PRIORITIES) as (keyof typeof PRIORITIES)[], PRIORITY)} />
        </div>
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-gray-200"><Button className="btn-outline" icon={RefreshCw} onClick={() => { setF(NONE); setUsed(NONE) }}>{t('Reset Filters')}</Button><Button type="submit" icon={Filter} busy={isFetching}>{t('Apply Filters')}</Button></div>
      </form>
      <Problem error={error} retry={refetch} />
      {!data ? !error && <Loading /> : predict ? <Prediction lines={data} /> : (
        <div className="card">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6"><h3 className="text-lg font-semibold text-gray-900">{title} ({t('{n} records', { n: data.length })})</h3><Exporter table={table(title, data)} /></div>
          {!data.length ? <Empty icon={FileText} title={t('No complaints found matching the selected filters.')} /> : (
            <Grid head={[t('Complaint Details'), t('Category & Priority'), t('Status'), t('Timeline'), t('Department')]} rows={data.slice(0, 50).map((l) => [
              <Subject key="s" l={l} />, <div key="c" className="space-y-1"><div><Badge look="bg-secondary-100 text-secondary-800">{t(CATEGORY[l.category])}</Badge></div><div><PriorityBadge priority={l.priority} /></div></div>, <StatusBadge key="t" status={l.status} />,
              <div key="d" className="whitespace-nowrap"><div>{t('Submitted')}: {day(l.createdAt)}</div>{took(l) !== undefined && <div className="text-xs text-gray-500">{t('Resolved in {n} days', { n: num(took(l)!) })}</div>}</div>, t(CATEGORY[l.department]),
            ])} />
          )}
          {data.length > 50 && <p className="text-sm text-gray-600 pt-4">{t('The first 50 are shown. The export contains all of them.')}</p>}
        </div>
      )}
    </div>
  )
}

/** A straight line through the finished months, carried on for three more. */
export function forecast(values: number[], ahead: number) {
  const n = values.length, x = (n - 1) / 2, y = values.reduce((a, b) => a + b, 0) / n
  const slope = values.reduce((s, v, i) => s + (i - x) * (v - y), 0) / values.reduce((s, _, i) => s + (i - x) ** 2, 0)
  return Array.from({ length: ahead }, (_, i) => Math.max(0, Math.round(y + slope * (n + i - x))))
}

function Prediction({ lines }: { lines: Line[] }) {
  const { t, month } = useLang()
  const past = months(13).slice(0, 12), of = (m: string, iso?: string) => !!iso && ym(new Date(iso)) === m
  // Starts with the first month that has a complaint, and leaves out the current month because it is not over yet
  const known = past.slice(Math.max(0, past.findIndex((m) => lines.some((l) => of(m, l.createdAt))))).map((m) => ({ m, total: lines.filter((l) => of(m, l.createdAt)).length, resolved: lines.filter((l) => of(m, l.resolvedAt)).length }))
  const enough = known.length >= 3 && known.some((k) => k.total), title = t('Complaint Volume Prediction (Next 3 Months)')
  const total = enough ? forecast(known.map((k) => k.total), 3) : [], resolved = enough ? forecast(known.map((k) => k.resolved), 3) : []
  const now = new Date(), next = total.map((n, i) => ({ m: ym(new Date(now.getFullYear(), now.getMonth() + i, 1)), total: n, resolved: Math.min(n, resolved[i]!) }))
  const last = known.at(-1), end = next.at(-1), gap = known.map(() => null), names = [...known, ...next].map((k) => month(k.m)), dash = { borderDash: [6, 5], fill: false }
  const table: Table = { title, columns: [t('Period'), t('Total Complaints'), t('Resolved'), t('Predicted')], rows: [...known.map((k) => [month(k.m), k.total, k.resolved, t('No')]), ...next.map((k) => [month(k.m), k.total, k.resolved, t('Yes')])] }
  return (
    <>
      {!enough || !end || !last ? <div className="card"><h3 className="text-lg font-semibold text-gray-900">{title}</h3><Empty icon={Lightbulb} title={t('Not enough data yet')}><p className="text-gray-600">{t('A prediction needs complaints from at least three finished months.')}</p></Empty></div> : (
        <>
          <div className="p-4 bg-primary-50 border border-primary-200 rounded-lg flex items-start space-x-3"><Lightbulb className="w-5 h-5 text-primary-600 mt-0.5 flex-shrink-0" /><div><h4 className="font-medium text-primary-900">{t('Predictive Insights')}</h4><p className="text-sm text-primary-700">{t('If the trend goes on, there will be about {n} complaints in {month}, and about {r} will be resolved.', { n: end.total, month: month(end.m), r: end.resolved })} {end.total > last.total ? t('That is more than last month.') : end.total < last.total ? t('That is less than last month.') : t('That is as many as last month.')}</p></div></div>
          <ChartCard title={title} table={table}>
            <Lines options={options as ChartOptions<'line'>} data={{ labels: names, datasets: [
              curve(t('Submitted'), known.map((k) => k.total), C.primary), curve(t('Resolved'), known.map((k) => k.resolved), C.success),
              curve(`${t('Submitted')} (${t('Predicted')})`, [...gap.slice(1), last.total, ...next.map((k) => k.total)], C.primary, dash), curve(`${t('Resolved')} (${t('Predicted')})`, [...gap.slice(1), last.resolved, ...next.map((k) => k.resolved)], C.success, dash),
            ] }} />
          </ChartCard>
          <div className="card"><h4 className="font-medium text-gray-900 mb-3">{t('Prediction Details')}</h4><Grid head={[t('Period'), t('Predicted Complaints'), t('Predicted Resolutions'), t('Predicted Pending')]} rows={next.map((k) => [`${month(k.m)} (${t('Predicted')})`, k.total, k.resolved, k.total - k.resolved])} /></div>
        </>
      )}
      <div className="card">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('About Predictive Analytics')}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-gray-700">
          {[[t('Methodology'), t('Linear regression: a straight line is laid through the numbers of the last finished months, up to twelve, and carried on.')], [t('Accuracy'), t('It is a rough estimate. It knows nothing about festivals, the monsoon or other events, and few complaints make it less certain.')], [t('Applications'), t('Use these predictions for resource planning, staffing decisions, and proactive issue management.')]].map(([a, b]) => <div key={a} className="p-4 bg-gray-50 rounded-lg"><h4 className="font-medium text-gray-900 mb-2">{a}</h4><p className="text-sm">{b}</p></div>)}
        </div>
      </div>
    </>
  )
}
