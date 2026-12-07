import { useEffect, useState } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'
const KEY = 'riq-theme'
const query = () => window.matchMedia('(prefers-color-scheme: dark)')

function readMode(): ThemeMode {
  try {
    const m = localStorage.getItem(KEY)
    return m === 'light' || m === 'dark' ? m : 'system'
  } catch {
    return 'system'
  }
}

/** Light / Dark / System theme, persisted, following OS changes while on System. */
export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(readMode)
  const [systemDark, setSystemDark] = useState(() => query().matches)

  useEffect(() => {
    const q = query()
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    q.addEventListener('change', onChange)
    return () => q.removeEventListener('change', onChange)
  }, [])

  const dark = mode === 'dark' || (mode === 'system' && systemDark)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try {
      if (mode === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, mode)
    } catch {
      /* private mode: theme still works for this visit */
    }
  }, [dark, mode])

  return { mode, setMode, dark }
}
