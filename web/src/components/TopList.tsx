import { useMemo, useState } from 'react'
import type { TopCounty } from '../api'
import { METRIC_LABEL, METRICS, type Metric, type Preferences } from '../prefs'

type SortKey = 'score' | 'name' | Metric

interface Props {
  top: TopCounty[]
  prefs: Preferences
  selected: string | null
  onSelect: (id: string) => void
}

export default function TopList({ top, prefs, selected, onSelect }: Props) {
  const [sort, setSort] = useState<SortKey>('score')
  const active = METRICS.filter((m) => prefs.weights[m] > 0)

  const rows = useMemo(() => {
    const r = top.map((t, i) => ({ ...t, rank: i + 1 }))
    if (sort === 'score') return r
    if (sort === 'name') return r.sort((a, b) => a.name.localeCompare(b.name))
    return r.sort((a, b) => (b.components[sort] ?? -1) - (a.components[sort] ?? -1))
  }, [top, sort])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs">
        <label htmlFor="sort" className="text-muted">Sort</label>
        <select id="sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}
          className="rounded-md border border-line bg-surface px-1.5 py-1 text-ink">
          <option value="score">Match score</option>
          <option value="name">Name</option>
          {active.map((m) => (
            <option key={m} value={m}>{METRIC_LABEL[m]}</option>
          ))}
        </select>
      </div>
      <ol className="flex-1 overflow-y-auto">
        {rows.map((t) => (
          <li key={t.geo_id}>
            <button
              type="button"
              onClick={() => onSelect(t.geo_id)}
              className={`grid w-full grid-cols-[2rem_1fr_auto] items-center gap-2 border-b border-line px-4 py-2.5 text-left text-sm hover:bg-surface-2 ${selected === t.geo_id ? 'bg-accent-soft' : ''}`}
            >
              <span className="tabular-nums text-muted">{t.rank}</span>
              <span className="min-w-0">
                <span className="block truncate font-medium">{t.name}</span>
                <span className="block text-xs text-muted">{t.state}</span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular-nums">{t.score.toFixed(0)}%</span>
                <MiniBars comps={t.components} active={active} />
              </span>
            </button>
          </li>
        ))}
        {rows.length === 0 && (
          <li className="p-4 text-sm text-muted">No counties pass your dealbreakers.</li>
        )}
      </ol>
    </div>
  )
}

function MiniBars({ comps, active }: { comps: TopCounty['components']; active: Metric[] }) {
  return (
    <span className="mt-0.5 flex justify-end gap-0.5" aria-hidden>
      {active.map((m) => (
        <span key={m} title={`${METRIC_LABEL[m]}: ${comps[m] === null ? 'no data' : Math.round(comps[m]! * 100)}`}
          className="relative inline-block h-3 w-1.5 overflow-hidden rounded-sm bg-surface-2 ring-1 ring-line ring-inset">
          <span className="absolute bottom-0 left-0 w-full bg-accent" style={{ height: `${(comps[m] ?? 0) * 100}%` }} />
        </span>
      ))}
    </span>
  )
}
