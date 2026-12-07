import { useEffect, useState } from 'react'
import { fetchScores, type ScoreResponse } from './api'
import CountyMap from './components/CountyMap'
import CountyModal from './components/CountyModal'
import Controls from './components/Controls'
import MethodologyModal from './components/MethodologyModal'
import TopList from './components/TopList'
import { DEFAULT_PREFS, prefsFromQuery, prefsToQuery, type Preferences } from './prefs'
import { useDebounced } from './useDebounced'

export default function App() {
  const [prefs, setPrefs] = useState<Preferences>(() => prefsFromQuery(window.location.search))
  const debounced = useDebounced(prefs, 200)
  const [result, setResult] = useState<ScoreResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [showMethod, setShowMethod] = useState(false)
  const [copied, setCopied] = useState(false)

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

  return (
    <div className="grid h-full grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-[20rem_1fr_20rem]">
      <header className="col-span-full flex items-center justify-between gap-4 border-b border-neutral-200 bg-white px-4 py-2.5">
        <div className="flex items-baseline gap-3">
          <h1 className="text-lg font-semibold tracking-tight">RelocateIQ</h1>
          <span className="hidden text-sm text-neutral-500 sm:inline">Find U.S. counties that fit your priorities</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <button type="button" onClick={() => setShowMethod(true)} className="rounded px-2.5 py-1.5 hover:bg-neutral-100">
            Methodology
          </button>
          <button type="button" onClick={() => setPrefs(DEFAULT_PREFS)} className="rounded px-2.5 py-1.5 hover:bg-neutral-100">
            Reset
          </button>
          <button type="button" onClick={share} className="rounded bg-[#1b64be] px-3 py-1.5 text-white hover:bg-[#1757ac]">
            {copied ? 'Link copied' : 'Share'}
          </button>
        </div>
      </header>

      <aside className="overflow-y-auto border-r border-neutral-200 bg-white p-4">
        <Controls prefs={prefs} onChange={setPrefs} />
      </aside>

      <main className="relative min-h-[60vh]">
        <CountyMap scores={result?.scores ?? null} selected={selected} onSelect={setSelected} />
        {(loading || error) && (
          <div className={`absolute left-1/2 top-3 -translate-x-1/2 rounded-full px-3 py-1 text-xs shadow ${error ? 'bg-red-50 text-red-800' : 'bg-white text-neutral-600'}`}>
            {error ? `Couldn't score counties: ${error}` : 'Scoring…'}
          </div>
        )}
      </main>

      <aside className="flex min-h-0 flex-col border-l border-neutral-200 bg-white">
        <div className="border-b border-neutral-200 px-4 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-800">Top matches</h2>
          {result && (
            <p className="text-xs text-neutral-500 tabular-nums">
              {result.eligible.toLocaleString()} counties pass · {result.excluded.toLocaleString()} excluded
            </p>
          )}
        </div>
        <div className="min-h-0 flex-1">
          {result && <TopList top={result.top} prefs={debounced} selected={selected} onSelect={setSelected} />}
        </div>
      </aside>

      {selected && <CountyModal geoId={selected} prefs={debounced} onClose={() => setSelected(null)} />}
      {showMethod && <MethodologyModal onClose={() => setShowMethod(false)} />}
    </div>
  )
}
