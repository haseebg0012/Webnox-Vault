import { LogOut } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Logo } from '../../components/brand/Logo'
import { Button } from '../../components/ui/Button'
import { ThemeToggle } from '../../components/ui/ThemeToggle'
import { useAuth } from '../../lib/auth'

export default function AppHome() {
  const { user, signOut } = useAuth()
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email

  return (
    <div className="min-h-screen bg-surface-2">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/app">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="secondary" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-3xl font-bold text-ink">Welcome, {name}</h1>
        <p className="mt-3 text-muted">You are signed in. Your workspace dashboard is being built next.</p>
      </main>
    </div>
  )
}
