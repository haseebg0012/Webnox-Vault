// Webnox Vault secure login
// Rules: 5 wrong passwords = 1 minute lock, 7 = 5 minute lock + last warning,
// 8 = account locked until the Webnox Vault team reactivates it.
// Deploy in Supabase: Edge Functions > Deploy a new function > Via Editor,
// name it "secure-login", paste this file, and turn OFF "Verify JWT".

import { createClient } from 'npm:@supabase/supabase-js@2'

const SOFT_LOCK_AT = 5
const SOFT_LOCK_MINUTES = 1
const FINAL_LOCK_AT = 7
const FINAL_LOCK_MINUTES = 5
const MAX_ATTEMPTS = 8

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function attemptsLeft(count: number) {
  if (count < SOFT_LOCK_AT) return SOFT_LOCK_AT - count
  if (count < FINAL_LOCK_AT) return FINAL_LOCK_AT - count
  return MAX_ATTEMPTS - count
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ status: 'error', message: 'Method not allowed' }, 405)

  let body: { email?: string; password?: string; captchaToken?: string }
  try {
    body = await req.json()
  } catch {
    return json({ status: 'error', message: 'Invalid request' }, 400)
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 200) {
    return json({ status: 'error', message: 'Please enter a valid email and password.' }, 400)
  }

  const url = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  const admin = createClient(url, serviceKey, opts)
  const pub = createClient(url, anonKey, opts)

  const { data: row } = await admin.from('auth_lockouts').select('*').eq('email', email).maybeSingle()
  const now = new Date()

  if (row?.permanently_locked) return json({ status: 'locked' })
  if (row?.locked_until && new Date(row.locked_until) > now) {
    return json({ status: 'cooldown', until: row.locked_until, final: row.failed_count >= FINAL_LOCK_AT })
  }

  const { data, error } = await pub.auth.signInWithPassword({
    email,
    password,
    options: body.captchaToken ? { captchaToken: body.captchaToken } : undefined,
  })

  if (!error && data.session) {
    if (row) await admin.from('auth_lockouts').delete().eq('email', email)
    return json({
      status: 'ok',
      session: { access_token: data.session.access_token, refresh_token: data.session.refresh_token },
    })
  }

  const code = (error as { code?: string } | null)?.code ?? ''
  const message = error?.message ?? ''

  if (code === 'email_not_confirmed') return json({ status: 'unconfirmed' })
  if (code === 'user_banned') return json({ status: 'locked' })
  if (code.includes('captcha') || /captcha/i.test(message)) return json({ status: 'captcha_failed' })
  if (code !== 'invalid_credentials' && !/invalid login credentials/i.test(message)) {
    return json({ status: 'error', message: message || 'Sign in failed. Please try again.' })
  }

  // Wrong password: count it
  const count = (row?.failed_count ?? 0) + 1
  let lockedUntil: string | null = null
  let permanent = false
  let status = 'invalid'

  if (count >= MAX_ATTEMPTS) {
    permanent = true
    status = 'locked'
  } else if (count === FINAL_LOCK_AT) {
    lockedUntil = new Date(now.getTime() + FINAL_LOCK_MINUTES * 60_000).toISOString()
    status = 'cooldown'
  } else if (count === SOFT_LOCK_AT) {
    lockedUntil = new Date(now.getTime() + SOFT_LOCK_MINUTES * 60_000).toISOString()
    status = 'cooldown'
  }

  await admin.from('auth_lockouts').upsert({
    email,
    failed_count: count,
    locked_until: lockedUntil,
    permanently_locked: permanent,
    last_failed_at: now.toISOString(),
  })

  if (permanent) {
    const { data: profile } = await admin.from('profiles').select('id').eq('email', email).maybeSingle()
    if (profile?.id) {
      await admin.auth.admin.updateUserById(profile.id, { ban_duration: '876000h' })
      await admin.from('profiles').update({ status: 'locked' }).eq('id', profile.id)
      await admin.from('audit_logs').insert({
        actor_id: null,
        action: 'user.locked_after_failed_logins',
        target_type: 'user',
        target_id: profile.id,
        details: { email, attempts: count },
      })
    }
  }

  return json({
    status,
    until: lockedUntil,
    final: count >= FINAL_LOCK_AT,
    attemptsLeft: attemptsLeft(count),
  })
})
