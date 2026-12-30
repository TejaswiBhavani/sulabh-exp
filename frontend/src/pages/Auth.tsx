import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Copy, KeyRound, Lock, Mail, Phone, User } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, useAct, useMe } from '../api'
import { useLang } from '../i18n'
import { start } from '../layout'
import { Alert, Button, Check, gaps, Input, Problem, Rich, useCheck, usePage } from '../ui'

const LINK = 'text-primary-600 hover:text-primary-500'
/** Only addresses inside this site */
const inside = (next: string | null) => (next && /^\/[\w-]/.test(next) ? next : null)
const remember = (on: boolean) => { try { if (on) localStorage.setItem('sulabh_remember', '1'); else localStorage.removeItem('sulabh_remember') } catch { /* storage is off */ } }

const Frame = ({ title, text, head, sub, children }: { title: string; text: string; head: string; sub: string; children: ReactNode }) => {
  usePage(title)
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center"><img src="/favicon.svg" alt="" className="w-16 h-16 mx-auto" /><h1 className="mt-6 text-3xl font-bold text-gray-900">{title}</h1><p className="mt-2 text-sm text-gray-600">{text}</p></div>
        <div className="w-full max-w-md mx-auto"><div className="text-center mb-8"><h2 className="text-2xl font-bold text-gray-900">{head}</h2><p className="text-gray-600 mt-2">{sub}</p></div>{children}</div>
      </div>
    </div>
  )
}

const RULES: ((p: string) => boolean)[] = [
  (p) => p.length >= 8, (p) => /\d/.test(p), (p) => /[^\p{L}\p{N}\s]/u.test(p), (p) => /\p{Lu}/u.test(p),
]
const strong = (p: string) => RULES.slice(0, 3).every((ok) => ok(p))
const LEVELS = [['Weak', 'bg-error-500'], ['Weak', 'bg-error-500'], ['Fair', 'bg-warning-500'], ['Good', 'bg-secondary-500'], ['Strong', 'bg-success-500']] as const

/** A new password twice, with the strength meter. */
export function NewPassword({ value, again, onValue, onAgain, errors, label }: { value: string; again: string; onValue: (v: string) => void; onAgain: (v: string) => void; errors: Record<string, string>; label?: string }) {
  const { t } = useLang()
  const n = RULES.filter((ok) => ok(value)).length
  const names = [t('At least 8 characters'), t('At least one number'), t('At least one special character'), t('At least one uppercase letter (recommended)')]
  const level = { Weak: t('Weak'), Fair: t('Fair'), Good: t('Good'), Strong: t('Strong') }[LEVELS[n]![0]]
  return (
    <>
      <div>
        <Input label={label ?? t('Password')} type="password" icon={Lock} autoComplete="new-password" placeholder={t('Create a password')} value={value} onValue={onValue} error={errors.password} />
        {value && (
          <div className="mt-2">
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden"><div className={`h-full ${LEVELS[n]![1]} transition-all duration-300`} style={{ width: `${(n / 4) * 100}%` }} /></div>
            <p className="text-xs text-gray-600 mt-1">{t('Password strength:')} <span className="font-medium">{level}</span></p>
            <ul className="text-xs text-gray-600 mt-2 space-y-1">{names.map((name, i) => <li key={name} className={RULES[i]!(value) ? 'text-success-600' : ''}>• {name}</li>)}</ul>
          </div>
        )}
      </div>
      <Input label={t('Confirm Password')} type="password" icon={Lock} autoComplete="new-password" placeholder={t('Confirm your password')} value={again} onValue={onAgain} error={errors.again} />
    </>
  )
}
export const passwordErrors = (t: (s: string) => string, password: string, again: string) => ({
  password: !strong(password) && t('Use at least 8 characters with a number and a special character.'), again: password !== again && t("Passwords don't match"),
})

export function RecoveryCode({ code, onDone }: { code: string; onDone: () => void }) {
  const { t } = useLang()
  const copy = () => navigator.clipboard.writeText(code).then(() => toast.success(t('Copied')), () => toast.error(t('Copying failed. Please write it down.')))
  return (
    <div className="card text-center" role="status">
      <KeyRound className="w-10 h-10 text-primary-600 mx-auto mb-3" />
      <h3 className="text-lg font-semibold text-gray-900 mb-2">{t('Save your recovery code')}</h3>
      <p className="text-gray-600 text-sm mb-4">{t('If you forget your password, this code lets you back in. It is shown only once.')}</p>
      <p className="font-mono text-lg font-semibold bg-primary-50 border border-primary-200 rounded-lg p-3 mb-4 break-words select-all" data-code>{code}</p>
      <div className="flex flex-wrap justify-center gap-3"><Button className="btn-outline" icon={Copy} onClick={copy}>{t('Copy')}</Button><Button onClick={onDone}>{t('I have saved it')}</Button></div>
    </div>
  )
}

export function Login() {
  const { t } = useLang()
  const { user } = useMe()
  const [params] = useSearchParams()
  const message = (useLocation().state as { message?: string } | null)?.message
  const { errors, check } = useCheck()
  const [f, setF] = useState({ email: '', password: '', remember: false })
  const act = useAct(() => api('/auth/signin', 'POST', f), () => remember(f.remember))
  const send = (e: FormEvent) => { e.preventDefault(); if (check({ email: [f.email, 1], password: [f.password, 1] })) act.mutate() }
  if (user) return <Navigate to={inside(params.get('next')) ?? start(user.role)} replace />
  return (
    <Frame title={t('Login to SULABH')} text={t('Welcome back to SULABH')} head={t('Welcome Back')} sub={t('Sign in to your SULABH account')}>
      {message && <Alert kind="success">{message}</Alert>}
      <Problem error={act.error} />
      <form noValidate onSubmit={send} className="space-y-6">
        <Input label={t('Email or Username')} icon={User} autoComplete="username" autoCapitalize="none" placeholder={t('Enter your email or username')} value={f.email} onValue={(email) => setF({ ...f, email })} error={errors.email} />
        <Input label={t('Password')} type="password" icon={Lock} autoComplete="current-password" placeholder={t('Enter your password')} value={f.password} onValue={(password) => setF({ ...f, password })} error={errors.password}
          extra={<Link to="/forgot-password" className={LINK + ' text-sm'}>{t('Forgot password?')}</Link>} />
        <Check checked={f.remember} onValue={(on) => setF({ ...f, remember: on })}>{t('Remember me')}</Check>
        <Button type="submit" busy={act.isPending} className="btn-primary w-full">{t('Sign In')}</Button>
        <p className="text-center text-sm text-gray-600">{t("Don't have an account?")} <Link to={'/signup?' + params} className={LINK + ' font-medium'}>{t('Sign up here')}</Link></p>
      </form>
    </Frame>
  )
}

export function SignUp() {
  const { t } = useLang()
  const { user } = useMe()
  const go = useNavigate()
  const client = useQueryClient()
  const [params] = useSearchParams()
  const { errors, check } = useCheck()
  const [f, setF] = useState({ firstName: '', lastName: '', username: '', email: '', phone: '', password: '' })
  const [again, setAgain] = useState('')
  const [agree, setAgree] = useState(false)
  const [code, setCode] = useState('')
  const act = useAct(() => api<{ recoveryCode: string }>('/auth/signup', 'POST', f), (r) => { remember(true); setCode(r.recoveryCode) })
  const set = (key: keyof typeof f) => (v: string) => setF({ ...f, [key]: v })
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (check({ firstName: [f.firstName, 1], lastName: [f.lastName, 1], username: [f.username, 3], email: [f.email, 1], password: [f.password, 1], again: [again, 1] }, {
      username: !/^\w{3,30}$/.test(f.username) && t('Use only letters, numbers and _'), email: !/^\S+@\S+\.\S+$/.test(f.email.trim()) && t('Please enter a valid email address.'),
      phone: !!f.phone && !/^[+0-9 ()-]{7,20}$/.test(f.phone) && t('Please enter a valid phone number.'), ...passwordErrors(t, f.password, again), agree: !agree && t('You must agree to the terms and conditions.'),
    })) act.mutate()
  }
  const text = t('Join SULABH to submit and track your grievances')
  if (code) return (
    <Frame title={t('Create Account')} text={text} head={t('Account created successfully!')} sub={t('One last step before you start')}>
      <RecoveryCode code={code} onDone={() => { void client.invalidateQueries(); go(inside(params.get('next')) ?? '/dashboard') }} />
    </Frame>
  )
  if (user && !act.isPending && !act.data) return <Navigate to={start(user.role)} replace />
  return (
    <Frame title={t('Create Account')} text={text} head={t('Create Your Account')} sub={text}>
      <Problem error={act.error} />
      <form noValidate onSubmit={send} className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <Input label={t('First Name')} icon={User} autoComplete="given-name" maxLength={80} placeholder={t('First Name')} value={f.firstName} onValue={set('firstName')} error={errors.firstName} />
          <Input label={t('Last Name')} autoComplete="family-name" maxLength={80} placeholder={t('Last Name')} value={f.lastName} onValue={set('lastName')} error={errors.lastName} />
        </div>
        <Input label={t('Username')} icon={User} autoComplete="username" autoCapitalize="none" maxLength={30} placeholder={t('Choose a username')} value={f.username} onValue={set('username')} error={errors.username} />
        <Input label={t('Email Address')} type="email" icon={Mail} autoComplete="email" maxLength={254} placeholder={t('Enter your email')} value={f.email} onValue={set('email')} error={errors.email} />
        <Input label={`${t('Phone Number')} (${t('Optional')})`} type="tel" icon={Phone} autoComplete="tel" maxLength={20} placeholder="+91 9876543210" value={f.phone} onValue={set('phone')} error={errors.phone} />
        <NewPassword value={f.password} again={again} onValue={set('password')} onAgain={setAgain} errors={errors} />
        <div>
          <Check checked={agree} onValue={setAgree}>
            <Rich text={t('I agree to the {terms} and the {privacy}', gaps('terms', 'privacy'))} parts={{ terms: <Link to="/terms" target="_blank" className={LINK}>{t('Terms of Service')}</Link>, privacy: <Link to="/privacy" target="_blank" className={LINK}>{t('Privacy Policy')}</Link> }} />
          </Check>
          {errors.agree && <p className="mt-1 text-sm text-error-600">{errors.agree}</p>}
        </div>
        <Button type="submit" busy={act.isPending} className="btn-primary w-full">{t('Create Account')}</Button>
        <p className="text-center text-sm text-gray-600">{t('Already have an account?')} <Link to={'/login?' + params} className={LINK + ' font-medium'}>{t('Sign in here')}</Link></p>
      </form>
    </Frame>
  )
}

const BackToLogin = () => { const { t } = useLang(); return <p className="text-center"><Link to="/login" className={LINK + ' text-sm font-medium'}>{t('Back to Login')}</Link></p> }

/** With the recovery code always, and by email once the server can send emails. */
export function ForgotPassword() {
  const { t } = useLang()
  const { mail } = useMe()
  const go = useNavigate()
  const client = useQueryClient()
  const { errors, check } = useCheck()
  const [byMail, setByMail] = useState(true)
  const [f, setF] = useState({ email: '', code: '', password: '' })
  const [again, setAgain] = useState('')
  const link = useAct(() => api('/auth/forgot', 'POST', { email: f.email }), () => { toast.success(t('Password reset email sent!')) })
  const act = useAct(() => api<{ recoveryCode: string }>('/auth/recover', 'POST', f), () => remember(false))
  const email = (label: string) => <Input label={label} icon={Mail} autoComplete="username" autoCapitalize="none" placeholder={t('Enter your email')} value={f.email} onValue={(v) => setF({ ...f, email: v })} error={errors.email} />
  const title = t('Forgot Password'), head = t('Reset Your Password'), text = t('Get back into your account')
  const swap = mail && <button type="button" onClick={() => setByMail(!byMail)} className={LINK + ' text-sm font-medium block mx-auto'}>{byMail ? t('Use your recovery code instead') : t('Get a link by email instead')}</button>
  if (act.data) return <Frame title={title} text={text} head={t('Password reset successfully!')} sub={t('Your old code no longer works. Here is a new one.')}><RecoveryCode code={act.data.recoveryCode} onDone={() => { void client.invalidateQueries(); go('/dashboard') }} /></Frame>
  if (mail && byMail) return (
    <Frame title={title} text={text} head={head} sub={t("Enter your email address and we'll send you a link to reset your password")}>
      <Problem error={link.error} />
      {link.isSuccess ? (
        <div className="text-center">
          <Alert kind="success">{t('If there is an account with this address, the email is on its way. Please check your inbox and your spam folder.')}</Alert>
          <Link to="/login" className="btn-outline inline-flex items-center space-x-2"><ArrowLeft className="w-4 h-4" /><span>{t('Back to Login')}</span></Link>
        </div>
      ) : (
        <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (check({ email: [f.email, 1] })) link.mutate() }}>
          {email(t('Email Address'))}
          <Button type="submit" busy={link.isPending} className="btn-primary w-full">{t('Send Reset Link')}</Button>
          {swap}<BackToLogin />
        </form>
      )}
    </Frame>
  )
  return (
    <Frame title={title} text={text} head={head} sub={t('Enter the recovery code you were given when you signed up, and choose a new password')}>
      <Problem error={act.error} />
      <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (check({ email: [f.email, 1], code: [f.code, 1], password: [f.password, 1], again: [again, 1] }, passwordErrors(t, f.password, again))) act.mutate() }}>
        {email(t('Email or Username'))}
        <Input label={t('Recovery Code')} icon={KeyRound} autoComplete="off" placeholder={t('Enter your recovery code')} value={f.code} onValue={(code) => setF({ ...f, code })} error={errors.code} />
        <NewPassword label={t('New Password')} value={f.password} again={again} onValue={(password) => setF({ ...f, password })} onAgain={setAgain} errors={errors} />
        <Button type="submit" busy={act.isPending} className="btn-primary w-full">{t('Reset Password')}</Button>
        {swap}<BackToLogin />
      </form>
    </Frame>
  )
}

/** Opened from the link in the email. The secret after # is never sent along with the address. */
export function ResetPassword() {
  const { t } = useLang()
  const go = useNavigate()
  const { errors, check } = useCheck()
  const [token] = useState(() => location.hash.slice(1))
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const act = useAct(() => api('/auth/reset', 'POST', { token, password }), () => { toast.success(t('Password reset successfully!')); go('/login', { state: { message: t('Your password has been reset. You can now log in with your new password.') } }) })
  if (!token) return <Navigate to="/forgot-password" replace />
  return (
    <Frame title={t('Reset Password')} text={t('Get back into your account')} head={t('Reset Your Password')} sub={t('Create a new secure password for your account')}>
      <Problem error={act.error} />
      <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (check({ password: [password, 1], again: [again, 1] }, passwordErrors(t, password, again))) act.mutate() }}>
        <NewPassword label={t('New Password')} value={password} again={again} onValue={setPassword} onAgain={setAgain} errors={errors} />
        <Button type="submit" busy={act.isPending} className="btn-primary w-full">{t('Reset Password')}</Button>
        <BackToLogin />
      </form>
    </Frame>
  )
}
