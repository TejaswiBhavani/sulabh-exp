import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ROLES, useAct, useGet, useMe, type Role, type Stats, type Tracked } from '../api'
import { start } from '../App'
import { useLang, type Key } from '../i18n'
import { Button, Field, Loading, Problem, Road, Timeline, usePage } from '../ui'

function TrackForm() {
  const { t } = useLang()
  const go = useNavigate()
  const [code, setCode] = useState('')
  const send = (e: FormEvent) => { e.preventDefault(); const c = code.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c) go('/track/' + c) }
  return <form onSubmit={send}><Field label={t('number')} value={code} onChange={setCode} placeholder="SUL2K7M9QXA" max={20} auto="off" /><button className="button dark">{t('track')}</button></form>
}

export function Home() {
  const { t, num } = useLang()
  const { user } = useMe()
  const go = useNavigate()
  const stats = useGet<Stats>('/stats')
  const demo = useAct((role: Role) => api('/demo', 'POST', { role }), (_, role) => go(start(role)))
  usePage('Sulabh')
  return (
    <>
      <section className="hero">
        <svg viewBox="0 0 1440 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
          <defs><linearGradient id="sky" x2="0" y2="1"><stop stopColor="#a9d4ee" /><stop offset="1" stopColor="#f3f0d8" /></linearGradient></defs>
          <path fill="url(#sky)" d="M0 0h1440v620H0z" />
          <circle cx="1130" cy="120" r="54" fill="#fff6cf" />
          <path fill="#b5cdb0" d="M0 392c170-70 300-44 430-20s250-64 420-52 250 74 390 30 140-30 200-26v296H0z" />
          <path fill="#7ea86f" d="M0 442c220-46 420-10 640-4s480-62 800-26v208H0z" />
          <path fill="#5d8f57" d="M0 496c260-26 420 14 700 10s480-44 740-24v138H0z" />
          <path fill="#3b444f" d="M150 620C420 560 660 520 700 482c26-26-30-40-84-54 74 10 168 26 158 60-14 48-120 86-164 132z" />
          <path fill="none" stroke="#fff" strokeWidth="5" strokeDasharray="34 26" d="M392 616c170-54 322-92 344-128 12-24-40-42-90-54" />
          <g fill="#3f7243" transform="translate(716 34)"><ellipse cx="96" cy="372" rx="62" ry="52" /><ellipse cx="168" cy="392" rx="46" ry="38" /><path d="M90 410h12v68H90zM163 420h9v46h-9z" fill="#6b4c34" /></g>
        </svg>
        <div className="wide">
          <div>
            <h1>{t('tagline')}</h1>
            <p>{t('heroText')}</p>
            <Link className="button yellow big" to="/report">{t('reportProblem')}</Link>
          </div>
          <div className="big-stone"><div className="cap"><h2>{t('trackTitle')}</h2></div><p>{t('trackHint')}</p><TrackForm /></div>
        </div>
      </section>

      <section className="wide how">
        <h2>{t('howTitle')}</h2>
        <ol className="road">
          {[1, 2, 3, 4].map((n) => <li key={n} className="reached"><span className="milestone" aria-hidden="true">{n}</span><strong>{t(('how' + n) as Key)}</strong><span>{t(('how' + n + 't') as Key)}</span></li>)}
        </ol>
        <p className="rule">{t('lateRule')}</p>
      </section>

      {!!stats.data?.received && (
        <section className="band"><div className="wide">
          <h2>{t('numbers')}</h2>
          <dl className="figures">
            <div><dt>{t('received')}</dt><dd>{num(stats.data.received)}</dd></div>
            <div><dt>{t('resolved')}</dt><dd>{num(stats.data.resolved)}</dd></div>
            {stats.data.days !== undefined && <div><dt>{t('typicalDays')}</dt><dd>{num(stats.data.days)}</dd></div>}
          </dl>
        </div></section>
      )}

      {!user && (
        <section className="try"><div className="wide">
          <div><h2>{t('demoTitle')}</h2><p>{t('demoText')}</p></div>
          <div><div className="row">{ROLES.map((r) => <Button key={r} kind="dark" busy={demo.isPending && demo.variables === r} disabled={demo.isPending} onClick={() => demo.mutate(r)}>{t(r)}</Button>)}</div><Problem error={demo.error} /></div>
        </div></section>
      )}
    </>
  )
}

export function Track() {
  const { t, day } = useLang()
  const { code } = useParams()
  const q = useGet<Tracked>('/track/' + code, { enabled: !!code })
  const c = q.data
  usePage(t('trackTitle'))
  return (
    <div className="page narrow">
      <h1>{t('trackTitle')}</h1>
      <p>{t('trackHint')}</p>
      <div className="track-form"><TrackForm key={code} /></div>
      {code && q.isPending && <Loading />}
      <Problem error={q.error} />
      {c && (
        <>
          <h2 className="code">{c.code}</h2>
          <dl className="facts">
            <div><dt>{t('department')}</dt><dd>{t(c.department)}</dd></div><div><dt>{t('submitted')}</dt><dd>{day(c.createdAt)}</dd></div><div><dt>{t('updated')}</dt><dd>{day(c.updatedAt)}</dd></div>
          </dl>
          <Road status={c.status} events={c.events} dueAt={c.dueAt} />
          <h2>{t('history')}</h2>
          <Timeline events={c.events} />
        </>
      )}
      <p className="hint">{t('trackNote')}</p>
    </div>
  )
}

export function Missing() {
  const { t } = useLang()
  usePage(t('errNotFound'))
  return <div className="page narrow"><h1>{t('errNotFound')}</h1><p><Link className="button" to="/">Sulabh</Link></p></div>
}
