import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CATEGORIES, useGet, useMe, type Complaint, type Page, type Status } from '../api'
import { useLang } from '../i18n'
import { Loading, Problem, StatusTag, usePage } from '../ui'

const FILTERS = ['', 'open', 'escalated', 'resolved', 'closed'] as const

export function Pager({ page, total, size, go }: { page: number; total: number; size: number; go: (p: number) => void }) {
  const { t, num } = useLang()
  const last = Math.ceil(total / size) - 1
  if (last < 1) return null
  return (
    <div className="pager">
      <button className="button" disabled={page === 0} onClick={() => go(page - 1)}>{t('back')}</button>
      <span>{num(page + 1)} / {num(last + 1)}</span>
      <button className="button" disabled={page >= last} onClick={() => go(page + 1)}>{t('next')}</button>
    </div>
  )
}

/** Keeps the search in the address, so going back finds the same list. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const set = (changes: Record<string, string>) => setParams((now) => {
    const next = new URLSearchParams(now)
    next.delete('page')
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k)
    return next
  }, { replace: true })
  return { params, set, page: Math.max(0, Number(params.get('page')) || 0) }
}

export function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useLang()
  const [text, setText] = useState(value)
  useEffect(() => {
    if (text === value) return
    const wait = setTimeout(() => onChange(text), 300)
    return () => clearTimeout(wait)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return <input type="search" aria-label={t('search')} placeholder={t('search')} value={text} maxLength={100} onChange={(e) => setText(e.target.value)} />
}

export function ComplaintList() {
  const { t, day, num } = useLang()
  const { user } = useMe()
  const { params, set, page } = useFilters()
  const staff = user!.role === 'officer' || user!.role === 'admin'
  const mine = !staff || params.has('mine')
  const status = params.get('status') ?? '', department = params.get('department') ?? '', search = params.get('search') ?? ''
  const query = new URLSearchParams({ status, department, search, page: String(page), mine: String(mine) })
  const q = useGet<Page<Complaint> & { counts: Partial<Record<Status, number>> }>('/complaints?' + query, { keep: true, refetchInterval: 60_000 })
  const n = (s: Status) => q.data?.counts[s] ?? 0
  const counts = { '': n('pending') + n('inProgress') + n('escalated') + n('resolved') + n('closed'), open: n('pending') + n('inProgress') + n('escalated'), escalated: n('escalated'), resolved: n('resolved'), closed: n('closed') }
  usePage(t(staff ? 'complaints' : 'myComplaints'))
  return (
    <div className="page">
      <div className="head">
        <h1>{staff ? t('complaints') : t('myComplaints')}{user!.role === 'officer' && <small>{t(user!.department!)}</small>}</h1>
        <Link className="button yellow" to="/report">{t('reportProblem')}</Link>
      </div>
      {staff && (
        <div className="tabs">
          <button aria-pressed={!mine} onClick={() => set({ mine: '' })}>{t('complaints')}</button><button aria-pressed={mine} onClick={() => set({ mine: '1', department: '' })}>{t('myComplaints')}</button>
        </div>
      )}
      <div className="filters">
        <div className="chips">{FILTERS.map((s) => <button key={s} aria-pressed={status === s} onClick={() => set({ status: s })}>{t(s || 'all')} <span>{num(counts[s])}</span></button>)}</div>
        {user!.role === 'admin' && !mine && (
          <select aria-label={t('department')} value={department} onChange={(e) => set({ department: e.target.value })}>
            <option value="">{t('department')}: {t('all')}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
          </select>
        )}
        <Search value={search} onChange={(v) => set({ search: v })} />
        {staff && !mine && <a className="button" href={'/api/complaints.csv?' + new URLSearchParams({ status, department, search })}><Download size={18} /> {t('download')}</a>}
      </div>
      <Problem error={q.error} retry={q.refetch} />
      {q.isPending && <Loading />}
      {q.data && !q.data.items.length && <div className="empty"><h2>{t('noComplaints')}</h2>{!staff && !status && !search && <p>{t('noComplaintsText')}</p>}</div>}
      <ul className="list">
        {q.data?.items.map((c) => (
          <li key={c.id}><Link to={'/complaints/' + c.code}>
            <div><strong>{c.subject}</strong><span>{c.location}</span></div>
            <div className="meta">
              <StatusTag status={c.status} />
              <span className={c.status === 'escalated' ? 'wrong' : ''}>{c.status === 'resolved' || c.status === 'closed' ? `${t('submitted')}: ${day(c.createdAt)}` : `${t('due')}: ${day(c.dueAt)}`}</span>
              {user!.role !== 'officer' && <span>{t(c.department)}</span>}
            </div>
          </Link></li>
        ))}
      </ul>
      {q.data && <Pager page={page} total={q.data.total} size={q.data.pageSize} go={(p) => { set({ page: p ? String(p) : '' }); scrollTo(0, 0) }} />}
    </div>
  )
}
