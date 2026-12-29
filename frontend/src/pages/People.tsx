import { useState } from 'react'
import { api, CATEGORIES, ROLES, useAct, useGet, useMe, type Category, type Page, type Role } from '../api'
import { useLang } from '../i18n'
import { Button, Loading, Problem, usePage } from '../ui'
import { Pager, Search, useFilters } from './ComplaintList'

type Person = { id: number; name: string; email: string; role: Role; department?: Category; active: boolean; createdAt: string }

export function People() {
  const { t } = useLang()
  const { params, set, page } = useFilters()
  const search = params.get('search') ?? ''
  const q = useGet<Page<Person>>('/admin/users?' + new URLSearchParams({ search, page: String(page) }), { keep: true })
  usePage(t('people'))
  return (
    <div className="page">
      <h1>{t('people')}</h1>
      <div className="filters"><Search value={search} onChange={(v) => set({ search: v })} /></div>
      <Problem error={q.error} retry={q.refetch} />
      {q.isPending && <Loading />}
      {q.data?.total === 0 && <div className="empty"><h2>{t('errNotFound')}</h2></div>}
      <ul className="people">{q.data?.items.map((p) => <Row key={`${p.id} ${p.role} ${p.department} ${p.active}`} p={p} />)}</ul>
      {q.data && <Pager page={page} total={q.data.total} size={q.data.pageSize} go={(n) => set({ page: n ? String(n) : '' })} />}
    </div>
  )
}

function Row({ p }: { p: Person }) {
  const { t, day } = useLang()
  const { user } = useMe()
  const [f, setF] = useState({ role: p.role, department: p.department ?? '', active: p.active })
  const save = useAct(() => api('/admin/users/' + p.id, 'PUT', { ...f, department: f.role === 'officer' ? f.department : undefined }))
  const changed = f.role !== p.role || (f.role === 'officer' && f.department !== (p.department ?? '')) || f.active !== p.active
  const own = p.id === user!.id
  return (
    <li className={p.active ? '' : 'off'}>
      <div><strong>{p.name}</strong><span>{p.email}</span><small>{t('since')} {day(p.createdAt)}</small></div>
      <select aria-label={`${t('role')}: ${p.name}`} disabled={own} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r} value={r}>{t(r)}</option>)}</select>
      {f.role === 'officer' && <select aria-label={`${t('department')}: ${p.name}`} value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}><option value="">{t('department')}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>}
      <label className="check"><input type="checkbox" disabled={own} checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {t('accountActive')}</label>
      {changed && <Button kind="dark" busy={save.isPending} disabled={f.role === 'officer' && !f.department} onClick={() => save.mutate()}>{t('save')}</Button>}
      <Problem error={save.error} />
    </li>
  )
}
