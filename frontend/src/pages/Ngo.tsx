import { Calendar, CheckCircle, Copy, Eye, Heart, MessageCircle, Plus, Send, Settings as Gear, Share2, Target, Trash2, TrendingUp, UserPlus, Users, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, CATEGORIES, sendFiles, useAct, useGet, useMe, type Campaign, type Post, type Suggestion } from '../api'
import { FilePicker } from '../files'
import { useLang } from '../i18n'
import { CAUSE } from '../labels'
import { Area, Ask, Back, Badge, Button, Check, Empty, Heading, initials, Input, Loading, Missing, Page, Problem, Select, Stat, tab, TH, useCheck, usePage, useToastError } from '../ui'
import { SuggestionCard } from './Suggestions'

type Group = { members: { id: number; name: string; username: string; campaigns: number; joinedAt: string }[]; suggestions: Suggestion[]; activity: { kind: 'joined' | 'posted' | 'created'; person: string; title: string; createdAt: string }[] }

const today = (plus = 0) => { const d = new Date(Date.now() + plus * 86_400_000); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10) }
const active = (c: Campaign) => !c.closed && c.startsOn <= today() && today() <= c.endsOn
const noon = (day: string) => day + 'T12:00'
const picture = (code: string, id: number) => `/api/campaigns/${code}/images/${id}`
const address = (code: string) => `${location.origin}/ngo/campaign/${code}`

function useCopy() {
  const { t } = useLang()
  return (text: string) => navigator.clipboard.writeText(text).then(() => { toast.success(t('Link copied')) }, () => { prompt(t('Copy this link:'), text) })
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useLang()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title} className="bg-white rounded-lg shadow-xl max-w-3xl w-[calc(100%-2rem)] max-h-[90vh] overflow-y-auto p-0 backdrop:bg-black/50">
      <div className="p-4 border-b border-gray-200 flex justify-between items-center"><h3 className="text-lg font-medium text-gray-900">{title}</h3><button onClick={onClose} aria-label={t('Close')} className="text-gray-400 hover:text-gray-500"><X className="w-5 h-5" /></button></div>
      <div className="p-4 sm:p-6">{children}</div>
    </dialog>
  )
}

/** Makes a new campaign, or changes `old`. */
function Creator({ old, images = [], onDone, onCancel }: { old?: Campaign; images?: number[]; onDone: () => void; onCancel: () => void }) {
  const { t } = useLang()
  const say = useToastError()
  const { errors, check } = useCheck()
  const [f, setF] = useState(() => ({
    title: old?.title ?? '', category: old?.category ?? '', description: old?.description ?? '', audience: old?.audience ?? '', goals: old?.goals ?? '', startsOn: old?.startsOn ?? today(), endsOn: old?.endsOn ?? today(30), isPublic: old?.isPublic ?? true,
  }))
  const [files, setFiles] = useState<File[]>([])
  const [ask, setAsk] = useState(false)
  const set = (key: keyof typeof f) => (v: string) => setF({ ...f, [key]: v })
  const act = useAct(async () => {
    const code = old?.code ?? (await api<{ code: string }>('/campaigns', 'POST', f)).code
    if (old) await api('/campaigns/' + code, 'PUT', f)
    return sendFiles(`/campaigns/${code}/images`, files)
  }, (failed) => { toast.success(old ? t('Campaign saved') : t('Campaign created successfully!')); if (failed) toast.error(t('{n} files could not be added.', { n: failed })); onDone() })
  const drop = useAct((id: number) => api(`/campaigns/${old?.code}/images/${id}`, 'DELETE'))
  const close = useAct(() => api(`/campaigns/${old?.code}/close`, 'POST'), () => { toast.success(t('Campaign ended')); onDone() })
  return (
    <div>
      <div className="flex items-center space-x-3 mb-6">
        <div className="w-10 h-10 flex-shrink-0 bg-primary-100 rounded-lg flex items-center justify-center">{old ? <Gear className="w-6 h-6 text-primary-600" /> : <Plus className="w-6 h-6 text-primary-600" />}</div>
        <div><h2 className="text-xl font-semibold text-gray-900">{old ? t('Manage Campaign') : t('Create New Campaign')}</h2><p className="text-gray-600">{old ? old.title : t('Launch a social cause campaign to engage your community')}</p></div>
      </div>
      <Problem error={act.error} />
      <form noValidate className="space-y-6" onSubmit={(e) => {
        e.preventDefault()
        if (check({ title: [f.title, 10], description: [f.description, 50], audience: [f.audience, 1], goals: [f.goals, 1], startsOn: [f.startsOn, 1], endsOn: [f.endsOn, 1] }, { category: !f.category && t('Please select a category'), endsOn: f.endsOn < f.startsOn && t('The end date must be after the start date.') })) act.mutate(undefined, { onError: say })
      }}>
        <Input label={t('Campaign Title') + ' *'} maxLength={120} placeholder={t('Enter a compelling campaign title')} value={f.title} onValue={set('title')} error={errors.title} />
        <Select label={t('Campaign Category') + ' *'} value={f.category} onValue={set('category')} error={errors.category} options={[['', t('Select a category')], ...CATEGORIES.map((c) => [c, t(CAUSE[c])] as [string, string])]} />
        <Area label={t('Campaign Description') + ' *'} rows={6} maxLength={4000} placeholder={t('Describe your campaign, its purpose, and why people should support it...')} value={f.description} onValue={set('description')} error={errors.description} />
        <Input label={t('Target Audience') + ' *'} icon={Users} maxLength={200} placeholder={t('Who is this campaign for? (e.g., Local residents, Students, Families)')} value={f.audience} onValue={set('audience')} error={errors.audience} />
        <Area label={t('Campaign Goals') + ' *'} rows={3} maxLength={2000} placeholder={t('What do you hope to achieve with this campaign?')} value={f.goals} onValue={set('goals')} error={errors.goals} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><Input label={t('Start Date') + ' *'} type="date" value={f.startsOn} onValue={set('startsOn')} error={errors.startsOn} /><Input label={t('End Date') + ' *'} type="date" value={f.endsOn} onValue={set('endsOn')} error={errors.endsOn} /></div>
        <div>
          <p className="block text-sm font-medium text-gray-700 mb-2">{t('Campaign Images')} ({t('Optional')})</p>
          {old && images.length > 0 && <div className="flex flex-wrap gap-3 mb-3">{images.map((id) => <div key={id} className="relative"><img src={picture(old.code, id)} alt="" className="w-28 h-20 object-cover rounded-lg" /><button type="button" disabled={drop.isPending} onClick={() => drop.mutate(id, { onError: say })} aria-label={t('Remove file')} title={t('Remove file')} className="absolute -top-2 -right-2 bg-white border border-gray-200 rounded-full p-1 text-error-600"><X className="w-4 h-4" /></button></div>)}</div>}
          <FilePicker images files={files} onFiles={setFiles} max={3 - images.length} busy={act.isPending && files.length > 0} />
        </div>
        <Check checked={f.isPublic} onValue={(isPublic) => setF({ ...f, isPublic })} text={t('Public campaigns can be discovered and joined by anyone. Private ones are only found with their link.')}>{t('Make this campaign public')}</Check>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-gray-200">
          <Button className="btn-outline" onClick={onCancel}>{t('Cancel')}</Button>
          {old && !old.closed && <Button className="btn-outline" onClick={() => setAsk(true)}>{t('End Campaign')}</Button>}
          <Button type="submit" icon={old ? CheckCircle : Plus} busy={act.isPending}>{old ? t('Save') : t('Create Campaign')}</Button>
        </div>
      </form>
      {ask && <Ask text={t('Do you want to end this campaign? Nobody can join it or write in it any more.')} yes={t('End Campaign')} busy={close.isPending} onYes={() => close.mutate(undefined, { onError: say })} onClose={() => setAsk(false)} />}
    </div>
  )
}

function Manage({ code, onClose }: { code: string; onClose: () => void }) {
  const { t } = useLang()
  const { data, error } = useGet<{ campaign: Campaign; images: number[] }>('/campaigns/' + code)
  return <Modal title={t('Manage Campaign')} onClose={onClose}><Problem error={error} />{data ? <Creator old={data.campaign} images={data.images} onDone={onClose} onCancel={onClose} /> : !error && <Loading />}</Modal>
}

function Card({ c, onManage }: { c: Campaign; onManage?: () => void }) {
  const { t, day } = useLang()
  return (
    <div className="card hover:shadow-md transition-shadow duration-200 flex flex-col">
      {c.image && <div className="h-40 -mx-6 -mt-6 mb-4 rounded-t-lg overflow-hidden"><img src={picture(c.code, c.image)} alt="" className="w-full h-full object-cover" /></div>}
      <div className="flex items-start justify-between gap-2 mb-4 flex-1"><div className="min-w-0"><h3 className="text-lg font-semibold text-gray-900 mb-2">{c.title}</h3><p className="text-gray-600 text-sm line-clamp-2">{c.description}</p></div>{c.closed ? <Badge look="bg-gray-100 text-gray-800">{t('Ended')}</Badge> : <Badge look={c.isPublic ? 'bg-success-100 text-success-800' : 'bg-gray-100 text-gray-800'}>{c.isPublic ? t('Public') : t('Private')}</Badge>}</div>
      <div className="flex items-center justify-between text-sm text-gray-600 mb-4"><div className="flex items-center space-x-1"><Users className="w-4 h-4" /><span>{t('{n} members', { n: c.members })}</span></div><div className="flex items-center space-x-1"><Calendar className="w-4 h-4" /><span>{day(c.createdAt)}</span></div></div>
      <div className="flex items-center space-x-2"><Link to={`/ngo/campaign/${c.code}`} className="btn-outline text-sm flex-1 flex items-center justify-center"><Eye className="w-4 h-4 mr-1" />{t('View')}</Link>{onManage && <button onClick={onManage} className="btn-primary text-sm flex-1 flex items-center justify-center"><Gear className="w-4 h-4 mr-1" />{t('Manage')}</button>}</div>
    </div>
  )
}

export function NgoDashboard() {
  const { t, day, ago } = useLang()
  const say = useToastError()
  const go = useNavigate()
  const copy = useCopy()
  const [at, setAt] = useState('overview')
  const [creating, setCreating] = useState(false)
  const [managing, setManaging] = useState('')
  const [inviting, setInviting] = useState(false)
  const [removing, setRemoving] = useState<Group['members'][number]>()
  const { data: list, error, refetch } = useGet<Campaign[]>('/campaigns?mine=true')
  const { data: group } = useGet<Group>('/ngo')
  const remove = useAct((id: number) => api('/ngo/members/' + id, 'DELETE'), () => setRemoving(undefined))
  usePage(t('NGO Dashboard'))
  const members = group?.members ?? [], ideas = group?.suggestions ?? []
  const fresh = members.filter((m) => Date.now() - new Date(m.joinedAt).getTime() < 30 * 86_400_000).length, before = members.length - fresh
  const tabs = [['overview', t('Overview'), TrendingUp], ['campaigns', t('Campaigns'), Users], ['members', t('Members'), UserPlus], ['suggestions', t('Suggestions'), MessageCircle]] as const
  const create = (label: string) => <Button icon={Plus} onClick={() => setCreating(true)}>{label}</Button>
  const does = (a: Group['activity'][number]) => ({ joined: t('{person} joined "{title}"', a), posted: t('{person} wrote in "{title}"', a), created: t('{person} created "{title}"', a) })[a.kind]
  return (
    <Page>
      <Heading title={t('NGO Dashboard')} text={t("Manage your organization's community initiatives and campaigns")}><Link to="/settings" className="btn-outline flex items-center space-x-2"><Gear className="w-5 h-5" /><span>{t('Settings')}</span></Link>{create(t('Create Campaign'))}</Heading>
      {creating && <Modal title={t('Create New Campaign')} onClose={() => setCreating(false)}><Creator onDone={() => { setCreating(false); setAt('campaigns') }} onCancel={() => setCreating(false)} /></Modal>}
      {managing && <Manage code={managing} onClose={() => setManaging('')} />}
      <Problem error={error} retry={refetch} />
      <div className="mb-8 flex space-x-1 bg-gray-100 p-1 rounded-lg overflow-x-auto" role="tablist">
        {tabs.map(([id, name, Icon]) => <button key={id} role="tab" aria-selected={at === id} onClick={() => setAt(id)} className={`flex items-center space-x-2 px-4 py-2 text-sm font-medium rounded-md whitespace-nowrap transition-colors duration-200 ${tab(at === id)}`}><Icon className="w-4 h-4" /><span>{name}</span></button>)}
      </div>
      {at === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
            <Stat label={t('Total Members')} value={members.length} icon={Users} />
            <Stat label={t('Active Campaigns')} value={list?.filter(active).length ?? 0} icon={MessageCircle} tone="secondary" />
            <Stat label={t('Suggestions')} value={ideas.length} icon={TrendingUp} tone="warning" />
            <Stat label={t('Implemented')} value={ideas.filter((s) => s.status === 'implemented').length} icon={CheckCircle} tone="success" />
            <Stat label={t('Monthly Growth')} value={before ? `+${Math.round((fresh / before) * 100)}%` : `+${fresh}`} icon={TrendingUp} tone="error" />
          </div>
          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">{t('Recent Activity')}</h3>
            {group?.activity.length === 0 && <p className="text-gray-600">{t('Nothing has happened yet.')}</p>}
            <div className="space-y-4">{group?.activity.map((a, i) => <div key={i} className="flex items-start space-x-3"><div className="flex-shrink-0 w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center"><TrendingUp className="w-4 h-4 text-primary-600" /></div><div className="flex-1 min-w-0"><p className="text-sm text-gray-900">{does(a)}</p><p className="text-xs text-gray-500">{ago(a.createdAt)}</p></div></div>)}</div>
          </div>
        </div>
      )}
      {at === 'campaigns' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold text-gray-900">{t('Social Campaigns')}</h2>{create(t('Create New Campaign'))}</div>
          {!list && <Loading />}
          {list?.length === 0 && <Empty icon={MessageCircle} title={t('No campaigns yet')}><p className="text-gray-600 mb-6">{t('Create your first campaign to start engaging with your community.')}</p><div className="flex justify-center">{create(t('Create Your First Campaign'))}</div></Empty>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{list?.map((c) => <Card key={c.code} c={c} onManage={() => setManaging(c.code)} />)}</div>
        </div>
      )}
      {at === 'members' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold text-gray-900">{t('Organization Members')}</h2><Button icon={UserPlus} onClick={() => setInviting(!inviting)} aria-expanded={inviting}>{t('Invite Members')}</Button></div>
          {inviting && (
            <div className="card">
              <p className="text-gray-600 mb-4">{t('Send people the link of a campaign. They become members when they join it.')}</p>
              {list?.filter((c) => !c.closed).map((c) => <div key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-gray-100"><div className="min-w-0"><p className="font-medium text-gray-900">{c.title}</p><p className="text-sm text-gray-500 break-all">{address(c.code)}</p></div><Button className="btn-outline text-sm" icon={Copy} onClick={() => copy(address(c.code))}>{t('Copy Link')}</Button></div>)}
              {!list?.some((c) => !c.closed) && create(t('Create Your First Campaign'))}
            </div>
          )}
          <div className="card">
            {members.length === 0 ? <Empty icon={Users} title={t('No members yet')} /> : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50"><tr>{[t('Member'), t('Role'), t('Campaigns'), t('Joined'), t('Actions')].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="px-6 py-4 whitespace-nowrap"><div className="flex items-center"><div className="flex-shrink-0 h-10 w-10 rounded-full bg-primary-100 flex items-center justify-center"><span className="text-primary-600 font-medium">{initials(m.name)}</span></div><div className="ml-4"><div className="text-sm font-medium text-gray-900">{m.name}</div><div className="text-sm text-gray-500">@{m.username}</div></div></div></td>
                        <td className="px-6 py-4 whitespace-nowrap"><Badge look="bg-primary-100 text-primary-800">{t('Member')}</Badge></td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{m.campaigns}</td><td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{day(m.joinedAt)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium"><button onClick={() => setRemoving(m)} className="text-primary-600 hover:text-primary-900">{t('Remove')}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      {at === 'suggestions' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-gray-900">{t('Organization Suggestions')}</h2><p className="text-gray-600 text-sm">{t('Ideas from you and your members')}</p></div><Button icon={Plus} onClick={() => go('/submit-suggestion')}>{t('New Suggestion')}</Button></div>
          {ideas.length === 0 && <Empty icon={MessageCircle} title={t('No suggestions found')} />}
          {ideas.map((s) => <SuggestionCard key={s.id} s={s} />)}
        </div>
      )}
      {removing && <Ask text={t('Remove {name} from all your campaigns?', { name: removing.name })} yes={t('Remove')} busy={remove.isPending} onYes={() => remove.mutate(removing.id, { onError: say })} onClose={() => setRemoving(undefined)} />}
    </Page>
  )
}

export function Campaigns() {
  const { t } = useLang()
  const { data, error, refetch } = useGet<Campaign[]>('/campaigns')
  usePage(t('Campaigns'))
  return (
    <Page>
      <Heading title={t('Social Campaigns')} text={t('Join what organizations near you have started')} />
      <Problem error={error} retry={refetch} />
      {!data && !error && <Loading />}
      {data?.length === 0 && <Empty icon={MessageCircle} title={t('No campaigns yet')}><p className="text-gray-600">{t('Organizations can start campaigns once the administrator has given them the NGO role.')}</p></Empty>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">{data?.map((c) => <Card key={c.code} c={c} />)}</div>
    </Page>
  )
}

export function CampaignPage() {
  const { t, long, time } = useLang()
  const { id = '' } = useParams()
  const { user } = useMe()
  const say = useToastError()
  const copy = useCopy()
  const { errors, check } = useCheck()
  const [managing, setManaging] = useState(false)
  const [text, setText] = useState('')
  const talk = useRef<HTMLDivElement>(null)
  const path = '/campaigns/' + encodeURIComponent(id)
  const { data, error, refetch } = useGet<{ campaign: Campaign; images: number[]; posts: Post[] }>(path)
  const act = useAct(([what, method]: [string, string]) => api(path + what, method))
  const run = (what: string, method: string) => act.mutate([what, method], { onError: say })
  const post = useAct(() => api(path + '/posts', 'POST', { body: text }), () => setText(''))
  usePage(data?.campaign.title ?? t('Campaigns'))
  if (error?.code === 'notFound') return <Missing title={t('Campaign Not Found')} text={t("The campaign you're looking for doesn't exist or has been removed.")} to="/campaigns" back={t('Back to Campaigns')} />
  if (!data) return error ? <Page width="max-w-4xl"><Problem error={error} retry={refetch} /></Page> : <Loading page />
  const { campaign: c, images, posts } = data
  const own = user?.id === c.userId, on = active(c)
  const share = async () => {
    if (!navigator.share) return copy(address(c.code))
    await navigator.share({ title: c.title, url: address(c.code) }).catch(() => {})
  }
  const login = (label: string) => <Link to={`/login?next=/ngo/campaign/${c.code}`} className="text-primary-600 hover:text-primary-700 text-sm font-medium">{label}</Link>
  const fact = (Icon: typeof Users, label: string, value: string) => <div className="flex items-start space-x-3"><Icon className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0" /><div className="min-w-0"><p className="text-sm text-gray-600">{label}</p><p className="font-medium break-words">{value}</p></div></div>
  return (
    <Page width="max-w-4xl">
      <div className="mb-6">
        <Back />
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><h1 className="text-3xl font-bold text-gray-900 mb-2">{c.title}</h1><div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600"><div className="flex items-center space-x-1"><Calendar className="w-4 h-4" /><span>{t('Created on {date}', { date: long(c.createdAt) })}</span></div><div><span className="font-medium">{t('Category')}:</span> {t(CAUSE[c.category])}</div></div></div>
          <Badge big look={on ? 'bg-success-100 text-success-800' : 'bg-gray-100 text-gray-800'}>{on ? t('Active Campaign') : t('Inactive Campaign')}</Badge>
        </div>
      </div>
      {images[0] && <div className="mb-6 rounded-lg overflow-hidden h-64 relative"><img src={picture(c.code, images[0])} alt="" className="w-full h-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent flex items-end"><div className="p-6 text-white"><h2 className="text-2xl font-bold">{c.title}</h2><p className="text-white/80">{c.author}</p></div></div></div>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <div className="card">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('About This Campaign')}</h2><p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{c.description}</p>
            <div className="mt-6 p-4 bg-primary-50 rounded-lg border border-primary-100"><h3 className="font-medium text-primary-900 mb-2 flex items-center space-x-2"><Target className="w-5 h-5" /><span>{t('Campaign Goals')}</span></h3><p className="text-primary-800 whitespace-pre-line">{c.goals}</p></div>
          </div>
          {images.length > 0 && <div className="card"><h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Campaign Gallery')}</h2><div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{images.map((x) => <a key={x} href={picture(c.code, x)} target="_blank" rel="noreferrer" className="rounded-lg overflow-hidden h-48"><img src={picture(c.code, x)} alt={c.title} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" /></a>)}</div></div>}
          <div className="flex flex-wrap gap-4">
            {user && !c.closed && <Button className={c.hearted ? 'btn-primary' : 'btn-outline'} icon={Heart} aria-pressed={c.hearted} disabled={act.isPending} onClick={() => run('/heart', c.hearted ? 'DELETE' : 'PUT')}>{c.hearted ? t('Supported') : t('Support Campaign')} ({c.hearts})</Button>}
            <Button className="btn-outline" icon={MessageCircle} onClick={() => talk.current?.scrollIntoView({ behavior: 'smooth' })}>{t('Discuss')}</Button>
            <Button className="btn-outline" icon={Share2} onClick={share}>{t('Share')}</Button>
            {own && <Button className="btn-outline" icon={Gear} onClick={() => setManaging(true)}>{t('Manage Campaign')}</Button>}
          </div>
          <div className="card scroll-mt-20" ref={talk}>
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{t('Discussion')} ({posts.length})</h2>
            {c.closed ? <p className="text-gray-600 mb-4">{t('This campaign has ended.')}</p> : user ? (
              <form noValidate className="mb-6 space-y-3" onSubmit={(e) => { e.preventDefault(); if (check({ text: [text, 1] })) post.mutate(undefined, { onError: say }) }}>
                <Area aria-label={t('Message')} rows={3} maxLength={1000} placeholder={own ? t('Write news. All members are told about it...') : t('Ask a question or share an idea...')} value={text} onValue={setText} error={errors.text} />
                <div className="flex justify-end"><Button type="submit" icon={Send} busy={post.isPending}>{t('Post')}</Button></div>
              </form>
            ) : <p className="mb-4">{login(t('Log in to join the discussion'))}</p>}
            {posts.length === 0 && <p className="text-gray-600 text-center py-4">{t('Nothing has been written yet.')}</p>}
            <div className="space-y-4">
              {posts.map((p) => (
                <div key={p.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-3 mb-2"><div className="flex flex-wrap items-center gap-x-2"><span className="font-medium text-gray-900">{p.author}</span>{p.userId === c.userId && <Badge look="bg-primary-100 text-primary-800">{t('Campaign Organizer')}</Badge>}<span className="text-sm text-gray-500">{time(p.createdAt)}</span></div>
                    {(own || user?.id === p.userId || user?.role === 'admin') && <button onClick={() => run('/posts/' + p.id, 'DELETE')} aria-label={t('Delete')} title={t('Delete')} className="text-gray-400 hover:text-error-600"><Trash2 className="w-4 h-4" /></button>}</div>
                  <p className="text-gray-700 whitespace-pre-line">{p.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-6 min-w-0">
          <div className="card"><h3 className="text-lg font-medium text-gray-900 mb-4">{t('Campaign Information')}</h3><div className="space-y-4">
            {fact(Users, t('Target Audience'), c.audience)}{fact(Calendar, t('Campaign Period'), `${long(noon(c.startsOn))} - ${long(noon(c.endsOn))}`)}{fact(Users, t('Members'), t('{n} members', { n: c.members }))}{fact(Share2, t('Visibility'), c.isPublic ? t('Public Campaign') : t('Private Campaign'))}
          </div></div>
          {!own && (c.joined || !c.closed) && (
            <div className="card">
              <h3 className="text-lg font-medium text-gray-900 mb-4">{t('Join This Campaign')}</h3>
              <p className="text-gray-600 mb-4">{c.joined ? t('You are currently a member of this campaign.') : t('Join this campaign to participate and receive updates.')}</p>
              {user ? <Button className={`w-full py-2 px-4 rounded-lg font-medium transition-colors duration-200 ${c.joined ? MINE_LEAVE : 'bg-primary-600 text-white hover:bg-primary-700'}`} icon={c.joined ? Users : UserPlus} disabled={act.isPending} onClick={() => run('/member', c.joined ? 'DELETE' : 'PUT')}>{c.joined ? t('Leave Campaign') : t('Join Campaign')}</Button> : login(t('Log in to join'))}
            </div>
          )}
          <div className="card"><h3 className="text-lg font-medium text-gray-900 mb-4">{t('Campaign Organizer')}</h3><div className="flex items-center space-x-3"><div className="w-12 h-12 flex-shrink-0 bg-primary-100 rounded-full flex items-center justify-center"><span className="text-primary-600 font-medium text-lg">{initials(c.author)}</span></div><p className="font-medium text-gray-900 min-w-0 break-words">{c.author}</p></div></div>
          {user?.role === 'admin' && !c.closed && <Button className="btn-outline w-full" onClick={() => run('/close', 'POST')}>{t('End Campaign')}</Button>}
        </div>
      </div>
      {managing && <Modal title={t('Manage Campaign')} onClose={() => setManaging(false)}><Creator old={c} images={images} onDone={() => setManaging(false)} onCancel={() => setManaging(false)} /></Modal>}
    </Page>
  )
}
const MINE_LEAVE = 'bg-error-100 text-error-700 hover:bg-error-200 border border-error-300'
