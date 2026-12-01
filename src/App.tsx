import type { ReactNode } from 'react'
import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/app/AppLayout'
import { PublicLayout } from './components/layout/PublicLayout'
import { MasterLayout } from './components/master/MasterLayout'
import { RequireAuth } from './lib/auth'
import { WorkspaceProvider } from './lib/workspace'
import Accounts from './pages/app/Accounts'
import Budgets from './pages/app/Budgets'
import Categories from './pages/app/Categories'
import Dashboard from './pages/app/Dashboard'
import Investments from './pages/app/Investments'
import Savings from './pages/app/Savings'
import Cards from './pages/app/Cards'
import Jobs from './pages/app/Jobs'
import Reminders from './pages/app/Reminders'
import Transactions from './pages/app/Transactions'
import Members from './pages/app/Members'
import Profile from './pages/app/Profile'
import WorkspaceSettings from './pages/app/WorkspaceSettings'
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignupPage } from './pages/auth/AuthPages'
import { MasterAuditLogs, MasterOverview, MasterPermissions, MasterRequests, MasterUsers, MasterWorkspaces } from './pages/master/MasterPages'
import { CreateWorkspacePage, JoinWorkspacePage, SelectWorkspacePage } from './pages/onboarding/Onboarding'
import Home from './pages/public/Home'
import { AboutPage, ContactPage, FeaturesPage, NotFoundPage, PrivacyPage, SecurityPage, TermsPage } from './pages/public/InfoPages'
import { useWorkspace } from './lib/workspace'

function Private() {
  return (
    <RequireAuth>
      <WorkspaceProvider>
        <Outlet />
      </WorkspaceProvider>
    </RequireAuth>
  )
}

function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { can, permissions } = useWorkspace()
  if (!permissions.length) return null
  return can(permission) ? <>{children}</> : <Navigate to="/app/dashboard" replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="features" element={<FeaturesPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="privacy" element={<PrivacyPage />} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="login" element={<LoginPage />} />
      <Route path="signup" element={<SignupPage />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="reset-password" element={<ResetPasswordPage />} />

      <Route element={<Private />}>
        <Route path="select-workspace" element={<SelectWorkspacePage />} />
        <Route path="create-workspace" element={<CreateWorkspacePage />} />
        <Route path="workspace-request" element={<Navigate to="/create-workspace" replace />} />
        <Route path="join-workspace" element={<JoinWorkspacePage />} />

        <Route path="app" element={<AppLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="transactions" element={<RequirePermission permission="transactions.view"><Transactions key="all" mode="all" /></RequirePermission>} />
          <Route path="income" element={<RequirePermission permission="transactions.view"><Transactions key="income" mode="income" /></RequirePermission>} />
          <Route path="expenses" element={<RequirePermission permission="transactions.view"><Transactions key="expense" mode="expense" /></RequirePermission>} />
          <Route path="categories" element={<RequirePermission permission="categories.manage"><Categories /></RequirePermission>} />
          <Route path="accounts" element={<RequirePermission permission="transactions.view"><Accounts /></RequirePermission>} />
          <Route path="savings" element={<RequirePermission permission="transactions.view"><Savings /></RequirePermission>} />
          <Route path="jobs" element={<RequirePermission permission="jobs.view"><Jobs /></RequirePermission>} />
          <Route path="cards" element={<RequirePermission permission="cards.view"><Cards /></RequirePermission>} />
          <Route path="reminders" element={<RequirePermission permission="reminders.view"><Reminders /></RequirePermission>} />
          <Route path="investments" element={<RequirePermission permission="investments.view"><Investments /></RequirePermission>} />
          <Route path="budgets" element={<RequirePermission permission="reports.view"><Budgets /></RequirePermission>} />
          <Route
            path="members"
            element={
              <RequirePermission permission="members.view">
                <Members />
              </RequirePermission>
            }
          />
          <Route
            path="settings"
            element={
              <RequirePermission permission="settings.manage">
                <WorkspaceSettings />
              </RequirePermission>
            }
          />
          <Route path="profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="dashboard" replace />} />
        </Route>

        <Route path="master" element={<MasterLayout />}>
          <Route index element={<MasterOverview />} />
          <Route path="requests" element={<MasterRequests />} />
          <Route path="workspaces" element={<MasterWorkspaces />} />
          <Route path="users" element={<MasterUsers />} />
          <Route path="permissions" element={<MasterPermissions />} />
          <Route path="audit-logs" element={<MasterAuditLogs />} />
          <Route path="*" element={<Navigate to="/master" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}
