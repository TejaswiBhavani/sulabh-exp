import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Bell, Check, CheckCheck, ChevronDown, Globe, LogOut, Menu, MessageSquare, Settings as Gear, Trash2, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, ROLES, useAct, useGet, useMe, type Notice, type Role, type User } from './api'
import { IN_ENGLISH, LANGUAGES, useLang, type Lang } from './i18n'
import { NOTICE, ROLE } from './labels'
import { Heading, initials, Loading, Page, Problem, useMenu, useToastError } from './ui'

export const ISSUES = 'https://github.com/TejaswiBhavani/sulabh-exp/issues'
export const start = (role: Role) => ({ citizen: '/dashboard', officer: '/authority', admin: '/admin', ngo: '/ngo' })[role]

const Lotus = ({ className }: { className: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2C12 2 8 6 8 10C8 12 10 14 12 14C14 14 16 12 16 10C16 6 12 2 12 2Z" opacity="0.8" />
    <path d="M12 14C12 14 6 12 4 16C4 18 6 20 8 20C10 20 12 18 12 16C12 16 12 14 12 14Z" opacity="0.6" />
    <path d="M12 14C12 14 18 12 20 16C20 18 18 20 16 20C14 20 12 18 12 16C12 16 12 14 12 14Z" opacity="0.6" />
    <path d="M12 14C12 14 10 18 6 20C4 20 2 18 2 16C2 14 4 12 6 12C8 12 12 14 12 14Z" opacity="0.4" />
    <path d="M12 14C12 14 14 18 18 20C20 20 22 18 22 16C22 14 20 12 18 12C16 12 12 14 12 14Z" opacity="0.4" />
  </svg>
)

function LanguageSwitcher() {
  const { t, lang, setLang } = useLang()
  const { open, setOpen, box } = useMenu()
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('Language')} className="flex items-center space-x-2 px-1 sm:px-3 py-2 text-sm text-gray-700 hover:text-primary-600 transition-colors duration-200">
        <Globe className="w-4 h-4" /><span className="hidden sm:block">{LANGUAGES[lang]}</span><ChevronDown className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50 border border-gray-200">
          {(Object.keys(LANGUAGES) as Lang[]).map((l) => (
            <button key={l} lang={l} onClick={() => { setLang(l); setOpen(false) }}
              className={`w-full text-left px-4 py-2 text-sm transition-colors duration-200 ${l === lang ? 'bg-primary-50 text-primary-600' : 'text-gray-700 hover:bg-gray-100'}`}>
              <div className="flex justify-between items-center"><span>{LANGUAGES[l]}</span><span className="text-xs text-gray-500">{IN_ENGLISH[l]}</span></div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function useNotices() {
  const { data, error, isPending } = useGet<{ items: Notice[]; unseen: number }>('/notifications', { refetchInterval: 30_000 })
  const say = useToastError()
  const change = useAct(([path, method]: [string, string]) => api('/notifications' + path, method))
  const act = (path: string, method = 'POST') => change.mutate([path, method], { onError: say })
  return { items: data?.items ?? [], unseen: data?.unseen ?? 0, error, isPending, act }
}

function Notices({ items, act, done }: { items: Notice[]; act: (path: string, method?: string) => void; done?: () => void }) {
  const { t, ago } = useLang()
  const go = useNavigate()
  if (!items.length) return <div className="p-8 text-center"><Bell className="w-12 h-12 text-gray-300 mx-auto mb-4" /><p className="text-gray-500">{t('No notifications yet')}</p></div>
  return (
    <div className="divide-y divide-gray-100">
      {items.map((n) => (
        <div key={n.id} className={`p-4 hover:bg-gray-50 transition-colors duration-200 ${n.seen ? '' : 'bg-primary-50'}`}>
          <div className="flex items-start space-x-3">
            <div className="flex-shrink-0 text-lg" aria-hidden="true">{NOTICE[n.kind]?.[0]}</div>
            <button className="flex-1 min-w-0 text-left" onClick={() => { if (!n.seen) act(`/${n.id}/seen`); done?.(); go(n.link) }}>
              <p className={`text-sm font-medium ${n.seen ? 'text-gray-700' : 'text-gray-900'}`}>{t(NOTICE[n.kind]?.[1] ?? n.kind)}</p>
              <p className="text-sm text-gray-600 mt-1">{n.subject}</p>
              <p className="text-xs text-gray-500 mt-2">{ago(n.createdAt)}</p>
            </button>
            <div className="flex items-center space-x-1 ml-2">
              {!n.seen && <button onClick={() => act(`/${n.id}/seen`)} className="text-primary-600 hover:text-primary-700 p-1" title={t('Mark as read')} aria-label={t('Mark as read')}><Check className="w-4 h-4" /></button>}
              <button onClick={() => act(`/${n.id}`, 'DELETE')} className="text-gray-400 hover:text-error-600 p-1" title={t('Delete notification')} aria-label={t('Delete notification')}><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

const MarkAll = ({ act }: { act: (path: string) => void }) => {
  const { t } = useLang()
  return <button onClick={() => act('/seen')} className="text-sm text-primary-600 hover:text-primary-700 flex items-center space-x-1"><CheckCheck className="w-4 h-4" /><span>{t('Mark all read')}</span></button>
}

function NotificationBell() {
  const { t } = useLang()
  const { items, unseen, act } = useNotices()
  const { open, setOpen, box } = useMenu()
  return (
    <div className="sm:relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={t('Notifications') + (unseen ? ` (${unseen})` : '')} className="relative p-2 text-gray-600 hover:text-gray-900 transition-colors duration-200">
        <Bell className="w-6 h-6" />
        {unseen > 0 && <span className="absolute -top-1 -right-1 bg-error-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">{unseen > 9 ? '9+' : unseen}</span>}
      </button>
      {open && (
        <div className="absolute right-2 left-2 sm:left-auto sm:right-0 mt-2 sm:w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">{t('Notifications')}</h3>
            <div className="flex items-center space-x-2">
              {unseen > 0 && <MarkAll act={act} />}
              <button onClick={() => setOpen(false)} aria-label={t('Close')} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
            </div>
          </div>
          <div className="max-h-96 overflow-y-auto"><Notices items={items.slice(0, 10)} act={act} done={() => setOpen(false)} /></div>
          {items.length > 0 && <div className="p-3 border-t border-gray-200 text-center"><Link to="/notifications" onClick={() => setOpen(false)} className="text-sm text-primary-600 hover:text-primary-700">{t('View all notifications')}</Link></div>}
        </div>
      )}
    </div>
  )
}

export function NotificationsPage() {
  const { t } = useLang()
  const { items, unseen, error, isPending, act } = useNotices()
  return (
    <Page width="max-w-3xl">
      <Heading title={t('Notifications')} text={t('News about your complaints, suggestions and campaigns')}>{unseen > 0 && <MarkAll act={act} />}</Heading>
      <Problem error={error} />
      <div className="card">{isPending ? <Loading /> : <Notices items={items} act={act} />}</div>
    </Page>
  )
}

function UserMenu({ user, onLogout }: { user: User; onLogout: () => void }) {
  const { t } = useLang()
  const { open, setOpen, box } = useMenu()
  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={user.name} className="flex items-center space-x-2 text-gray-700 hover:text-primary-600 transition-colors duration-200 p-1 sm:p-2 rounded-lg hover:bg-primary-50">
        <div className="w-8 h-8 flex-shrink-0 bg-gradient-to-br from-primary-500 to-secondary-500 rounded-full flex items-center justify-center"><span className="text-white font-medium text-sm">{initials(user.name)}</span></div>
        <span className="hidden 2xl:block text-sm font-medium max-w-[10rem] truncate">{user.name}</span>
      </button>
      {open && (
        <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50 border border-gray-200">
          <div className="px-4 py-2 border-b border-gray-100"><p className="text-sm font-medium text-gray-900 break-words">{user.name}</p><p className="text-xs text-gray-500">{t(ROLE[user.role])}</p></div>
          <Link to="/settings" onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors duration-200 flex items-center space-x-2"><Gear className="w-4 h-4" /><span>{t('Settings')}</span></Link>
          <button onClick={() => { setOpen(false); onLogout() }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors duration-200 flex items-center space-x-2"><LogOut className="w-4 h-4" /><span>{t('Logout')}</span></button>
        </div>
      )}
    </div>
  )
}

const LOGIN = 'text-gray-700 hover:text-primary-600 px-3 py-2 text-sm font-medium transition-colors duration-200'
const SIGNUP = 'bg-gradient-to-r from-primary-600 to-secondary-600 text-white font-medium py-2 px-4 rounded-lg transition-all duration-200 text-sm'

// Words are longer in some languages: true when the full menu does not fit on one line
function useTight(content: string) {
  const row = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0), [need, setNeed] = useState(0)
  useLayoutEffect(() => {
    const check = () => {
      if (!row.current) return
      const { clientWidth, scrollWidth } = row.current
      setRoom(clientWidth)
      if (scrollWidth > clientWidth) setNeed(scrollWidth)
    }
    setNeed(0)
    const observer = new ResizeObserver(check)
    observer.observe(row.current!)
    for (const child of row.current!.children) observer.observe(child)
    document.fonts.addEventListener('loadingdone', check)
    return () => { observer.disconnect(); document.fonts.removeEventListener('loadingdone', check) }
  }, [content])
  return { row, tight: room < need }
}

function Header({ user, ready, onLogout }: { user?: User; ready: boolean; onLogout: () => void }) {
  const { t, lang } = useLang()
  const { row, tight } = useTight(lang + user?.id)
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [pathname])
  const pages: [string, string][] = [
    ['/', t('Home')], ['/suggestions', t('Suggestions')], ['/track', t('Track Complaint')],
    ...(user ? [['/dashboard', t('Dashboard')], ['/submit-complaint', t('Submit Complaint')], ['/submit-suggestion', t('Submit Suggestion')]] as [string, string][] : []),
    ...(user?.role === 'admin' ? [['/admin', t('Admin Panel')], ['/admin/reports', t('Reports')]] as [string, string][] : []),
    ...(user?.role === 'officer' ? [['/authority', t('Authority Panel')], ['/reports', t('Reports')]] as [string, string][] : []),
    ...(user?.role === 'ngo' ? [['/ngo', t('NGO Dashboard')]] as [string, string][] : []),
  ]
  // The full menu needs more room once somebody is signed in
  const wide = tight ? 'hidden' : user ? 'hidden xl:flex' : 'hidden lg:flex', small = tight ? '' : user ? 'xl:hidden' : 'lg:hidden'
  return (
    <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div ref={row} className="flex justify-between items-center h-16">
          <Link to="/" className="flex items-center space-x-2 flex-shrink-0">
            <div className="flex items-center space-x-1"><Lotus className="w-8 h-8 text-primary-600" /><img src="/favicon.svg" alt="" className={`w-8 h-8 ${user ? 'hidden sm:block' : ''}`} /></div>
            <span className="text-xl font-bold bg-gradient-to-r from-primary-600 to-secondary-600 bg-clip-text text-transparent">SULABH</span>
          </Link>
          <nav className={`${wide} items-center justify-center flex-1 mx-4 ${user ? '' : 'space-x-4'}`} aria-label={t('Main menu')}>
            {pages.map(([to, name]) => (
              <Link key={to} to={to} aria-current={pathname === to ? 'page' : undefined} className="text-gray-700 hover:text-primary-600 px-2 py-2 text-sm font-medium text-center leading-tight transition-colors duration-200 relative group">
                {name}<span className="absolute bottom-0 left-0 w-0 h-0.5 bg-primary-600 transition-all duration-200 group-hover:w-full" />
              </Link>
            ))}
          </nav>
          <div className="flex items-center space-x-1 sm:space-x-2">
            {user?.demo && <div className="hidden md:flex items-center space-x-2 px-3 py-1 bg-warning-100 text-warning-800 rounded-lg text-sm whitespace-nowrap"><span className="w-2 h-2 bg-warning-600 rounded-full animate-pulse" /><span>{t('Demo Mode')}</span></div>}
            <LanguageSwitcher />
            {user && <NotificationBell key={user.id} />}
            {user && <UserMenu user={user} onLogout={onLogout} />}
            {ready && !user && (
              <div className={`${wide} items-center space-x-2 whitespace-nowrap`}>
                <Link to="/login" className={LOGIN}>{t('Login')}</Link>
                <Link to="/signup" className={SIGNUP + ' hover:from-primary-700 hover:to-secondary-700 transform hover:scale-105'}>{t('Sign Up')}</Link>
              </div>
            )}
            <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={t('Main menu')} className={`${small} p-2 rounded-md text-gray-700 hover:text-primary-600 hover:bg-gray-100 transition-colors duration-200`}>
              {menu ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        {menu && (
          <div className={`${small} py-4 border-t border-gray-200`}>
            <div className="flex flex-col space-y-2">
              {pages.map(([to, name]) => <Link key={to} to={to} onClick={() => setMenu(false)} className={LOGIN + ' rounded-lg hover:bg-primary-50'}>{name}</Link>)}
              {ready && !user && <><Link to="/login" className={LOGIN}>{t('Login')}</Link><Link to="/signup" className={SIGNUP + ' mx-3'}>{t('Sign Up')}</Link></>}
            </div>
          </div>
        )}
      </div>
    </header>
  )
}

/** Visitors can look around as anybody. Everything in the demo is invented and deleted after a day. */
export function DemoBanner({ user }: { user?: User }) {
  const { t } = useLang()
  const go = useNavigate()
  const say = useToastError()
  const enter = useAct((role: Role) => api('/demo', 'POST', { role }), (_, role) => go(start(role)))
  return (
    <div className="bg-warning-50 border-b border-warning-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <AlertTriangle className="hidden sm:block w-5 h-5 text-warning-600 flex-shrink-0" />
        <span className="text-warning-800 font-medium">{user ? t('Demo Mode Active - these people and complaints are invented. View as:') : t('No account yet? Try everything in Demo Mode as:')}</span>
        {ROLES.map((r) => (
          <button key={r} aria-pressed={r === user?.role} disabled={enter.isPending} onClick={() => enter.mutate(r, { onError: say })}
            className={`px-3 py-1 rounded-lg text-sm font-medium border border-warning-300 transition-colors duration-200 ${r === user?.role ? 'bg-warning-600 text-white' : 'bg-white text-warning-800 hover:bg-warning-100'}`}>{t(ROLE[r])}</button>
        ))}
      </div>
    </div>
  )
}

const FOOT = 'text-gray-300 hover:text-white transition-colors duration-200'
function Footer() {
  const { t } = useLang()
  const list = (title: string, links: [string, string][]) => (
    <div><h3 className="text-lg font-semibold mb-4">{title}</h3><ul className="space-y-2">{links.map(([to, name]) => <li key={to}><Link to={to} className={FOOT}>{name}</Link></li>)}</ul></div>
  )
  return (
    <footer className="bg-gray-900 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center space-x-2 mb-4"><div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center"><span className="text-white font-bold text-sm">S</span></div><span className="text-xl font-bold">SULABH</span></div>
            <p className="text-gray-300 mb-4 max-w-md">{t('Easy and accessible platform for citizens to submit and track grievances')}</p>
            <a href={ISSUES} className={FOOT + ' inline-flex items-center space-x-2 text-sm'}><MessageSquare className="w-4 h-4" /><span>{t('Write to us on GitHub')}</span></a>
          </div>
          {list(t('Quick Links'), [['/', t('Home')], ['/track', t('Track Complaint')], ['/submit-complaint', t('Submit Complaint')], ['/dashboard', t('Dashboard')], ['/campaigns', t('Campaigns')]])}
          {list(t('Support'), [['/help', t('Help Center')], ['/privacy', t('Privacy Policy')], ['/terms', t('Terms of Service')], ['/contact', t('Contact Us')]])}
        </div>
        <div className="border-t border-gray-800 mt-8 pt-8 text-center"><p className="text-gray-400 text-sm">© {new Date().getFullYear()} SULABH - {t('Online Grievance Redressal System')}. {t('A student project, not a government website.')}</p></div>
      </div>
    </footer>
  )
}

const LIMIT = 30 * 60_000
/** Signs people out after 30 minutes without activity in any tab, unless they chose "Remember me". */
function SessionManager({ onLogout }: { onLogout: () => void }) {
  const { t } = useLang()
  const run = useRef({ onLogout, t })
  useEffect(() => { run.current = { onLogout, t } })
  useEffect(() => {
    const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
    let last = Date.now(), warned = false
    const active = () => { last = Date.now(); warned = false; try { localStorage.setItem('sulabh_active', String(last)) } catch { /* storage is off */ } }
    active()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => addEventListener(e, active, { passive: true }))
    const timer = setInterval(() => {
      const idle = Date.now() - Math.max(last, Number(read('sulabh_active')) || 0)
      if (read('sulabh_remember') || idle < LIMIT - 60_000) return
      if (idle >= LIMIT) { toast.error(run.current.t('Your session has expired due to inactivity.'), { id: 'session' }); run.current.onLogout() }
      else if (!warned) { warned = true; toast.error(run.current.t('Your session is about to expire due to inactivity. Please save your work.'), { id: 'session', duration: 10_000 }) }
    }, 10_000)
    return () => { clearInterval(timer); events.forEach((e) => removeEventListener(e, active)) }
  }, [])
  return null
}

export function Layout() {
  const { user, ready, error, retry } = useMe()
  const { pathname } = useLocation()
  const go = useNavigate()
  const say = useToastError()
  const out = useAct(async () => { await api('/auth/signout', 'POST'); go('/') })
  const logout = () => out.mutate(undefined, { onError: say })
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  // Nobody sees what the person before them had open
  const client = useQueryClient()
  useEffect(() => { client.removeQueries({ type: 'inactive' }) }, [client, user?.id])
  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {user && !user.demo && <SessionManager key={user.id} onLogout={logout} />}
      <Header user={user} ready={ready} onLogout={logout} />
      {(user?.demo || (ready && !user && pathname === '/')) && <DemoBanner user={user} />}
      <main className="flex-1" key={user?.demo ? user.role : ''}>{error ? <Page><Problem error={error} retry={retry} /></Page> : ready ? <Outlet /> : <Loading page />}</main>
      <Footer />
    </div>
  )
}
