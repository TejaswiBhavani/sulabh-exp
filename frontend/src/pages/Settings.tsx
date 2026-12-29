import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, useAct, useMe } from '../api'
import { useLang } from '../i18n'
import { Button, Field, Problem, useCheck, usePage } from '../ui'
import { RecoveryCode } from './Account'

export function Settings() {
  const { t } = useLang()
  const user = useMe().user!
  usePage(t('settings'))
  return (
    <div className="page form">
      <h1>{t('settings')}</h1>
      <Profile />
      {user.demo ? <p className="hint">{t('errNotInDemo')}</p> : <><Password /><NewCode /><Delete /></>}
    </div>
  )
}

function Profile() {
  const { t } = useLang()
  const user = useMe().user!
  const { errors, check } = useCheck()
  const [f, setF] = useState({ name: user.name, phone: user.phone ?? '' })
  const act = useAct(() => api('/me', 'PUT', f))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ name: [f.name, 1] })) act.mutate() }
  return (
    <form noValidate onSubmit={send} onChange={() => act.reset()}>
      <h2>{t('profile')}</h2>
      <p className="hint">{user.email} · {t(user.role)}{user.department && `, ${t(user.department)}`}</p>
      <Field label={t('name')} auto="name" max={80} value={f.name} onChange={(name) => setF({ ...f, name })} error={errors.name} />
      <Field label={t('phone')} type="tel" auto="tel" max={20} value={f.phone} onChange={(phone) => setF({ ...f, phone })} />
      <Problem error={act.error} />
      <div className="row"><Button type="submit" busy={act.isPending}>{t('save')}</Button>{act.isSuccess && <span role="status" className="good">{t('saved')}</span>}</div>
    </form>
  )
}

function Password() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ current: '', password: '' })
  const act = useAct(() => api('/me/password', 'POST', f), () => setF({ current: '', password: '' }))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ current: [f.current, 1], password: [f.password, 8] })) act.mutate() }
  return (
    <form noValidate onSubmit={send}>
      <h2>{t('changePassword')}</h2>
      <Field label={t('currentPassword')} type="password" auto="current-password" value={f.current} onChange={(current) => setF({ ...f, current })} error={errors.current} />
      <Field label={t('newPassword')} type="password" auto="new-password" value={f.password} onChange={(password) => setF({ ...f, password })} hint={t('passwordHint')} error={errors.password} />
      <Problem error={act.error} />
      <div className="row"><Button type="submit" busy={act.isPending}>{t('changePassword')}</Button>{act.isSuccess && <span role="status" className="good">{t('saved')}</span>}</div>
    </form>
  )
}

function NewCode() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [password, setPassword] = useState('')
  const act = useAct(() => api<{ recoveryCode: string }>('/me/recovery', 'POST', { password }), () => setPassword(''))
  if (act.data) return <RecoveryCode code={act.data.recoveryCode} onSaved={() => act.reset()} />
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (check({ password: [password, 1] })) act.mutate() }}>
      <h2>{t('newCode')}</h2>
      <p>{t('newCodeText')}</p>
      <Field label={t('currentPassword')} type="password" auto="current-password" value={password} onChange={setPassword} error={errors.password} />
      <Problem error={act.error} />
      <Button type="submit" busy={act.isPending}>{t('newCode')}</Button>
    </form>
  )
}

function Delete() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [password, setPassword] = useState('')
  const act = useAct(async () => { await api('/me/delete', 'POST', { password }); go('/') })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (check({ password: [password, 1] })) act.mutate() }}>
      <h2>{t('deleteAccount')}</h2>
      <p>{t('deleteText')}</p>
      <Field label={t('currentPassword')} type="password" auto="current-password" value={password} onChange={setPassword} error={errors.password} />
      <Problem error={act.error} />
      <Button type="submit" kind="danger" busy={act.isPending}>{t('deleteAccount')}</Button>
    </form>
  )
}
