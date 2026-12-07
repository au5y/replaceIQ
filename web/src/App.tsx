import { useEffect, useState } from 'react'
import { fetchScores, type ScoreResponse } from './api'
import CountyMap from './components/CountyMap'
import CountyModal from './components/CountyModal'
import Controls from './components/Controls'
import HelpDrawer from './components/HelpDrawer'
import { CloseIcon, HelpIcon, InfoIcon, MonitorIcon, MoonIcon, PinIcon, SunIcon } from './components/Icons'
import MethodologyModal from './components/MethodologyModal'
import Quiz from './components/Quiz'
import TopList from './components/TopList'
import Tour from './components/Tour'
import { DEFAULT_PREFS, prefsFromQuery, prefsToQuery, type Preferences } from './prefs'
import { useTheme, type ThemeMode } from './theme'
import { useDebounced } from './useDebounced'

const TIP_KEY = 'riq-tip-dismissed'
const QUIZ_KEY = 'riq-quiz-done'

// First visit, and not arriving via a shared link that already carries settings.
const showQuizFirst = () => {
  try { return !window.location.search && !localStorage.getItem(QUIZ_KEY) } catch { return false }
}

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(() => prefsFromQuery(window.location.search))
  const debounced = useDebounced(prefs, 200)
  const [result, setResult] = useState<ScoreResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [panel, setPanel] = useState<'help' | 'method' | 'tour' | 'quiz' | null>(() => (showQuizFirst() ? 'quiz' : null))
  const [copied, setCopied] = useState(false)
  const [tip, setTip] = useState(() => {
    try { return !localStorage.getItem(TIP_KEY) } catch { return true }
  })
  const theme = useTheme()

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    fetchScores(debounced, ctrl.signal)
      .then((r) => {
        setResult(r)
        setError(null)
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(String(e))
      })
      .finally(() => !ctrl.signal.aborted && setLoading(false))
    window.history.replaceState(null, '', `?${prefsToQuery(debounced)}`)
    return () => ctrl.abort()
  }, [debounced])

  const share = async () => {
    await navigator.clipboard.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const dismissTip = () => {
    setTip(false)
    try { localStorage.setItem(TIP_KEY, '1') } catch { /* ignore */ }
  }
  const closeQuiz = (p?: Preferences) => {
    if (p) setPrefs(p)
    setPanel(null)
    try { localStorage.setItem(QUIZ_KEY, '1') } catch { /* ignore */ }
  }
  const startTour = () => {
    dismissTip()
    setPanel('tour')
  }

  return (
    <div className="grid h-full grid-cols-1 grid-rows-[auto_1fr] bg-bg text-ink lg:grid-cols-[21rem_1fr_20rem]">
      <header className="col-span-full flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-accent text-white">
            <PinIcon />
          </span>
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight">RelocateIQ</h1>
            <p className="hidden text-xs text-muted sm:block">Find U.S. counties that fit your life and your work</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <ThemeSwitch mode={theme.mode} onChange={theme.setMode} />
          <button type="button" onClick={() => setPanel('help')}
            className="flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 hover:bg-surface-2">
            <HelpIcon /> Help
          </button>
          <button type="button" onClick={() => setPanel('method')}
            className="hidden min-h-9 rounded-lg px-3 text-muted hover:bg-surface-2 hover:text-ink md:block">
            Methodology
          </button>
          <button type="button" onClick={() => setPrefs(DEFAULT_PREFS)}
            className="min-h-9 rounded-lg px-3 text-muted hover:bg-surface-2 hover:text-ink">
            Reset
          </button>
          <button type="button" onClick={share}
            className="min-h-9 rounded-lg bg-accent px-3.5 font-semibold text-white hover:bg-accent-hover">
            {copied ? 'Link copied' : 'Share'}
          </button>
        </div>
      </header>

      <aside className="overflow-y-auto border-r border-line bg-surface p-4" aria-label="Settings">
        <Controls prefs={prefs} onChange={setPrefs} />
      </aside>

      <main className="relative min-h-[60vh]" data-tour="map">
        <CountyMap scores={result?.scores ?? null} selected={selected} dark={theme.dark} onSelect={setSelected} />
        {tip && (
          <div className="absolute left-1/2 top-3 z-10 flex w-[min(30rem,calc(100%-6rem))] -translate-x-1/2 items-start gap-2.5 rounded-xl border border-line bg-surface p-3 text-sm shadow-lg">
            <InfoIcon className="mt-0.5 shrink-0 text-accent-fg" />
            <p className="flex-1">
              {theme.dark ? 'Brighter' : 'Darker'} blue = better match. Click any county to see why.{' '}
              <button type="button" onClick={startTour} className="font-medium text-accent-fg hover:underline">
                Take the 60-second tour
              </button>
            </p>
            <button type="button" onClick={dismissTip} aria-label="Dismiss tip"
              className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink">
              <CloseIcon width={14} height={14} />
            </button>
          </div>
        )}
        {(loading || error) && (
          <div role="status"
            className={`absolute bottom-6 right-4 rounded-full px-3 py-1 text-xs shadow ${error ? 'bg-danger-bg text-danger-fg' : 'bg-surface text-muted'}`}>
            {error ? `Couldn’t score counties: ${error}` : 'Scoring…'}
          </div>
        )}
      </main>

      <aside className="flex min-h-0 flex-col border-l border-line bg-surface" data-tour="results" aria-label="Top matches">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold">Top matches</h2>
          {result && (
            <p className="text-xs tabular-nums text-muted">
              {result.eligible.toLocaleString()} counties pass · {result.excluded.toLocaleString()} excluded
            </p>
          )}
        </div>
        <div className="min-h-0 flex-1">
          {result && <TopList top={result.top} prefs={debounced} selected={selected} onSelect={setSelected} />}
        </div>
      </aside>

      {selected && <CountyModal geoId={selected} prefs={debounced} onClose={() => setSelected(null)} />}
      {panel === 'help' && (
        <HelpDrawer onClose={() => setPanel(null)} onTour={startTour} onQuiz={() => setPanel('quiz')}
          onMethodology={() => setPanel('method')} />
      )}
      {panel === 'method' && <MethodologyModal onClose={() => setPanel(null)} />}
      {panel === 'tour' && <Tour onClose={() => setPanel(null)} />}
      {panel === 'quiz' && <Quiz onFinish={(p) => closeQuiz(p)} onSkip={() => closeQuiz()} />}
    </div>
  )
}

function ThemeSwitch({ mode, onChange }: { mode: ThemeMode; onChange: (m: ThemeMode) => void }) {
  const opts: [ThemeMode, string, typeof SunIcon][] = [
    ['light', 'Light', SunIcon], ['dark', 'Dark', MoonIcon], ['system', 'System', MonitorIcon],
  ]
  return (
    <div role="radiogroup" aria-label="Color theme" className="flex gap-0.5 rounded-lg border border-line bg-surface-2 p-0.5">
      {opts.map(([id, label, Icon]) => (
        <button key={id} type="button" role="radio" aria-checked={mode === id} onClick={() => onChange(id)}
          title={`${label} theme`}
          className={`flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs ${mode === id
            ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
          <Icon width={14} height={14} />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  )
}
