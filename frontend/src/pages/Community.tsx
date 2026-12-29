import { ThumbsUp, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, CATEGORIES, useAct, useGet, useMe, type Campaign, type Comment, type Suggestion, type SuggestionStatus } from '../api'
import { useLang } from '../i18n'
import { Ask, Button, Field, Loading, Problem, useCheck, usePage } from '../ui'
import { Search, useFilters } from './ComplaintList'

const STATUSES: SuggestionStatus[] = ['active', 'review', 'implemented', 'rejected']

export function Suggestions() {
  const { t, num, day } = useLang()
  const { params, set } = useFilters()
  const sort = params.get('sort') ?? '', category = params.get('category') ?? '', search = params.get('search') ?? ''
  const q = useGet<Suggestion[]>('/suggestions?' + new URLSearchParams({ sort, category, search }), { keep: true })
  usePage(t('suggestions'))
  return (
    <div className="page">
      <div className="head"><h1>{t('suggestions')}</h1><Link className="button yellow" to="/suggest">{t('suggestTitle')}</Link></div>
      <p>{t('suggestionsText')}</p>
      <div className="filters">
        <div className="chips"><button aria-pressed={!sort} onClick={() => set({ sort: '' })}>{t('newest')}</button><button aria-pressed={sort === 'popular'} onClick={() => set({ sort: 'popular' })}>{t('popular')}</button></div>
        <select aria-label={t('category')} value={category} onChange={(e) => set({ category: e.target.value })}><option value="">{t('category')}: {t('all')}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
        <Search value={search} onChange={(v) => set({ search: v })} />
      </div>
      <Problem error={q.error} retry={q.refetch} />
      {q.isPending && <Loading />}
      {q.data?.length === 0 && <div className="empty"><h2>{t('noSuggestions')}</h2></div>}
      <ul className="list">
        {q.data?.map((s) => (
          <li key={s.id}><Link to={'/suggestions/' + s.id}>
            <div><strong>{s.title}</strong><span className="cut">{s.description}</span></div>
            <div className="meta"><span className={'mark ' + s.status}>{t(s.status)}</span><span><ThumbsUp size={15} aria-hidden="true" /> {t('supporters', { n: num(s.supports) })}</span><span>{day(s.createdAt)}</span></div>
          </Link></li>
        ))}
      </ul>
    </div>
  )
}

export function NewSuggestion() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ title: '', description: '', category: '' })
  const act = useAct(() => api<{ id: number }>('/suggestions', 'POST', f), ({ id }) => go('/suggestions/' + id, { replace: true }))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ category: [f.category, 1], title: [f.title, 5], description: [f.description, 20] })) act.mutate() }
  usePage(t('suggestTitle'))
  return (
    <div className="page form wider">
      <h1>{t('suggestTitle')}</h1>
      <form noValidate onSubmit={send}>
        <fieldset className="choices"><legend>{t('category')}</legend>
          {CATEGORIES.map((c) => <label key={c}><input type="radio" name="category" checked={f.category === c} aria-invalid={!!errors.category} onChange={() => setF({ ...f, category: c })} />{t(c)}</label>)}
          {errors.category && !f.category && <p className="wrong">{errors.category}</p>}
        </fieldset>
        <Field label={t('title')} max={120} speak value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} />
        <Field label={t('description')} max={4000} lines={6} speak value={f.description} onChange={(description) => setF({ ...f, description })} error={errors.description} />
        <Problem error={act.error} />
        <Button type="submit" kind="yellow big" busy={act.isPending}>{t('send')}</Button>
      </form>
    </div>
  )
}

export function SuggestionPage() {
  const { t, day, time, num } = useLang()
  const { id } = useParams()
  const { user } = useMe()
  const go = useNavigate()
  const q = useGet<{ suggestion: Suggestion; comments: Comment[] }>('/suggestions/' + id)
  const [body, setBody] = useState('')
  const [asking, setAsking] = useState<{ path: string; home?: boolean } | null>(null)
  const act = useAct(({ path, method, body }: { path: string; method: string; body?: unknown }) => api('/suggestions/' + id + path, method, body))
  const comment = useAct(() => api(`/suggestions/${id}/comments`, 'POST', { body }), () => setBody(''))
  const remove = useAct((what: { path: string; home?: boolean }) => api('/suggestions/' + id + what.path, 'DELETE'), (_, what) => { setAsking(null); if (what.home) go('/suggestions') })
  usePage(q.data?.suggestion.title ?? t('suggestions'))
  if (q.isPending) return <div className="page"><Loading /></div>
  if (!q.data) return <div className="page"><Problem error={q.error} retry={q.refetch} /></div>
  const { suggestion: s, comments } = q.data
  return (
    <div className="page narrow">
      <h1>{s.title}</h1>
      <p className="meta"><span className={'mark ' + s.status}>{t(s.status)}</span><span>{t(s.category)}</span><span>{s.author}, {day(s.createdAt)}</span></p>
      <p className="text">{s.description}</p>
      <div className="row">
        {user
          ? <Button kind={s.supported ? 'green' : 'dark'} aria-pressed={s.supported} busy={act.isPending} onClick={() => act.mutate({ path: '/support', method: s.supported ? 'DELETE' : 'PUT' })}><ThumbsUp size={18} /> {t(s.supported ? 'supported' : 'support')}</Button>
          : <Link className="button dark" to={'/signin?next=/suggestions/' + s.id}><ThumbsUp size={18} /> {t('support')}</Link>}
        <span>{t('supporters', { n: num(s.supports) })}</span>
        {user?.role === 'admin' && <select aria-label={t('status')} value={s.status} onChange={(e) => act.mutate({ path: '/status', method: 'PUT', body: { status: e.target.value } })}>{STATUSES.map((x) => <option key={x} value={x}>{t(x)}</option>)}</select>}
        {(user?.id === s.userId || user?.role === 'admin') && <Button kind="plain" onClick={() => setAsking({ path: '', home: true })}>{t('delete')}</Button>}
      </div>
      <Problem error={act.error} />
      <h2>{t('comments')} ({num(comments.length)})</h2>
      <ul className="comments">
        {comments.map((c) => (
          <li key={c.id}><p className="hint"><strong>{c.author}</strong>{c.role !== 'citizen' && ` (${t(c.role)})`}, {time(c.createdAt)} {(user?.id === c.userId || user?.role === 'admin') && <button className="link" onClick={() => setAsking({ path: '/comments/' + c.id })}>{t('delete')}</button>}</p><p className="text">{c.body}</p></li>
        ))}
      </ul>
      {user && <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) comment.mutate() }}><Field label={t('writeComment')} lines={3} max={1000} speak value={body} onChange={setBody} /><Problem error={comment.error} /><Button type="submit" busy={comment.isPending} disabled={!body.trim()}>{t('send')}</Button></form>}
      {asking && <Ask text={t('deleteAsk')} yes={t('delete')} busy={remove.isPending} error={remove.error} onClose={() => { remove.reset(); setAsking(null) }} onYes={() => remove.mutate(asking)} />}
    </div>
  )
}

function Goal({ c }: { c: Campaign }) {
  const { t, num } = useLang()
  return <div className="goal"><div><i style={{ width: Math.min(100, (100 * c.members) / c.goal) + '%' }} /></div><span><Users size={16} aria-hidden="true" /> {t('members', { n: num(c.members), goal: num(c.goal) })}{c.closed && ` · ${t('ended')}`}</span></div>
}

export function Campaigns() {
  const { t } = useLang()
  const { user } = useMe()
  const q = useGet<Campaign[]>('/campaigns')
  usePage(t('campaigns'))
  return (
    <div className="page">
      <div className="head"><h1>{t('campaigns')}</h1>{user?.role === 'ngo' && <Link className="button yellow" to="/start-campaign">{t('newCampaign')}</Link>}</div>
      <p>{t('campaignsText')}</p>
      <Problem error={q.error} retry={q.refetch} />
      {q.isPending && <Loading />}
      {q.data?.length === 0 && <div className="empty"><h2>{t('noCampaigns')}</h2></div>}
      <ul className="list">
        {q.data?.map((c) => <li key={c.id}><Link to={'/campaigns/' + c.id}><div><strong>{c.title}</strong><span>{c.author}</span><span className="cut">{c.description}</span></div><Goal c={c} /></Link></li>)}
      </ul>
    </div>
  )
}

export function NewCampaign() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ title: '', description: '', goal: '' })
  const act = useAct(() => api<{ id: number }>('/campaigns', 'POST', { ...f, goal: Number(f.goal) }), ({ id }) => go('/campaigns/' + id, { replace: true }))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ title: [f.title, 5], description: [f.description, 20], goal: [f.goal, 1] })) act.mutate() }
  usePage(t('newCampaign'))
  return (
    <div className="page form wider">
      <h1>{t('newCampaign')}</h1>
      <form noValidate onSubmit={send}>
        <Field label={t('title')} max={120} value={f.title} onChange={(title) => setF({ ...f, title })} error={errors.title} />
        <Field label={t('description')} max={4000} lines={6} value={f.description} onChange={(description) => setF({ ...f, description })} error={errors.description} />
        <Field label={t('goal')} type="number" value={f.goal} onChange={(goal) => setF({ ...f, goal })} error={errors.goal} />
        <Problem error={act.error} />
        <Button type="submit" kind="yellow big" busy={act.isPending}>{t('newCampaign')}</Button>
      </form>
    </div>
  )
}

export function CampaignPage() {
  const { t, day } = useLang()
  const { id } = useParams()
  const { user } = useMe()
  const q = useGet<{ campaign: Campaign; posts: { body: string; createdAt: string }[] }>('/campaigns/' + id)
  const [body, setBody] = useState('')
  const [ending, setEnding] = useState(false)
  const act = useAct(({ path, method, body }: { path: string; method: string; body?: unknown }) => api('/campaigns/' + id + path, method, body), () => { setBody(''); setEnding(false) })
  usePage(q.data?.campaign.title ?? t('campaigns'))
  if (q.isPending) return <div className="page"><Loading /></div>
  if (!q.data) return <div className="page"><Problem error={q.error} retry={q.refetch} /></div>
  const { campaign: c, posts } = q.data
  const own = user?.id === c.userId
  return (
    <div className="page narrow">
      <h1>{c.title}</h1>
      <p className="meta"><span>{c.author}, {day(c.createdAt)}</span></p>
      <Goal c={c} />
      <p className="text">{c.description}</p>
      <div className="row">
        {!c.closed && !own && (user
          ? c.joined ? <><span className="mark implemented">{t('joined')}</span><Button kind="plain" busy={act.isPending} onClick={() => act.mutate({ path: '/member', method: 'DELETE' })}>{t('leave')}</Button></> : <Button kind="dark" busy={act.isPending} onClick={() => act.mutate({ path: '/member', method: 'PUT' })}>{t('join')}</Button>
          : <Link className="button dark" to={'/signin?next=/campaigns/' + c.id}>{t('join')}</Link>)}
        {!c.closed && (own || user?.role === 'admin') && <Button kind="plain" onClick={() => setEnding(true)}>{t('endCampaign')}</Button>}
      </div>
      {!ending && <Problem error={act.error} />}
      {(posts.length > 0 || (own && !c.closed)) && <h2>{t('news')}</h2>}
      {own && !c.closed && <form onSubmit={(e) => { e.preventDefault(); if (body.trim()) act.mutate({ path: '/posts', method: 'POST', body: { body } }) }}><Field label={t('writeNews')} lines={3} max={1000} value={body} onChange={setBody} /><Button type="submit" busy={act.isPending} disabled={!body.trim()}>{t('send')}</Button></form>}
      <ul className="comments">{posts.map((p, i) => <li key={i}><p className="hint">{day(p.createdAt)}</p><p className="text">{p.body}</p></li>)}</ul>
      {ending && <Ask text={t('endAsk')} yes={t('endCampaign')} busy={act.isPending} error={act.error} onClose={() => setEnding(false)} onYes={() => act.mutate({ path: '/close', method: 'POST' })} />}
    </div>
  )
}
