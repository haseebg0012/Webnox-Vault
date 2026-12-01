import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { useTheme } from '../../lib/theme'

// Cloudflare Turnstile. Supabase Auth checks the token on its own server,
// so bots cannot skip it. If no site key is set, the widget is hidden.
const SITE_KEY = import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? import.meta.env.VITE_TURNSTILE_SITE_KEY

export const captchaEnabled = Boolean(SITE_KEY)

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  reset: (id: string) => void
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptPromise: Promise<void> | null = null
function loadScript() {
  if (window.turnstile) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      s.async = true
      s.onload = () => resolve()
      s.onerror = () => reject(new Error('Captcha failed to load'))
      document.head.appendChild(s)
    })
  }
  return scriptPromise
}

export type CaptchaHandle = { reset: () => void }

export const Captcha = forwardRef<CaptchaHandle, { onToken: (token: string | null) => void }>(function Captcha({ onToken }, ref) {
  const box = useRef<HTMLDivElement>(null)
  const widgetId = useRef<string | null>(null)
  const { resolved } = useTheme()
  const tokenCb = useRef(onToken)
  tokenCb.current = onToken

  useImperativeHandle(ref, () => ({
    reset: () => {
      if (widgetId.current && window.turnstile) window.turnstile.reset(widgetId.current)
      tokenCb.current(null)
    },
  }))

  useEffect(() => {
    if (!SITE_KEY) return
    let cancelled = false
    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return
        widgetId.current = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          theme: resolved,
          callback: (t: string) => tokenCb.current(t),
          'expired-callback': () => tokenCb.current(null),
          'error-callback': () => tokenCb.current(null),
        })
      })
      .catch(() => tokenCb.current(null))
    return () => {
      cancelled = true
      if (widgetId.current && window.turnstile) window.turnstile.remove(widgetId.current)
      widgetId.current = null
    }
  }, [resolved])

  if (!SITE_KEY) return null
  return <div ref={box} className="flex min-h-[65px] justify-center" />
})
