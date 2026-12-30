import { Calendar, CheckCircle, Clock, Edit, Heart, Lightbulb, MessageCircle, Plus, Search, Send, Trash2, TrendingUp, User, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, CATEGORIES, useAct, useGet, useMe, type Category, type Comment, type Suggestion, type SuggestionStatus } from '../api'
import { useLang } from '../i18n'
import { CATEGORY, ROLE, SUGGESTION } from '../labels'
import { Alert, Area, Ask, Back, Badge, Button, Empty, Heading, Input, Loading, Missing, Page, Problem, Select, Stat, SuggestionBadge, useCheck, usePage, useToastError } from '../ui'
import { useLate } from './Complaints'

const STATUSES = Object.keys(SUGGESTION) as SuggestionStatus[]
const MINE = 'bg-error-100 text-error-700 hover:bg-error-200'

function useSupport() {
  const say = useToastError()
  const act = useAct((s: Suggestion) => api(`/suggestions/${s.id}/support`, s.supported ? 'DELETE' : 'PUT'))
  return { busy: act.isPending, support: (s: Suggestion) => act.mutate(s, { onError: say }) }
}

/** Also shown on the dashboard of an NGO */
export function SuggestionCard({ s }: { s: Suggestion }) {
  const { t, day } = useLang()
  const { user } = useMe()
  const { busy, support } = useSupport()
  return (
    <div className="card hover:shadow-md transition-shadow duration-200">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-2"><Link to={`/suggestion/${s.id}`} className="min-w-0 break-words text-xl font-semibold text-gray-900 hover:text-primary-600 transition-colors duration-200">{s.title}</Link><SuggestionBadge status={s.status} /></div>
      <p className="text-gray-600 mb-4 line-clamp-3">{s.description}</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-gray-500 mb-4">
        <div className="flex items-center space-x-1"><Calendar className="w-4 h-4" /><span>{day(s.createdAt)}</span></div>
        <div className="flex items-center space-x-1"><span className="font-medium">{t('Category')}:</span><span>{t(CATEGORY[s.category])}</span></div>
        <div className="flex items-center space-x-1"><MessageCircle className="w-4 h-4" /><span>{t('{n} comments', { n: s.comments })}</span></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200">
        {user ? (
          <button disabled={busy} aria-pressed={s.supported} onClick={() => support(s)} className={`flex items-center space-x-2 px-3 py-1 rounded-full text-sm font-medium transition-colors duration-200 ${s.supported ? MINE : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            <Heart className={`w-4 h-4 ${s.supported ? 'fill-current' : ''}`} /><span>{s.supported ? t('Supported') : t('Support')}</span><span className="bg-white px-2 py-0.5 rounded-full text-xs">{s.supports}</span>
          </button>
        ) : <div className="flex items-center space-x-2 text-sm text-gray-600"><Heart className="w-4 h-4" /><span>{t('{n} supporters', { n: s.supports })}</span></div>}
        <Link to={`/suggestion/${s.id}`} className="text-primary-600 hover:text-primary-700 text-sm font-medium">{t('View Details')} →</Link>
      </div>
    </div>
  )
}

export function Suggestions() {
  const { t } = useLang()
  const { user } = useMe()
  const [f, setF] = useState({ category: '', status: '', search: '', sort: 'recent' })
  const search = useLate(f.search)
  const all = useGet<Suggestion[]>('/suggestions')
  const { data, error, refetch } = useGet<Suggestion[]>('/suggestions?' + new URLSearchParams({ category: f.category, status: f.status, search, sort: f.sort }), { keep: true })
  const list = f.sort === 'supported' ? data?.filter((s) => s.supported) : data
  const count = (s: SuggestionStatus) => all.data?.filter((x) => x.status === s).length ?? 0
  const set = (key: keyof typeof f) => (v: string) => setF({ ...f, [key]: v })
  usePage(t('Suggestions'))
  return (
    <Page>
      <Heading title={t('Community Suggestions')} text={t('Discover and support ideas to improve our community')}><Link to="/submit-suggestion" className="btn-primary flex items-center space-x-2"><Plus className="w-5 h-5" /><span>{t('Submit Suggestion')}</span></Link></Heading>
      <div className="card mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
        <Input icon={Search} type="search" aria-label={t('Search')} placeholder={t('Search suggestions...')} value={f.search} onValue={set('search')} />
        <Select aria-label={t('Category')} value={f.category} onValue={set('category')} options={[['', t('All Categories')], ...CATEGORIES.map((c) => [c, t(CATEGORY[c])] as [string, string])]} />
        <Select aria-label={t('Status')} value={f.status} onValue={set('status')} options={[['', t('All Status')], ...STATUSES.map((s) => [s, t(SUGGESTION[s])] as [string, string])]} />
        <Select aria-label={t('Sort by')} value={f.sort} onValue={set('sort')} options={[['recent', t('Most Recent')], ['popular', t('Most Popular')], ...(user ? [['supported', t('My Supported')] as [string, string]] : [])]} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <Stat label={t('Total Suggestions')} value={all.data?.length ?? '…'} icon={Lightbulb} />
        <Stat label={t('Under Review')} value={count('review')} icon={Clock} tone="warning" />
        <Stat label={t('Implemented')} value={count('implemented')} icon={CheckCircle} tone="success" />
        <Stat label={t('Total Support')} value={all.data?.reduce((n, s) => n + s.supports, 0) ?? '…'} icon={Heart} tone="secondary" />
      </div>
      <Problem error={error} retry={refetch} />
      {!list && !error && <Loading />}
      {list?.length === 0 && (
        <Empty icon={Lightbulb} title={t('No suggestions found')}>
          <p className="text-gray-600 mb-6">{all.data?.length ? t('Try adjusting your filters to see more suggestions.') : t('Be the first to submit a suggestion for community improvement!')}</p>
          {!all.data?.length && <Link to="/submit-suggestion" className="btn-primary inline-block">{t('Submit First Suggestion')}</Link>}
        </Empty>
      )}
      <div className="space-y-6">{list?.map((s) => <SuggestionCard key={s.id} s={s} />)}</div>
    </Page>
  )
}

export function SubmitSuggestion() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ category: '' as Category | '', title: '', description: '' })
  const act = useAct(() => api<{ id: number }>('/suggestions', 'POST', f), () => { toast.success(t('Suggestion submitted successfully!')); scrollTo({ top: 0 }) })
  const id = act.data?.id
  useEffect(() => { if (!id) return; const x = setTimeout(() => go(`/suggestion/${id}`, { replace: true }), 3000); return () => clearTimeout(x) }, [id, go])
  const examples: Record<Category, string> = {
    sanitation: t('Waste management, cleanliness, public toilets'), infrastructure: t('Roads, bridges, buildings, public spaces'), publicServices: t('Government offices, healthcare, education'),
    utilities: t('Water supply, electricity, gas, internet'), transportation: t('Public transport, traffic management, parking'), other: t('Any other civic improvement ideas'),
  }
  const cards = [
    [Lightbulb, 'bg-primary-50 border-primary-200', 'text-primary-600', 'text-primary-900', 'text-primary-700', t('Share Ideas'), t('Propose improvements for your community')],
    [Users, 'bg-secondary-50 border-secondary-200', 'text-secondary-600', 'text-secondary-900', 'text-secondary-700', t('Get Support'), t('Rally community backing for your ideas')],
    [TrendingUp, 'bg-success-50 border-success-200', 'text-success-600', 'text-success-900', 'text-success-700', t('Make Impact'), t('See your suggestions implemented')],
  ] as const
  usePage(t('Submit Suggestion'))
  return (
    <Page width="max-w-3xl">
      <Heading title={t('Submit Suggestion')} text={t('Share your ideas to improve civic services and community life')} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {cards.map(([Icon, box, icon, head, body, title, text]) => <div key={title} className={`border rounded-lg p-4 flex items-center space-x-3 ${box}`}><Icon className={`w-6 h-6 flex-shrink-0 ${icon}`} /><div className="min-w-0"><h3 className={`font-medium ${head}`}>{title}</h3><p className={`text-sm ${body}`}>{text}</p></div></div>)}
      </div>
      <div className="card">
        <Problem error={act.error} />
        {id && <Alert kind="success">{t('Suggestion submitted successfully! You will see it in a moment.')}</Alert>}
        <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (!id && check({ title: [f.title, 10], description: [f.description, 50] }, { category: !f.category && t('Please select a category') })) act.mutate(undefined, { onError: () => scrollTo({ top: 0 }) }) }}>
          <fieldset>
            <legend className="block text-sm font-medium text-gray-700 mb-2">{t('Category')} *</legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CATEGORIES.map((c) => (
                <label key={c} className="relative">
                  <input type="radio" name="category" value={c} checked={f.category === c} aria-invalid={!!errors.category} onChange={() => setF({ ...f, category: c })} className="sr-only peer" />
                  <div className="h-full border-2 border-gray-200 rounded-lg p-4 cursor-pointer peer-checked:border-primary-500 peer-checked:bg-primary-50 hover:bg-gray-50 transition-colors duration-200"><div className="font-medium text-gray-900 mb-1">{t(CATEGORY[c])}</div><div className="text-sm text-gray-600">{examples[c]}</div></div>
                </label>
              ))}
            </div>
            {errors.category && <p className="mt-1 text-sm text-error-600">{errors.category}</p>}
          </fieldset>
          <Input label={t('Title') + ' *'} maxLength={120} placeholder={t('Brief, clear title for your suggestion')} value={f.title} onValue={(title) => setF({ ...f, title })} error={errors.title} />
          <Area label={t('Description') + ' *'} rows={8} maxLength={4000} value={f.description} onValue={(description) => setF({ ...f, description })} error={errors.description}
            placeholder={[t('Describe your suggestion in detail. Include:'), '• ' + t('What problem does it solve?'), '• ' + t('How would it benefit the community?'), '• ' + t('Any implementation ideas you have'), '• ' + t('Examples from other places if applicable')].join('\n')} />
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h3 className="font-medium text-gray-900 mb-2">{t('Suggestion Guidelines')}</h3>
            <ul className="text-sm text-gray-600 space-y-1">
              {[t('Be specific and constructive in your suggestions'), t('Focus on solutions that benefit the broader community'), t('Provide clear reasoning for why your idea would be valuable'), t('Be respectful and professional in your language'), t('Check if similar suggestions already exist before submitting'), t('Suggestions are public and show your name')].map((x) => <li key={x}>• {x}</li>)}
            </ul>
          </div>
          <div className="flex items-center justify-between pt-6 border-t border-gray-200"><Button className="btn-outline" onClick={() => go('/suggestions')}>{t('Cancel')}</Button><Button type="submit" icon={Lightbulb} busy={act.isPending} disabled={!!id}>{t('Submit')}</Button></div>
        </form>
      </div>
    </Page>
  )
}

function CommentCard({ c, path }: { c: Comment; path: string }) {
  const { t, time } = useLang()
  const { user } = useMe()
  const say = useToastError()
  const [text, setText] = useState<string>()
  const [ask, setAsk] = useState(false)
  const save = useAct(() => api(path + c.id, 'PUT', { body: text }), () => setText(undefined))
  const remove = useAct(() => api(path + c.id, 'DELETE'), () => setAsk(false))
  const own = user?.id === c.userId
  return (
    <div className="border border-gray-200 rounded-lg p-4">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="flex flex-wrap items-center gap-x-2 min-w-0"><User className="w-5 h-5 text-gray-400" /><span className="font-medium text-gray-900">{c.author}</span>{c.role !== 'citizen' && <Badge look="bg-primary-100 text-primary-800">{t(ROLE[c.role])}</Badge>}<span className="text-sm text-gray-500">{time(c.createdAt)}</span></div>
        <div className="flex items-center space-x-2">
          {own && <button onClick={() => setText(c.body)} aria-label={t('Edit')} title={t('Edit')} className="text-gray-400 hover:text-gray-600"><Edit className="w-4 h-4" /></button>}
          {(own || user?.role === 'admin') && <button onClick={() => setAsk(true)} aria-label={t('Delete')} title={t('Delete')} className="text-gray-400 hover:text-error-600"><Trash2 className="w-4 h-4" /></button>}
        </div>
      </div>
      {text === undefined ? <p className="text-gray-700 whitespace-pre-line">{c.body}</p> : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) save.mutate(undefined, { onError: say }) }}>
          <Area aria-label={t('Edit')} rows={3} maxLength={1000} value={text} onValue={setText} />
          <div className="flex items-center space-x-2"><Button type="submit" className="btn-primary text-sm" busy={save.isPending} disabled={!text.trim()}>{t('Save')}</Button><Button className="btn-outline text-sm" onClick={() => setText(undefined)}>{t('Cancel')}</Button></div>
        </form>
      )}
      {ask && <Ask text={t('Are you sure you want to delete this comment?')} yes={t('Delete')} busy={remove.isPending} onYes={() => remove.mutate(undefined, { onError: say })} onClose={() => setAsk(false)} />}
    </div>
  )
}

export function SuggestionDetails() {
  const { t, long } = useLang()
  const { id = '' } = useParams()
  const { user } = useMe()
  const go = useNavigate()
  const say = useToastError()
  const { busy, support } = useSupport()
  const { errors, check } = useCheck()
  const [comment, setComment] = useState('')
  const [ask, setAsk] = useState(false)
  const path = '/suggestions/' + encodeURIComponent(id)
  const { data, error, refetch } = useGet<{ suggestion: Suggestion; comments: Comment[] }>(path)
  const post = useAct(() => api(path + '/comments', 'POST', { body: comment }), () => setComment(''))
  const change = useAct((status: string) => api(path + '/status', 'PUT', { status }), () => { toast.success(t('Status changed')) })
  const remove = useAct(async () => { await api(path, 'DELETE'); go('/suggestions', { replace: true }) })
  usePage(data?.suggestion.title ?? t('Suggestions'))
  if (error?.code === 'notFound' || error?.code === 'invalid') return <Missing title={t('Suggestion Not Found')} text={t("The suggestion you're looking for doesn't exist or has been removed.")} to="/suggestions" back={t('Back to Suggestions')} />
  if (!data) return error ? <Page width="max-w-4xl"><Problem error={error} retry={refetch} /></Page> : <Loading page />
  const { suggestion: s, comments } = data
  const login = <Link to={`/login?next=/suggestion/${id}`} className="text-primary-600 hover:text-primary-700 text-sm font-medium">{t('Log in to support and comment')}</Link>
  const row = (label: string, value: string) => <div><p className="text-sm text-gray-600">{label}</p><p className="font-medium">{value}</p></div>
  return (
    <Page width="max-w-4xl">
      <div className="mb-6">
        <Back />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold text-gray-900 mb-2">{s.title}</h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600"><div className="flex items-center space-x-1"><User className="w-4 h-4" /><span>{s.author}</span></div><div className="flex items-center space-x-1"><Calendar className="w-4 h-4" /><span>{long(s.createdAt)}</span></div><div><span className="font-medium">{t('Category')}:</span> {t(CATEGORY[s.category])}</div></div>
          </div>
          <SuggestionBadge status={s.status} big />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <div className="card"><h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Description')}</h2><p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{s.description}</p></div>
          <div className="card flex flex-wrap items-center gap-4">
            <div className="text-center"><div className="text-2xl font-bold text-gray-900">{s.supports}</div><div className="text-sm text-gray-600">{t('Supporters')}</div></div>
            {user ? <button onClick={() => support(s)} disabled={busy} aria-pressed={s.supported} className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium transition-colors duration-200 ${s.supported ? MINE : 'bg-primary-600 text-white hover:bg-primary-700'}`}><Heart className={`w-5 h-5 ${s.supported ? 'fill-current' : ''}`} /><span>{s.supported ? t('Remove Support') : t('Support This Idea')}</span></button> : login}
          </div>
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Comments')} ({comments.length})</h2>
            {user && (
              <form noValidate className="mb-6 space-y-3" onSubmit={(e) => { e.preventDefault(); if (check({ comment: [comment, 1] })) post.mutate(undefined, { onError: say }) }}>
                <Area aria-label={t('Comment')} rows={3} maxLength={1000} placeholder={t('Share your thoughts on this suggestion...')} value={comment} onValue={setComment} error={errors.comment} />
                <div className="flex justify-end"><Button type="submit" icon={Send} busy={post.isPending}>{t('Post Comment')}</Button></div>
              </form>
            )}
            {comments.length === 0 && <div className="text-center py-8"><MessageCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" /><p className="text-gray-600">{t('No comments yet. Be the first to share your thoughts!')}</p></div>}
            <div className="space-y-4">{comments.map((c) => <CommentCard key={c.id} c={c} path={path + '/comments/'} />)}</div>
          </div>
        </div>
        <div className="space-y-6 min-w-0">
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">{t('Suggestion Info')}</h3>
            <div className="space-y-3">
              <div><p className="text-sm text-gray-600">{t('Status')}</p><SuggestionBadge status={s.status} /></div>
              {row(t('Category'), t(CATEGORY[s.category]))}{row(t('Submitted'), long(s.createdAt))}{row(t('Last Updated'), long(s.updatedAt))}
              {user?.role === 'admin' && <Select label={t('Update Status')} value={s.status} disabled={change.isPending} onValue={(v) => change.mutate(v, { onError: say })} options={STATUSES.map((x) => [x, t(SUGGESTION[x])])} />}
              {(user?.role === 'admin' || user?.id === s.userId) && <Button className="btn-outline w-full" icon={Trash2} onClick={() => setAsk(true)}>{t('Delete Suggestion')}</Button>}
            </div>
          </div>
          <div className="card">
            <h3 className="text-lg font-medium text-gray-900 mb-4">{t('Engagement')}</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between"><div className="flex items-center space-x-2"><Heart className="w-5 h-5 text-error-500" /><span className="text-sm text-gray-600">{t('Supporters')}</span></div><span className="font-medium">{s.supports}</span></div>
              <div className="flex items-center justify-between"><div className="flex items-center space-x-2"><MessageCircle className="w-5 h-5 text-secondary-500" /><span className="text-sm text-gray-600">{t('Comments')}</span></div><span className="font-medium">{comments.length}</span></div>
            </div>
          </div>
          <div className="card bg-primary-50 border-primary-200">
            <h3 className="text-lg font-medium text-primary-900 mb-2">{t('How It Works')}</h3>
            <div className="text-sm text-primary-700 space-y-2">{[[t('Support:'), t('Show your backing for this idea')], [t('Comment:'), t('Share your thoughts and feedback')], [t('Review:'), t('An administrator looks at popular suggestions')], [t('Implementation:'), t('The status shows when an idea has become reality')]].map(([a, b]) => <p key={a}>• <strong>{a}</strong> {b}</p>)}</div>
          </div>
        </div>
      </div>
      {ask && <Ask text={t('Are you sure you want to delete this suggestion and its comments?')} yes={t('Delete')} busy={remove.isPending} onYes={() => remove.mutate(undefined, { onError: say })} onClose={() => setAsk(false)} />}
    </Page>
  )
}
