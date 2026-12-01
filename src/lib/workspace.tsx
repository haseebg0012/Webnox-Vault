import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './auth'
import { supabase } from './supabase'
import type { Profile, Role, Workspace } from './types'

export type Membership = { role: Role; workspace: Workspace }

type WorkspaceContextValue = {
  loading: boolean
  error: string | null
  profile: Profile | null
  memberships: Membership[]
  current: Membership | null
  permissions: string[]
  isMaster: boolean
  can: (permission: string) => boolean
  switchTo: (workspaceId: string) => void
  refresh: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const STORAGE_KEY = 'wv-workspace'
const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

function readStored() {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [currentId, setCurrentId] = useState<string | null>(readStored)
  const [permissions, setPermissions] = useState<string[]>([])
  const [isMaster, setIsMaster] = useState(false)

  const refreshProfile = useCallback(async () => {
    if (!user) return
    const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
    setProfile((data as Profile | null) ?? null)
  }, [user])

  const refresh = useCallback(async () => {
    if (!user) return
    setError(null)
    const [members, master] = await Promise.all([
      supabase.from('workspace_members').select('role, workspace:workspaces(*)').eq('user_id', user.id).order('joined_at'),
      supabase.rpc('is_master_admin'),
      refreshProfile(),
    ])
    if (members.error) {
      setError(members.error.message)
    } else {
      const rows = (members.data ?? []) as unknown as { role: Role; workspace: Workspace | Workspace[] | null }[]
      setMemberships(
        rows
          .map((r) => ({ role: r.role, workspace: Array.isArray(r.workspace) ? r.workspace[0] : r.workspace }))
          .filter((m): m is Membership => Boolean(m.workspace)),
      )
    }
    setIsMaster(Boolean(master.data))
    setLoading(false)
  }, [user, refreshProfile])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
  }, [refresh])

  const current = useMemo(() => {
    if (!memberships.length) return null
    return (
      memberships.find((m) => m.workspace.id === currentId) ??
      memberships.find((m) => m.workspace.type === 'personal') ??
      memberships[0]
    )
  }, [memberships, currentId])

  useEffect(() => {
    if (!current) return
    let cancelled = false
    supabase.rpc('my_permissions', { ws: current.workspace.id }).then(({ data }) => {
      if (!cancelled) setPermissions((data as string[] | null) ?? [])
    })
    return () => {
      cancelled = true
    }
  }, [current])

  const switchTo = (workspaceId: string) => {
    setCurrentId(workspaceId)
    try {
      localStorage.setItem(STORAGE_KEY, workspaceId)
    } catch {
      // storage not available
    }
  }

  const value: WorkspaceContextValue = {
    loading,
    error,
    profile,
    memberships,
    current,
    permissions,
    isMaster,
    can: (p) => permissions.includes(p),
    switchTo,
    refresh,
    refreshProfile,
  }

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
