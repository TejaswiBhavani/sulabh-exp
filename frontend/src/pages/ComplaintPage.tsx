import { Camera, MapPin } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { api, CATEGORIES, sendPhoto, shrink, useAct, useGet, useMe, type Full, type Photo } from '../api'
import { useLang, type Key } from '../i18n'
import { Ask, Button, Field, Loading, Problem, Road, Stars, StatusTag, Timeline, useCheck, usePage } from '../ui'

type Act = { action: string; message?: string; department?: string; rating?: number }

export function ComplaintPage() {
  const { t, day } = useLang()
  const { code } = useParams()
  const missed = (useLocation().state as { missed?: boolean } | null)?.missed
  const q = useGet<Full>('/complaints/' + code, { refetchInterval: 30_000 })
  const { user } = useMe()
  usePage(q.data?.complaint.subject ?? t('complaints'))
  if (q.isPending) return <div className="page"><Loading /></div>
  if (!q.data) return <div className="page"><Problem error={q.error} retry={q.refetch} /></div>
  const { complaint: c, events, photos, mine, handles } = q.data
  const staff = handles && !mine
  return (
    <div className="page">
      <h1>{c.subject}</h1>
      <p className="meta"><StatusTag status={c.status} /> <span className="code">{c.code}</span> <span>{t(c.department)}</span></p>
      {missed && photos.length < 3 && <p className="problem">{t('photosFailed')}</p>}
      <Road status={c.status} events={events} dueAt={c.dueAt} />
      <div className="split">
        <div>
          <Actions key={c.status} data={q.data} />
          <h2>{t('history')}</h2>
          <Timeline events={events} />
        </div>
        <aside>
          <p className="text">{c.description}</p>
          <dl className="facts">
            <div><dt>{t('place')}</dt><dd>{c.location}{c.lat !== undefined && <><br /><a href={`https://www.openstreetmap.org/?mlat=${c.lat}&mlon=${c.lng}#map=17/${c.lat}/${c.lng}`} target="_blank" rel="noreferrer"><MapPin size={15} /> {t('showMap')}</a></>}</dd></div>
            <div><dt>{t('priority')}</dt><dd>{t(c.priority)}</dd></div>
            <div><dt>{t('submitted')}</dt><dd>{day(c.createdAt)}</dd></div>
            {!mine && <div><dt>{t('reportedBy')}</dt><dd>{c.citizen}{c.phone && <><br /><a href={'tel:' + c.phone.replace(/[^+\d]/g, '')}>{c.phone}</a></>}</dd></div>}
            {c.officer && <div><dt>{t('handledBy')}</dt><dd>{c.officer}</dd></div>}
          </dl>
          {[false, true].map((byStaff) => (
            <Photos key={String(byStaff)} code={c.code} title={byStaff ? 'staffPhotos' : 'photos'} photos={photos.filter((p) => p.byStaff === byStaff)} canAdd={c.status !== 'closed' && byStaff === staff && !!user} />
          ))}
        </aside>
      </div>
    </div>
  )
}

function Photos({ code, title, photos, canAdd }: { code: string; title: Key; photos: Photo[]; canAdd: boolean }) {
  const { t } = useLang()
  const add = useAct(async (file: File) => sendPhoto(code, await shrink(file)))
  if (!photos.length && !canAdd) return null
  return (
    <section className="photos">
      <h3>{t(title)}</h3>
      {photos.map((p) => { const src = `/api/complaints/${code}/photos/${p.id}`; return <a key={p.id} href={src} target="_blank" rel="noreferrer"><img src={src} alt={t(title)} loading="lazy" /></a> })}
      {canAdd && photos.length < 3 && (
        <label className="add"><Camera /> {t(add.isPending ? 'loading' : 'addPhoto')}
          <input type="file" accept="image/*" disabled={add.isPending} onChange={(e) => { const file = e.target.files?.[0]; if (file) add.mutate(file); e.target.value = '' }} /></label>
      )}
      <Problem error={add.error} />
    </section>
  )
}

function Actions({ data: { complaint: c, mine, handles } }: { data: Full }) {
  const { t } = useLang()
  const { user } = useMe()
  const { errors, check } = useCheck()
  const [form, setForm] = useState('')
  const [message, setMessage] = useState('')
  const [rating, setRating] = useState(0)
  const [department, setDepartment] = useState('')
  const act = useAct((a: Act) => api(`/complaints/${c.code}/act`, 'POST', a), () => { setForm(''); setMessage('') })
  if (c.status === 'closed') return null
  const open = c.status !== 'resolved'
  const show = (name: string) => { act.reset(); setForm(form === name ? '' : name) }
  const send = (a: Act, needsText: boolean) => (e: FormEvent) => { e.preventDefault(); if (!needsText || check({ message: [message, 1] })) act.mutate({ ...a, message }) }
  const box = (label: Key, lines = 3) => <Field label={t(label)} lines={lines} max={2000} speak value={message} onChange={setMessage} error={errors.message} />
  const button = (label: Key, disabled = false) => <><Problem error={act.error} /><div className="row"><Button type="submit" kind="dark" busy={act.isPending} disabled={disabled}>{t(label)}</Button><Button onClick={() => show('')}>{t('cancel')}</Button></div></>
  return (
    <section className="actions">
      {mine && c.status === 'resolved' && <h2>{t('isItSolved')}</h2>}
      <div className="row">
        {mine && c.status === 'resolved' && <><Button kind="green" aria-expanded={form === 'accept'} onClick={() => show('accept')}>{t('yesSolved')}</Button><Button aria-expanded={form === 'reopen'} onClick={() => show('reopen')}>{t('notSolved')}</Button></>}
        {handles && c.status === 'pending' && <Button kind="dark" busy={act.isPending && !form} onClick={() => act.mutate({ action: 'start' })}>{t('startWork')}</Button>}
        {c.status === 'escalated' && user?.role === 'admin' && <Button kind="dark" busy={act.isPending && !form} onClick={() => act.mutate({ action: 'start' })}>{t('moreTime')}</Button>}
        {handles && open && <><Button kind="green" aria-expanded={form === 'resolve'} onClick={() => show('resolve')}>{t('markSolved')}</Button><Button aria-expanded={form === 'transfer'} onClick={() => show('transfer')}>{t('transfer')}</Button></>}
        <Button aria-expanded={form === 'message'} onClick={() => show('message')}>{t('writeMessage')}</Button>
        {mine && open && <Button kind="plain" onClick={() => show('withdraw')}>{t('withdraw')}</Button>}
      </div>
      {!form && <Problem error={act.error} />}
      {form === 'accept' && <form onSubmit={send({ action: 'accept', rating }, false)}><Stars value={rating} onChange={setRating} />{box('feedback', 2)}{button('send', !rating)}</form>}
      {form === 'reopen' && <form onSubmit={send({ action: 'reopen' }, true)}>{box('whatIsWrong')}{button('notSolved')}</form>}
      {form === 'resolve' && <form onSubmit={send({ action: 'resolve' }, true)}>{box('whatDone')}{button('markSolved')}</form>}
      {form === 'message' && <form onSubmit={send({ action: 'message' }, true)}>{box('writeMessage')}{button('send')}</form>}
      {form === 'transfer' && (
        <form onSubmit={send({ action: 'transfer', department }, false)}>
          <div className="field"><label htmlFor="to">{t('department')}</label>
            <select id="to" value={department} onChange={(e) => setDepartment(e.target.value)}><option value="" />{CATEGORIES.filter((d) => d !== c.department).map((d) => <option key={d} value={d}>{t(d)}</option>)}</select></div>
          {button('transfer', !department)}
        </form>
      )}
      {form === 'withdraw' && <Ask text={t('withdrawAsk')} yes={t('withdraw')} busy={act.isPending} error={act.error} onClose={() => show('')} onYes={() => act.mutate({ action: 'withdraw' })} />}
    </section>
  )
}
