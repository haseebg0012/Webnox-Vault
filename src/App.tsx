import { Route, Routes } from 'react-router-dom'
import { PublicLayout } from './components/layout/PublicLayout'
import { RequireAuth } from './lib/auth'
import AppHome from './pages/app/AppHome'
import { ForgotPasswordPage, LoginPage, ResetPasswordPage, SignupPage } from './pages/auth/AuthPages'
import Home from './pages/public/Home'
import { AboutPage, ContactPage, FeaturesPage, NotFoundPage, PrivacyPage, SecurityPage, TermsPage } from './pages/public/InfoPages'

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

      <Route
        path="app/*"
        element={
          <RequireAuth>
            <AppHome />
          </RequireAuth>
        }
      />
    </Routes>
  )
}
