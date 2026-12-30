import { ArrowRight, BarChart3, CheckCircle, Clock, FileText, Globe, Search, Shield, TrendingUp, Users, AlertTriangle, Star } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PRIORITIES, useGet, useMe, type Stats } from '../api'
import { useLang } from '../i18n'
import { CATEGORY } from '../labels'
import { ISSUES } from '../layout'
import { Heading, Loading, Page, Problem, Rich, gaps, Stat, TH, usePage } from '../ui'

const rate = (s: Stats) => (s.received ? Math.round((s.resolved / s.received) * 100) + '%' : '–')

export function Home() {
  const { t, num } = useLang()
  const { user } = useMe()
  const { data } = useGet<Stats>('/stats')
  usePage('SULABH')
  const features = [
    [FileText, t('Easy to Use'), t('Simple and intuitive interface designed for all users')],
    [Clock, t('Real-time Tracking'), t('Track your complaint status in real-time with notifications')],
    [Globe, t('Multi-language Support'), t('Available in multiple Indian languages for better accessibility')],
    [Shield, t('Secure & Private'), t('Only you and the responsible staff can read your complaint')],
  ] as const
  const stats = [
    [t('Total Complaints Resolved'), data && num(data.resolved), CheckCircle], [t('Active Users'), data && num(data.users), Users],
    [t('Average Resolution Time'), data && (data.days === undefined ? '–' : t('{n} days', { n: num(data.days) })), Clock], [t('Success Rate'), data && rate(data), TrendingUp],
  ] as const
  return (
    <div className="min-h-screen">
      <section className="bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
          <h1 className="text-4xl md:text-6xl font-bold mb-6 animate-fade-in">SULABH</h1>
          <p className="text-xl md:text-2xl mb-4 text-primary-100 animate-fade-in">{t('Online Grievance Redressal System')}</p>
          <p className="text-lg mb-12 text-primary-100 max-w-3xl mx-auto animate-fade-in">{t('Easy and accessible platform for citizens to submit and track grievances')}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center animate-slide-up">
            <Link to="/submit-complaint" className="bg-white text-primary-600 hover:bg-gray-100 font-semibold py-4 px-8 rounded-lg transition-all duration-200 transform hover:scale-105 flex items-center space-x-2"><FileText className="w-5 h-5" /><span>{t('Submit a Complaint')}</span><ArrowRight className="w-4 h-4" /></Link>
            <Link to="/track" className="border-2 border-white text-white hover:bg-white hover:text-primary-600 font-semibold py-4 px-8 rounded-lg transition-all duration-200 transform hover:scale-105 flex items-center space-x-2"><Search className="w-5 h-5" /><span>{t('Track Your Complaint')}</span></Link>
          </div>
        </div>
      </section>
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
          {stats.map(([label, value, Icon]) => (
            <div key={label} className="text-center p-6 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors duration-200"><Icon className="w-8 h-8 text-primary-600 mx-auto mb-4" /><div className="text-3xl font-bold text-gray-900 mb-2">{value ?? '…'}</div><div className="text-gray-600">{label}</div></div>
          ))}
        </div>
      </section>
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">{t('Key Features')}</h2>
            <p className="text-xl text-gray-600 max-w-3xl mx-auto">{t('Designed with citizens in mind, SULABH provides a comprehensive platform for grievance management')}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {features.map(([Icon, title, text]) => (
              <div key={title} className="bg-white p-8 rounded-xl shadow-sm hover:shadow-md transition-shadow duration-200 text-center">
                <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-6"><Icon className="w-8 h-8 text-primary-600" /></div>
                <h3 className="text-xl font-semibold text-gray-900 mb-4">{title}</h3><p className="text-gray-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      <section className="py-20 bg-secondary-600 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-6">{t('Ready to Submit Your Complaint?')}</h2>
          <p className="text-xl mb-8 text-secondary-100 max-w-2xl mx-auto">{t('Create an account, describe the problem and follow every step until it is solved')}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to={user ? '/submit-complaint' : '/signup'} className="bg-white text-secondary-600 hover:bg-gray-100 font-semibold py-4 px-8 rounded-lg transition-all duration-200 transform hover:scale-105">{t('Get Started Today')}</Link>
            <Link to="/public-dashboard" className="border-2 border-white text-white hover:bg-white hover:text-secondary-600 font-semibold py-4 px-8 rounded-lg transition-all duration-200 transform hover:scale-105"><BarChart3 className="w-5 h-5 inline mr-2" />{t('Public Dashboard')}</Link>
          </div>
        </div>
      </section>
    </div>
  )
}

/** Counted from the complaints on this site. Shows nobody's name or text. */
export function PublicDashboard() {
  const { t, num, month } = useLang()
  const { data, error, refetch } = useGet<Stats>('/stats')
  usePage(t('Public Dashboard'))
  const most = Math.max(1, ...(data?.months ?? []).flatMap((m) => [m.received, m.resolved]))
  return (
    <Page>
      <Heading title={t('Public Dashboard')} text={t('How complaints are being handled, counted live and without any personal details')} />
      <Problem error={error} retry={refetch} />
      {!data && !error && <Loading />}
      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            <Stat label={t('Total Complaints')} value={num(data.received)} icon={FileText} />
            <Stat label={t('Resolved')} value={num(data.resolved)} icon={CheckCircle} tone="success" />
            <Stat label={t('Still Open')} value={num(data.open)} icon={Clock} tone="warning" />
            <Stat label={t('Overdue')} value={num(data.late)} icon={AlertTriangle} tone="error" />
            <Stat label={t('Average Resolution Time')} value={data.days === undefined ? '–' : t('{n} days', { n: num(data.days) })} icon={TrendingUp} tone="secondary" />
            <Stat label={t('Average Rating')} value={data.rating === undefined ? '–' : `${num(data.rating)}/5`} icon={Star} />
          </div>
          <div className="card mb-8">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">{t('Complaints per Month')}</h2>
            <div className="flex space-x-6 text-sm text-gray-600 mb-4">
              <span className="flex items-center"><span className="w-3 h-3 rounded-sm bg-primary-600 mr-2" />{t('Submitted')}</span><span className="flex items-center"><span className="w-3 h-3 rounded-sm bg-secondary-600 mr-2" />{t('Resolved')}</span>
            </div>
            <div className="flex items-end justify-between space-x-2">
              {data.months.map((m) => (
                <div key={m.month} className="flex-1 text-center min-w-0">
                  <div className="h-40 flex items-end justify-center space-x-1">
                    {([[m.received, 'bg-primary-600'], [m.resolved, 'bg-secondary-600']] as const).map(([n, color]) => (
                      <div key={color} className="w-5 sm:w-8 h-full flex flex-col justify-end"><span className="text-xs text-gray-600">{n}</span><div className={`${color} rounded-t`} style={{ height: `${(n / most) * 85}%` }} /></div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-2">{month(m.month)}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">{t('Departments')}</h2>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50"><tr>{[t('Department'), t('Total Complaints'), t('Resolved'), t('Overdue'), t('Average Resolution Time')].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                <tbody className="bg-white divide-y divide-gray-200 text-sm text-gray-900">
                  {data.departments.map((d) => <tr key={d.department}><td className="px-6 py-4 font-medium">{t(CATEGORY[d.department])}</td><td className="px-6 py-4">{d.received}</td><td className="px-6 py-4">{d.resolved}</td><td className="px-6 py-4">{d.late}</td><td className="px-6 py-4">{d.days === undefined ? '–' : t('{n} days', { n: num(d.days) })}</td></tr>)}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Page>
  )
}

export function Info({ page }: { page: 'help' | 'privacy' | 'terms' | 'contact' }) {
  const { t } = useLang()
  const link = <a className="text-primary-600 hover:text-primary-700 underline" href={ISSUES}>GitHub</a>
  const pages = {
    help: [t('Help Center'), t('How SULABH works, step by step'), [
      [t('How do I submit a complaint?'), t('Create an account, choose "Submit Complaint", pick a category and describe what is wrong and where. You can speak instead of typing, and add photos or documents.')],
      [t('Who receives it?'), t('The department for that category is told at once. If it belongs to another department, the staff send it on.')],
      [t('How long does it take?'), t('The department has {low} days for low, {medium} for medium, {high} for high and {urgent} for urgent complaints. After that the complaint goes to the administrator automatically.', PRIORITIES)],
      [t('What if the problem is not really solved?'), t('Open the complaint and choose "Not solved". It goes back to the department with your message. If it is solved, you can accept it and rate the work.')],
      [t('Can others see my complaint?'), t('No. With the complaint ID anybody can see its status and dates, but not your name, your text or the place.')],
      [t('I forgot my password'), t('Choose "Forgot password?" on the login page and use the recovery code you were given when you signed up.')],
    ]],
    privacy: [t('Privacy Policy'), t('What is stored and who can see it'), [
      [t('What we store'), t('Your name, username, email, phone number if you give one, and what you write and upload. Your password is only stored in a scrambled form that cannot be read back.')],
      [t('Who can see it'), t('Your complaints are seen by you, the responsible department and the administrators. Suggestions and comments are public and show your name.')],
      [t('Photos'), t('The hidden place and time inside a photo are removed before it is sent.')],
      [t('Cookies'), t('There is one cookie, which keeps you signed in. There are no ads and no tracking.')],
      [t('Voice input'), t('If you use voice input, your browser may send the sound to its maker to turn it into text. We do not receive or keep the recording.')],
      [t('Deleting your data'), t('You can delete your account in the settings. Your complaints, suggestions and files are deleted with it.')],
    ]],
    terms: [t('Terms of Service'), t('The rules for using this site'), [
      [t('What this site is'), t('SULABH is a student project that shows how online grievance redressal can work. It is not run by any government, and complaints here do not reach real authorities.')],
      [t('In an emergency'), t('Do not use this site for emergencies. In India, call 112.')],
      [t('What you may write'), t("Write only what is true, respect other people, and do not publish anybody else's private details.")],
      [t('Your account'), t('Keep your password and recovery code to yourself. Accounts that are misused can be switched off.')],
      [t('No guarantee'), t('The site is offered free of charge and as it is. It can change or stop at any time.')],
    ]],
    contact: [t('Contact Us'), t('Questions, problems and ideas about this site'), [
      [t('Write to us'), <Rich key="c" text={t('Open an issue on {github}. It is public, so please leave out private details.', gaps('github'))} parts={{ github: link }} />],
      [t('About a complaint'), t('Open the complaint and send a message there. It reaches the department that is working on it.')],
      [t('For real grievances in India'), <Rich key="p" text={t('Use the official government portal {portal}.', gaps('portal'))} parts={{ portal: <a className="text-primary-600 hover:text-primary-700 underline" href="https://pgportal.gov.in/">CPGRAMS</a> }} />],
    ]],
  } as const
  const [title, text, parts] = pages[page]
  usePage(title)
  return (
    <Page width="max-w-3xl">
      <Heading title={title} text={text} />
      <div className="card space-y-6">{parts.map(([q, a]) => <div key={q}><h2 className="text-lg font-semibold text-gray-900 mb-2">{q}</h2><p className="text-gray-700 leading-relaxed">{a}</p></div>)}</div>
    </Page>
  )
}
