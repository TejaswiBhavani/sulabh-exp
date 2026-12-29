import { useState } from 'react'
import { useGet, type Stats } from '../api'
import { useLang } from '../i18n'
import { Loading, Problem, usePage } from '../ui'

export function Numbers() {
  const { t, num, month } = useLang()
  const [days, setDays] = useState(365)
  const q = useGet<Stats>('/stats?days=' + days, { keep: true })
  const s = q.data
  const top = Math.max(1, ...(s?.months.flatMap((m) => [m.received, m.resolved]) ?? []))
  usePage(t('numbers'))
  return (
    <div className="page">
      <h1>{t('numbers')}</h1>
      <p>{t('numbersText')}</p>
      <div className="filters"><div className="chips">{([30, 90, 365] as const).map((d) => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)}>{t(`last${d}`)}</button>)}</div></div>
      <Problem error={q.error} retry={q.refetch} />
      {q.isPending && <Loading />}
      {s && !s.received && <div className="empty"><h2>{t('noNumbers')}</h2></div>}
      {s && s.received > 0 && (
        <>
          <dl className="figures">
            <div><dt>{t('received')}</dt><dd>{num(s.received)}</dd></div><div><dt>{t('resolved')}</dt><dd>{num(s.resolved)}</dd></div>
            <div><dt>{t('stillOpen')}</dt><dd>{num(s.open)}</dd></div><div><dt>{t('overdue')}</dt><dd className={s.late ? 'wrong' : ''}>{num(s.late)}</dd></div>
            {s.days !== undefined && <div><dt>{t('typicalDays')}</dt><dd>{num(s.days)}</dd></div>}
            {s.rating !== undefined && <div><dt>{t('rating')}</dt><dd>{num(s.rating)} <small>/ 5</small></dd></div>}
          </dl>
          {days === 365 && (
            <section>
              <h2>{t('perMonth')}</h2>
              <p className="legend"><span className="received">{t('received')}</span><span className="solved">{t('resolved')}</span></p>
              <div className="chart">
                {s.months.map((m) => (
                  <div key={m.month} title={`${month(m.month)}: ${t('received')} ${m.received}, ${t('resolved')} ${m.resolved}`}>
                    <div><b className="received" style={{ height: (100 * m.received) / top + '%' }}>{m.received > 0 && <span>{m.received}</span>}</b><b className="solved" style={{ height: (100 * m.resolved) / top + '%' }}>{m.resolved > 0 && <span>{m.resolved}</span>}</b></div>
                    <span>{month(m.month)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
          <h2>{t('perDepartment')}</h2>
          <table>
            <thead><tr><th>{t('department')}</th><th>{t('received')}</th><th>{t('resolved')}</th><th>{t('overdue')}</th><th>{t('typicalDays')}</th></tr></thead>
            <tbody>
              {s.departments.map((d) => (
                <tr key={d.department}><td>{t(d.department)}</td><td data-l={t('received')}>{num(d.received)}</td><td data-l={t('resolved')}>{num(d.resolved)}</td><td data-l={t('overdue')} className={d.late ? 'wrong' : ''}>{num(d.late)}</td><td data-l={t('typicalDays')}>{d.days === undefined ? '–' : num(d.days)}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
