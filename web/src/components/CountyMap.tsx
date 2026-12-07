import * as maplibregl from 'maplibre-gl'
import type { ExpressionSpecification, MapGeoJSONFeature } from 'maplibre-gl'
// MapLibre v6 loads its worker relative to its own module URL, which bundling breaks.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef, useState } from 'react'
import { EXCLUDED, RAMP } from '../format'

interface Props {
  scores: Record<string, number> | null
  selected: string | null
  onSelect: (geoId: string) => void
}

maplibregl.setWorkerUrl(workerUrl)

const SRC = 'counties'

const fillColor: ExpressionSpecification = [
  'case',
  ['<', ['coalesce', ['feature-state', 'score'], -1], 0],
  EXCLUDED,
  ['interpolate', ['linear'], ['feature-state', 'score'], ...RAMP.flat()],
]

export default function CountyMap({ scores, selected, onSelect }: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [hover, setHover] = useState<{ x: number; y: number; name: string; state: string; id: string } | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  useEffect(() => {
    const m = new maplibregl.Map({
      container: el.current!,
      style: {
        version: 8,
        sources: {
          [SRC]: { type: 'geojson', data: '/data/counties.geojson', promoteId: 'GEOID' },
          states: { type: 'geojson', data: '/data/states.geojson' },
        },
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#f7f7f5' } },
          { id: 'fill', type: 'fill', source: SRC, paint: { 'fill-color': fillColor } },
          {
            id: 'county-line',
            type: 'line',
            source: SRC,
            paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.15, 7, 0.8] },
          },
          { id: 'state-line', type: 'line', source: 'states', paint: { 'line-color': '#ffffff', 'line-width': 1.6 } },
          {
            id: 'highlight',
            type: 'line',
            source: SRC,
            paint: {
              'line-color': '#1f2328',
              'line-width': ['case', ['boolean', ['feature-state', 'selected'], false], 2.5,
                ['boolean', ['feature-state', 'hover'], false], 1.5, 0],
            },
          },
        ],
      },
      bounds: [[-125, 24], [-66.5, 49.5]],
      fitBoundsOptions: { padding: 20 },
      attributionControl: { customAttribution: 'Boundaries: U.S. Census Bureau' },
      dragRotate: false,
      pitchWithRotate: false,
    })
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.touchZoomRotate.disableRotation()

    let hovered: string | null = null
    const setHovered = (id: string | null) => {
      if (hovered) m.setFeatureState({ source: SRC, id: hovered }, { hover: false })
      hovered = id
      if (id) m.setFeatureState({ source: SRC, id }, { hover: true })
    }
    m.on('mousemove', 'fill', (e) => {
      const f = e.features?.[0] as MapGeoJSONFeature | undefined
      if (!f) return
      const id = String(f.id)
      setHovered(id)
      m.getCanvas().style.cursor = 'pointer'
      setHover({ x: e.point.x, y: e.point.y, id, name: f.properties.name, state: f.properties.state })
    })
    m.on('mouseleave', 'fill', () => {
      setHovered(null)
      m.getCanvas().style.cursor = ''
      setHover(null)
    })
    m.on('click', 'fill', (e) => {
      const f = e.features?.[0]
      if (f) onSelectRef.current(String(f.id))
    })
    m.on('sourcedata', (e) => {
      if (e.sourceId === SRC && e.isSourceLoaded && !ready) setReady(true)
    })
    map.current = m
    return () => m.remove()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Re-color by pushing scores into feature-state; geometry is never re-uploaded.
  // Feature-state is keyed by id, so it applies to tiles that load later too.
  // Counties never given a score fall through to the "excluded" color.
  const applied = useRef<Set<string>>(new Set())
  useEffect(() => {
    const m = map.current
    if (!m || !ready || !scores) return
    for (const id of applied.current) if (!(id in scores)) m.setFeatureState({ source: SRC, id }, { score: -1 })
    for (const [id, v] of Object.entries(scores)) m.setFeatureState({ source: SRC, id }, { score: v })
    applied.current = new Set(Object.keys(scores))
  }, [scores, ready])

  useEffect(() => {
    const m = map.current
    if (!m || !ready || !selected) return
    m.setFeatureState({ source: SRC, id: selected }, { selected: true })
    return () => {
      m.setFeatureState({ source: SRC, id: selected }, { selected: false })
    }
  }, [selected, ready])

  const hoverScore = hover && scores ? scores[hover.id] : undefined

  return (
    <div className="relative h-full w-full">
      <div ref={el} className="h-full w-full" />
      {hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-md border border-neutral-200 bg-white px-3 py-2 text-sm shadow-md"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <div className="font-medium">
            {hover.name}, {hover.state}
          </div>
          <div className="tabular-nums text-neutral-600">
            {hoverScore === undefined ? 'Excluded by a dealbreaker' : `${hoverScore.toFixed(0)}% match`}
          </div>
        </div>
      )}
      <Legend />
    </div>
  )
}

function Legend() {
  const gradient = `linear-gradient(to right, ${RAMP.map(([v, c]) => `${c} ${v}%`).join(', ')})`
  return (
    <div className="absolute bottom-6 left-4 rounded-md border border-neutral-200 bg-white/95 px-3 py-2 text-xs text-neutral-700 shadow-sm">
      <div className="mb-1 font-medium">Match score</div>
      <div className="h-2.5 w-48 rounded-sm" style={{ background: gradient }} />
      <div className="mt-0.5 flex w-48 justify-between tabular-nums">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: EXCLUDED }} />
        Excluded by a dealbreaker
      </div>
    </div>
  )
}
