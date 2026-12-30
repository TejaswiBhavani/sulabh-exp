import { Bell, Globe, KeyRound, Lock, Save, Shield, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { api, useAct, useMe } from '../api'
import { IN_ENGLISH, LANGUAGES, useLang, type Lang } from '../i18n'
import { CATEGORY, ROLE } from '../labels'
import { Ask, Button, Check, Heading, Input, Page, Problem, Select, useCheck, usePage, useToastError } from '../ui'
import { NewPassword, passwordErrors, RecoveryCode } from './Auth'

const Head = ({ icon: Icon, children }: { icon: typeof User; children: string }) => <h2 className="text-lg font-semibold text-gray-900 flex items-center space-x-2"><Icon className="w-5 h-5 text-primary-600" /><span>{children}</span></h2>

export function Settings() {
  const { t, lang, setLang } = useLang()
  const { mail, user: me } = useMe()
  const user = me!
  const { errors, check } = useCheck()
  const [f, setF] = useState({ firstName: user.firstName, lastName: user.name.slice(user.firstName.length).trim(), phone: user.phone ?? '', emailUpdates: user.emailUpdates })
  const [language, setLanguage] = useState<Lang>(lang)
  const act = useAct(() => api('/me', 'PUT', f), () => { if (language !== lang) setLang(language); toast.success(t('Profile updated successfully!')) })
  usePage(t('Settings'))
  return (
    <Page width="max-w-3xl">
      <Heading title={t('User Settings')} text={t('Manage your profile and notification preferences')} />
      <div className="card mb-8">
        <Problem error={act.error} />
        <form noValidate className="space-y-6" onSubmit={(e) => { e.preventDefault(); if (check({ firstName: [f.firstName, 1] }, { phone: !!f.phone && !/^[+0-9 ()-]{7,20}$/.test(f.phone) && t('Please enter a valid phone number.') })) act.mutate() }}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-6">
              <Head icon={User}>{t('Personal Information')}</Head>
              <Input label={t('First Name')} autoComplete="given-name" maxLength={80} value={f.firstName} onValue={(firstName) => setF({ ...f, firstName })} error={errors.firstName} />
              <Input label={t('Last Name')} autoComplete="family-name" maxLength={80} value={f.lastName} onValue={(lastName) => setF({ ...f, lastName })} />
              <Input label={t('Username')} disabled value={user.username} className="bg-gray-50 text-gray-500" />
              <Input label={t('Email Address')} type="email" disabled value={user.email} className="bg-gray-50 text-gray-500" />
              <Input label={t('Phone Number')} type="tel" autoComplete="tel" maxLength={20} placeholder="+91 9876543210" value={f.phone} onValue={(phone) => setF({ ...f, phone })} error={errors.phone} hint={t('Shown to the staff who work on your complaint')} />
              <p className="text-sm text-gray-600">{t('Role')}: <span className="font-medium text-gray-900">{t(ROLE[user.role])}{user.department && `, ${t(CATEGORY[user.department])}`}</span></p>
            </div>
            <div className="space-y-6">
              <Head icon={Bell}>{t('Notification Preferences')}</Head>
              <Check checked disabled onValue={() => {}} text={t('Always on, at the bell in the menu')}>{t('Notifications in the app')}</Check>
              <Check checked={mail && f.emailUpdates} disabled={!mail || user.demo} onValue={(emailUpdates) => setF({ ...f, emailUpdates })} text={mail ? t('Receive updates about your complaints via email') : t('Email is not set up on this server yet.')}>{t('Email Notifications')}</Check>
              <Head icon={Globe}>{t('Language Preference')}</Head>
              <Select label={t('Preferred Language')} value={language} onValue={(v) => setLanguage(v as Lang)} options={(Object.keys(LANGUAGES) as Lang[]).map((l) => [l, `${LANGUAGES[l]} (${IN_ENGLISH[l]})`])} />
              <div className="bg-primary-50 border border-primary-100 rounded-lg p-4 flex items-start space-x-3"><Shield className="w-5 h-5 text-primary-600 mt-0.5 flex-shrink-0" /><div><h3 className="font-medium text-primary-900">{t('Data Privacy')}</h3><p className="text-sm text-primary-700">{t('Your personal information is protected and will only be used for communication related to your complaints and suggestions.')}</p></div></div>
            </div>
          </div>
          <div className="flex justify-end pt-6 border-t border-gray-200"><Button type="submit" icon={Save} busy={act.isPending}>{t('Save Settings')}</Button></div>
        </form>
      </div>
      {user.demo ? <p className="text-gray-600 text-sm">{t('Password and account settings are not available in the demo.')}</p> : <div className="space-y-8"><Password /><NewCode /><Delete /></div>}
    </Page>
  )
}

function Password() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [again, setAgain] = useState('')
  const act = useAct(() => api('/me/password', 'POST', { current, password }), () => { setCurrent(''); setPassword(''); setAgain(''); toast.success(t('Password changed')) })
  return (
    <form noValidate className="card space-y-4" onSubmit={(e) => { e.preventDefault(); if (check({ current: [current, 1], password: [password, 1], again: [again, 1] }, passwordErrors(t, password, again))) act.mutate() }}>
      <Head icon={Lock}>{t('Change Password')}</Head>
      <Problem error={act.error} />
      <Input label={t('Current Password')} type="password" autoComplete="current-password" value={current} onValue={setCurrent} error={errors.current} />
      <NewPassword label={t('New Password')} value={password} again={again} onValue={setPassword} onAgain={setAgain} errors={errors} />
      <div className="flex justify-end"><Button type="submit" busy={act.isPending}>{t('Change Password')}</Button></div>
    </form>
  )
}

function NewCode() {
  const { t } = useLang()
  const { errors, check } = useCheck()
  const [password, setPassword] = useState('')
  const act = useAct(() => api<{ recoveryCode: string }>('/me/recovery', 'POST', { password }), () => setPassword(''))
  if (act.data) return <RecoveryCode code={act.data.recoveryCode} onDone={() => act.reset()} />
  return (
    <form noValidate className="card space-y-4" onSubmit={(e) => { e.preventDefault(); if (check({ password: [password, 1] })) act.mutate() }}>
      <Head icon={KeyRound}>{t('New Recovery Code')}</Head>
      <p className="text-gray-600">{t('Lost your recovery code? Get a new one here. The old one stops working.')}</p>
      <Problem error={act.error} />
      <Input label={t('Current Password')} type="password" autoComplete="current-password" value={password} onValue={setPassword} error={errors.password} />
      <div className="flex justify-end"><Button type="submit" className="btn-outline" busy={act.isPending}>{t('Get a New Code')}</Button></div>
    </form>
  )
}

function Delete() {
  const { t } = useLang()
  const go = useNavigate()
  const say = useToastError()
  const { errors, check } = useCheck()
  const [password, setPassword] = useState('')
  const [ask, setAsk] = useState(false)
  const act = useAct(async () => { await api('/me/delete', 'POST', { password }); go('/') }, () => { toast.success(t('Your account has been deleted')) })
  return (
    <form noValidate className="card space-y-4" onSubmit={(e) => { e.preventDefault(); if (check({ password: [password, 1] })) setAsk(true) }}>
      <Head icon={Trash2}>{t('Delete Account')}</Head>
      <p className="text-gray-600">{t('This deletes your account with all your complaints, suggestions, comments and files. It cannot be undone.')}</p>
      <Input label={t('Current Password')} type="password" autoComplete="current-password" value={password} onValue={setPassword} error={errors.password} />
      <div className="flex justify-end"><Button type="submit" className="bg-error-600 hover:bg-error-700 text-white font-medium py-2 px-4 rounded-lg">{t('Delete Account')}</Button></div>
      {ask && <Ask text={t('Do you really want to delete your account for good?')} yes={t('Delete Account')} busy={act.isPending} onYes={() => act.mutate(undefined, { onError: (e) => { setAsk(false); say(e) } })} onClose={() => setAsk(false)} />}
    </form>
  )
}
