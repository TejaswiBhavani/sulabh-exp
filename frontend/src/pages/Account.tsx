import { Copy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { api, useAct } from '../api'
import { useLang } from '../i18n'
import { Button, Field, Problem, useCheck, usePage } from '../ui'

export function RecoveryCode({ code, onSaved }: { code: string; onSaved: () => void }) {
  const { t } = useLang()
  const [copied, setCopied] = useState(false)
  return (
    <div className="recovery" role="status">
      <h2>{t('codeTitle')}</h2>
      <p>{t('codeText')}</p>
      <p className="code">{code}</p>
      <div className="row">
        <Button onClick={() => navigator.clipboard.writeText(code).then(() => setCopied(true), () => {})}><Copy size={18} /> {t(copied ? 'copied' : 'copy')}</Button>
        <Button kind="dark" onClick={onSaved}>{t('codeSaved')}</Button>
      </div>
    </div>
  )
}

export function SignIn() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [params] = useSearchParams()
  const act = useAct(() => api('/auth/signin', 'POST', { email, password }))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ email: [email, 1], password: [password, 1] })) act.mutate() }
  usePage(t('signIn'))
  return (
    <div className="page form">
      <h1>{t('signIn')}</h1>
      <form noValidate onSubmit={send}>
        <Field label={t('email')} type="email" auto="username" value={email} onChange={setEmail} error={errors.email} />
        <Field label={t('password')} type="password" auto="current-password" value={password} onChange={setPassword} error={errors.password} />
        <Problem error={act.error} />
        <Button type="submit" kind="dark" busy={act.isPending}>{t('signIn')}</Button>
      </form>
      <p><Link to="/recover">{t('forgot')}</Link></p>
      <p>{t('noAccount')} <Link to={'/signup?' + params}>{t('signUp')}</Link></p>
    </div>
  )
}

/** After a new code is shown, the person goes on where they wanted to go. */
function useCodeStep(send: () => Promise<{ recoveryCode: string }>) {
  const [params] = useSearchParams()
  const [code, setCode] = useState('')
  const client = useQueryClient()
  const go = useNavigate()
  const act = useAct(send, (r) => setCode(r.recoveryCode))
  const next = params.get('next')
  return { act, code, done: () => { void client.invalidateQueries(); go(next && /^\/[\w-]/.test(next) ? next : '/complaints') } }
}

export function SignUp() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' })
  const [params] = useSearchParams()
  const { act, code, done } = useCodeStep(() => api('/auth/signup', 'POST', f))
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v })
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ name: [f.name, 1], email: [f.email, 1], password: [f.password, 8] })) act.mutate() }
  usePage(t('signUp'))
  if (code) return <div className="page form"><RecoveryCode code={code} onSaved={done} /></div>
  return (
    <div className="page form">
      <h1>{t('signUp')}</h1>
      <form noValidate onSubmit={send}>
        <Field label={t('name')} auto="name" max={80} value={f.name} onChange={set('name')} error={errors.name} />
        <Field label={t('email')} type="email" auto="username" max={254} value={f.email} onChange={set('email')} error={errors.email} />
        <Field label={t('phone')} type="tel" auto="tel" max={20} value={f.phone} onChange={set('phone')} />
        <Field label={t('password')} type="password" auto="new-password" value={f.password} onChange={set('password')} hint={t('passwordHint')} error={errors.password} />
        <Problem error={act.error} />
        <Button type="submit" kind="dark" busy={act.isPending}>{t('signUp')}</Button>
      </form>
      <p>{t('haveAccount')} <Link to={'/signin?' + params}>{t('signIn')}</Link></p>
    </div>
  )
}

export function Recover() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ email: '', code: '', password: '' })
  const { act, code, done } = useCodeStep(() => api('/auth/recover', 'POST', f))
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v })
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ email: [f.email, 1], code: [f.code, 1], password: [f.password, 8] })) act.mutate() }
  usePage(t('recoverTitle'))
  if (code) return <div className="page form"><RecoveryCode code={code} onSaved={done} /></div>
  return (
    <div className="page form">
      <h1>{t('recoverTitle')}</h1>
      <p>{t('recoverText')}</p>
      <form noValidate onSubmit={send}>
        <Field label={t('email')} type="email" auto="username" value={f.email} onChange={set('email')} error={errors.email} />
        <Field label={t('recoveryCode')} auto="off" value={f.code} onChange={set('code')} error={errors.code} />
        <Field label={t('newPassword')} type="password" auto="new-password" value={f.password} onChange={set('password')} hint={t('passwordHint')} error={errors.password} />
        <Problem error={act.error} />
        <Button type="submit" kind="dark" busy={act.isPending}>{t('setPassword')}</Button>
      </form>
    </div>
  )
}
