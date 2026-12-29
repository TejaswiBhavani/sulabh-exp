import { useQueryClient } from '@tanstack/react-query'
import { Bell, Languages, LogOut, Menu, Settings as Gear, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { api, ROLES, useAct, useGet, useMe, type Notice, type Role, type User } from './api'
import { LANGUAGES, useLang, type Key, type Lang } from './i18n'
import { Loading, Problem, Stone } from './ui'
import { Recover, SignIn, SignUp } from './pages/Account'
import { CampaignPage, Campaigns, NewCampaign, NewSuggestion, SuggestionPage, Suggestions } from './pages/Community'
import { ComplaintPage } from './pages/ComplaintPage'
import { ComplaintList } from './pages/ComplaintList'
import { Home, Missing, Track } from './pages/Home'
import { Numbers } from './pages/Numbers'
import { People } from './pages/People'
import { Report } from './pages/Report'
import { Settings } from './pages/Settings'

export const start = (role: Role) => (role === 'ngo' ? '/campaigns' : '/complaints')

function Notifications() {
  const { t, time } = useLang()
  const { data } = useGet<{ items: Notice[]; unseen: number }>('/notifications', { refetchInterval: 30_000 })
  const seen = useAct(() => api('/notifications/seen', 'POST'))
  const [open, setOpen] = useState(false)
  const [fresh, setFresh] = useState<number[]>([])
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away)
    addEventListener('keydown', away)
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', away) }
  }, [open])
  const toggle = () => {
    setOpen(!open)
    if (!open) {
      setFresh(data?.items.filter((n) => !n.seen).map((n) => n.id) ?? [])
      if (data?.unseen) seen.mutate()
    }
  }
  return (
    <div className="bell" ref={box}>
      <button className="icon" aria-expanded={open} aria-label={t('notifications') + (data?.unseen ? ` (${data.unseen})` : '')} onClick={toggle}>
        <Bell size={21} />{!!data?.unseen && <span className="count">{data.unseen > 9 ? '9+' : data.unseen}</span>}
      </button>
      {open && (
        <div className="notices">
          <h2>{t('notifications')}</h2>
          {!data?.items.length && <p className="hint">{t('noNotifications')}</p>}
          {data?.items.map((n) => (
            <Link key={n.id} to={n.link} className={fresh.includes(n.id) ? 'new' : ''} onClick={() => setOpen(false)}>
              <strong>{t(('n' + n.kind[0]!.toUpperCase() + n.kind.slice(1)).replace('nNewComplaint', 'nNew') as Key)}</strong><span>{n.subject}</span><small>{time(n.createdAt)}</small>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

function DemoBar({ user }: { user: User }) {
  const { t } = useLang()
  const go = useNavigate()
  const change = useAct((role: Role) => api('/demo', 'POST', { role }), (_, role) => go(start(role)))
  return (
    <div className="demo">
      <div className="wide">
        <span>{t('demoBar')}</span>
        {ROLES.map((r) => <button key={r} aria-pressed={r === user.role} disabled={change.isPending} onClick={() => r !== user.role && change.mutate(r)}>{t(r)}</button>)}
        <Problem error={change.error} />
      </div>
    </div>
  )
}

function Layout() {
  const { t, lang, setLang } = useLang()
  const { user, ready, error, retry } = useMe()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  const go = useNavigate()
  const out = useAct(async () => { await api('/auth/signout', 'POST'); go('/') })
  useEffect(() => { setMenu(false); scrollTo(0, 0) }, [pathname])
  // Nobody sees what the person before them had open
  const client = useQueryClient()
  useEffect(() => { client.removeQueries({ type: 'inactive' }) }, [client, user?.id])
  const staff = user?.role === 'officer' || user?.role === 'admin'
  const pages: [string, Key][] = [
    user ? ['/complaints', staff ? 'complaints' : 'myComplaints'] : ['/track', 'track'], ['/suggestions', 'suggestions'], ['/campaigns', 'campaigns'], ['/numbers', 'numbers'],
    ...(user?.role === 'admin' ? [['/people', 'people'] as [string, Key]] : []),
  ]
  return (
    <>
      {user?.demo && <DemoBar user={user} />}
      <header>
        <div className="wide">
          <Link to="/" className="brand"><Stone /> Sulabh</Link>
          <button className="icon menu" aria-expanded={menu} aria-label={t('menu')} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
          <nav className={menu ? 'open' : ''}>
            {pages.map(([to, name]) => <NavLink key={to} to={to}>{t(name)}</NavLink>)}
            <label className="language"><Languages size={18} aria-hidden="true" />
              <select aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
                {Object.entries(LANGUAGES).map(([k, name]) => <option key={k} value={k} lang={k}>{name}</option>)}
              </select>
            </label>
            {user && <NavLink to="/settings"><Gear size={18} aria-hidden="true" /> {t('settings')}</NavLink>}
            {user && <button className="link" onClick={() => out.mutate()}><LogOut size={18} aria-hidden="true" /> {t('signOut')}</button>}
            {ready && !user && <NavLink to="/signin" className="button">{t('signIn')}</NavLink>}
          </nav>
          {user && <Notifications key={user.id} />}
        </div>
      </header>
      <main key={user?.demo ? user.role : ''}>{error ? <div className="page"><Problem error={error} retry={retry} /></div> : ready ? <Outlet /> : <div className="page"><Loading /></div>}</main>
      <footer><div className="wide"><p>{t('footer')}</p><a href="https://github.com/TejaswiBhavani/sulabh-exp">GitHub</a></div></footer>
    </>
  )
}

/** Pages that need an account, and sometimes one of some roles. */
function Only({ roles }: { roles?: Role[] }) {
  const { user } = useMe()
  const { pathname } = useLocation()
  if (!user) return <Navigate to={'/signin?next=' + encodeURIComponent(pathname)} replace />
  return roles && !roles.includes(user.role) ? <Missing /> : <Outlet />
}

function Guest() {
  const { user } = useMe()
  const { search } = useLocation()
  const next = new URLSearchParams(search).get('next')
  // Only addresses inside this site
  return user ? <Navigate to={next && /^\/[\w-]/.test(next) ? next : start(user.role)} replace /> : <Outlet />
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="track" element={<Track />} />
        <Route path="track/:code" element={<Track />} />
        <Route path="numbers" element={<Numbers />} />
        <Route path="suggestions" element={<Suggestions />} />
        <Route path="suggestions/:id" element={<SuggestionPage />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="campaigns/:id" element={<CampaignPage />} />
        <Route element={<Guest />}><Route path="signin" element={<SignIn />} /></Route>
        <Route path="signup" element={<SignUp />} />
        <Route path="recover" element={<Recover />} />
        <Route element={<Only />}>
          <Route path="report" element={<Report />} />
          <Route path="complaints" element={<ComplaintList />} />
          <Route path="complaints/:code" element={<ComplaintPage />} />
          <Route path="suggest" element={<NewSuggestion />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route element={<Only roles={['ngo']} />}><Route path="start-campaign" element={<NewCampaign />} /></Route>
        <Route element={<Only roles={['admin']} />}><Route path="people" element={<People />} /></Route>
        <Route path="*" element={<Missing />} />
      </Route>
    </Routes>
  )
}
