import { useEffect, useState } from 'react'
import { fetchScores, type ScoreResponse } from './api'
import CountyMap from './components/CountyMap'
import CountyModal from './components/CountyModal'
import Controls, { STEP_TITLES } from './components/Controls'
import HelpDrawer from './components/HelpDrawer'
import {
  ChevronRightIcon, CloseIcon, HelpIcon, InfoIcon, ListIcon, MapIcon, MonitorIcon, MoonIcon, PinIcon, ShareIcon,
  SlidersIcon, SunIcon,
} from './components/Icons'
import MethodologyModal from './components/MethodologyModal'
import Quiz from './components/Quiz'
import TopList from './components/TopList'
import Tour from './components/Tour'
import { DEFAULT_PREFS, prefsFromQuery, prefsToQuery, type Preferences } from './prefs'
import { useTheme, type ThemeMode } from './theme'
import { useDebounced } from './useDebounced'

const TIP_KEY = 'riq-tip-dismissed'
const DESKTOP = '(min-width: 1024px)'
type Tab = 'prefs' | 'map' | 'matches'

/** True at the lg breakpoint and up, where all three panes show side by side. */
function useDesktop() {
  const [desktop, setDesktop] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP)
    const on = () => setDesktop(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return desktop
}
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
  const desktop = useDesktop()
  const [tab, setTab] = useState<Tab>('map')
  const [step, setStep] = useState(1)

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

  const top = result?.top[0]
  const count = result ? result.eligible.toLocaleString() : '…'
  // Phones show one pane at a time; desktop shows all three.
  const pane = (t: Tab) => (tab === t ? 'flex' : 'hidden') + ' lg:flex'

  return (
    <div className="flex h-full flex-col bg-bg text-ink lg:grid lg:grid-cols-[21rem_1fr_20rem] lg:grid-rows-[auto_1fr]">
      <header className="col-span-full flex items-center justify-between gap-3 border-b border-line bg-surface py-2 pl-4 pr-2 lg:px-4 lg:py-2.5">
        <div className="flex items-center gap-3">
          <span aria-hidden className="flex size-8 items-center justify-center rounded-lg bg-accent text-white">
            <PinIcon />
          </span>
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight">RelocateIQ</h1>
            <p className="hidden text-xs text-muted sm:block">Find U.S. counties that fit your life and your work</p>
          </div>
        </div>
        <div className="flex items-center gap-1 text-sm lg:gap-2">
          <div className="hidden lg:block"><ThemeSwitch mode={theme.mode} onChange={theme.setMode} /></div>
          <button type="button" onClick={() => setPanel('help')} aria-label="Help"
            className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 lg:size-auto lg:min-h-9 lg:gap-1.5 lg:border lg:border-line lg:bg-surface lg:px-3 lg:text-ink">
            <HelpIcon width={20} height={20} className="lg:size-4" /> <span className="hidden lg:inline">Help</span>
          </button>
          <button type="button" onClick={() => setPanel('method')}
            className="hidden min-h-9 rounded-lg px-3 text-muted hover:bg-surface-2 hover:text-ink lg:block">
            Methodology
          </button>
          <button type="button" onClick={() => setPrefs(DEFAULT_PREFS)}
            className="hidden min-h-9 rounded-lg px-3 text-muted hover:bg-surface-2 hover:text-ink lg:block">
            Reset
          </button>
          <button type="button" onClick={share} aria-label={copied ? 'Link copied' : 'Share'}
            className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 lg:size-auto lg:min-h-9 lg:bg-accent lg:px-3.5 lg:font-semibold lg:text-white lg:hover:bg-accent-hover">
            <ShareIcon width={20} height={20} className="lg:hidden" />
            <span className="hidden lg:inline">{copied ? 'Link copied' : 'Share'}</span>
          </button>
        </div>
      </header>

      <aside className={`${pane('prefs')} min-h-0 flex-1 flex-col bg-surface lg:border-r lg:border-line`} aria-label="Settings">
        <div className="border-b border-line lg:hidden">
          <div className="flex items-center justify-between py-1 pl-4 pr-2">
            <h2 className="text-lg font-bold">Your preferences</h2>
            <button type="button" onClick={() => setPrefs(DEFAULT_PREFS)}
              className="min-h-11 rounded-lg px-3 font-medium text-accent-fg hover:bg-surface-2">Reset</button>
          </div>
          <div role="tablist" aria-label="Steps" className="grid grid-cols-4 gap-1.5 px-3 pb-3">
            {STEP_TITLES.map((title, i) => (
              <button key={title} type="button" role="tab" aria-selected={step === i + 1} onClick={() => setStep(i + 1)}
                className={`flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 text-xs font-semibold ${step === i + 1
                  ? 'border-accent-fg bg-accent-soft text-accent-fg' : 'border-line text-ink'}`}>
                <span className="text-[11px] font-medium opacity-80">Step {i + 1}</span>
                <span className="max-w-full truncate">{title}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          <Controls prefs={prefs} onChange={setPrefs} activeStep={desktop ? undefined : step} />
        </div>
        <div className="flex gap-2 border-t border-line p-3 lg:hidden">
          <button type="button" onClick={() => setPanel('quiz')}
            className="min-h-12 rounded-xl border border-line px-4 font-medium hover:bg-surface-2">Retake quiz</button>
          <button type="button" onClick={() => setTab('map')}
            className="min-h-12 flex-1 rounded-xl bg-accent px-4 font-semibold text-white hover:bg-accent-hover">
            Show {count} matches
          </button>
        </div>
      </aside>

      <main className={`${tab === 'map' ? 'block' : 'hidden'} relative min-h-0 flex-1 lg:block`} data-tour="map">
        <CountyMap scores={result?.scores ?? null} selected={selected} dark={theme.dark} onSelect={setSelected} />
        {tip && (
          <div className="absolute left-3 right-3 top-[6.75rem] z-10 flex items-start gap-2.5 rounded-xl border border-line bg-surface p-3 text-sm shadow-lg lg:left-1/2 lg:right-auto lg:top-3 lg:w-[min(30rem,calc(100%-6rem))] lg:-translate-x-1/2">
            <InfoIcon className="mt-0.5 shrink-0 text-accent-fg" />
            <p className="flex-1">
              {theme.dark ? 'Brighter' : 'Darker'} blue = better match. <span className="lg:hidden">Tap</span><span className="hidden lg:inline">Click</span> any county to see why.{' '}
              <button type="button" onClick={startTour} className="hidden font-medium text-accent-fg hover:underline lg:inline">
                Take the 60-second tour
              </button>
            </p>
            <button type="button" onClick={dismissTip} aria-label="Dismiss tip"
              className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink lg:m-0 lg:size-7">
              <CloseIcon width={14} height={14} />
            </button>
          </div>
        )}
        {top && (
          <button type="button" onClick={() => setTab('matches')}
            className="absolute inset-x-3 bottom-3 z-10 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left shadow-lg lg:hidden">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft font-bold text-accent-fg">#1</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{top.name}, {top.state}</span>
              <span className="block text-sm text-muted">See all {count} matches</span>
            </span>
            <span className="text-xl font-bold tabular-nums">{top.score.toFixed(0)}%</span>
            <ChevronRightIcon width={18} height={18} className="text-muted" />
          </button>
        )}
        {(loading || error) && (
          <div role="status"
            className={`absolute bottom-24 right-4 rounded-full px-3 py-1 text-xs shadow lg:bottom-6 ${error ? 'bg-danger-bg text-danger-fg' : 'bg-surface text-muted'}`}>
            {error ? `Couldn’t score counties: ${error}` : 'Scoring…'}
          </div>
        )}
      </main>

      <aside className={`${pane('matches')} min-h-0 flex-1 flex-col bg-surface lg:border-l lg:border-line`} data-tour="results" aria-label="Top matches">
        <div className="border-b border-line px-4 py-3">
          <h2 className="text-lg font-bold lg:text-sm lg:font-semibold">Top matches</h2>
          {result && (
            <p className="text-sm tabular-nums text-muted lg:text-xs">
              {result.eligible.toLocaleString()} counties pass · {result.excluded.toLocaleString()} excluded
            </p>
          )}
        </div>
        <div className="min-h-0 flex-1">
          {result && <TopList top={result.top} prefs={debounced} selected={selected} onSelect={setSelected} />}
        </div>
      </aside>

      <nav aria-label="Main" className="grid shrink-0 grid-cols-3 border-t border-line bg-surface px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
        {([['prefs', 'Preferences', SlidersIcon], ['map', 'Map', MapIcon], ['matches', 'Matches', ListIcon]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)} aria-current={tab === id ? 'page' : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-xs ${tab === id ? 'font-semibold text-accent-fg' : 'font-medium text-muted'}`}>
            <span className={`flex rounded-2xl px-4 py-0.5 ${tab === id ? 'bg-accent-soft' : ''}`}><Icon width={22} height={22} /></span>
            {label}
          </button>
        ))}
      </nav>

      {selected && <CountyModal geoId={selected} prefs={debounced} onClose={() => setSelected(null)} />}
      {panel === 'help' && (
        <HelpDrawer onClose={() => setPanel(null)} onTour={startTour} onQuiz={() => setPanel('quiz')}
          onMethodology={() => setPanel('method')}
          themeSwitch={<ThemeSwitch mode={theme.mode} onChange={theme.setMode} />} />
      )}
      {panel === 'method' && <MethodologyModal onClose={() => setPanel(null)} />}
      {panel === 'tour' && <Tour onClose={() => setPanel(null)} />}
      {panel === 'quiz' && <Quiz onFinish={(p) => { closeQuiz(p); setTab('map') }} onSkip={() => closeQuiz()} />}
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
          className={`flex min-h-10 items-center gap-1.5 rounded-md px-2.5 text-xs lg:min-h-8 ${mode === id
            ? 'bg-surface font-medium text-ink shadow-sm' : 'text-muted hover:text-ink'}`}>
          <Icon width={14} height={14} />
          <span>{label}</span>
        </button>
      ))}
    </div>
  )
}
