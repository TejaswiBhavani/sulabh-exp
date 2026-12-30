import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useMe, type Role } from './api'
import { useLang } from './i18n'
import { Layout, NotificationsPage, start } from './layout'
import { Loading, Missing } from './ui'
import { ForgotPassword, Login, ResetPassword, SignUp } from './pages/Auth'
import { ComplaintDetails } from './pages/ComplaintDetails'
import { Complaints, Dashboard, SubmitComplaint, Track } from './pages/Complaints'
import { Home, Info, PublicDashboard } from './pages/Home'
import { CampaignPage, Campaigns, NgoDashboard } from './pages/Ngo'
import { Settings } from './pages/Settings'
import { AdminDashboard, AuthorityDashboard } from './pages/Staff'
import { SubmitSuggestion, SuggestionDetails, Suggestions } from './pages/Suggestions'

// The charts are only needed here
const Reports = lazy(() => import('./pages/Reports'))

/** Pages that need an account, and sometimes one of some roles. */
function Only({ roles }: { roles?: Role[] }) {
  const { user } = useMe()
  const { pathname } = useLocation()
  if (!user) return <Navigate to={'/login?next=' + encodeURIComponent(pathname)} replace />
  return roles && !roles.includes(user.role) ? <Navigate to={start(user.role)} replace /> : <Outlet />
}

function NotFound() {
  const { t } = useLang()
  return <Missing title={t('Page Not Found')} text={t("The page you're looking for doesn't exist.")} to="/" back={t('Back to Home')} />
}

export function App() {
  return (
    <Suspense fallback={<Loading page />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="login" element={<Login />} />
          <Route path="signup" element={<SignUp />} />
          <Route path="forgot-password" element={<ForgotPassword />} />
          <Route path="reset-password" element={<ResetPassword />} />
          <Route path="track" element={<Track />} />
          <Route path="track/:id" element={<Track />} />
          <Route path="suggestions" element={<Suggestions />} />
          <Route path="suggestion/:id" element={<SuggestionDetails />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="ngo/campaign/:id" element={<CampaignPage />} />
          <Route path="public-dashboard" element={<PublicDashboard />} />
          {(['help', 'privacy', 'terms', 'contact'] as const).map((p) => <Route key={p} path={p} element={<Info page={p} />} />)}
          <Route element={<Only />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="complaints" element={<Complaints />} />
            <Route path="complaint/:id" element={<ComplaintDetails />} />
            <Route path="submit-complaint" element={<SubmitComplaint />} />
            <Route path="submit-suggestion" element={<SubmitSuggestion />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route element={<Only roles={['ngo']} />}><Route path="ngo" element={<NgoDashboard />} /></Route>
          <Route element={<Only roles={['officer']} />}><Route path="authority" element={<AuthorityDashboard />} /></Route>
          <Route element={<Only roles={['officer', 'admin']} />}><Route path="reports" element={<Reports />} /></Route>
          <Route element={<Only roles={['admin']} />}><Route path="admin" element={<AdminDashboard />} /><Route path="admin/reports" element={<Reports />} /></Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
