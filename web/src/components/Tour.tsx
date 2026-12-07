import { useEffect, useLayoutEffect, useRef, useState } from 'react'

export interface TourStep {
  target: string // value of a data-tour attribute
  title: string
  body: string
}

export const TOUR: TourStep[] = [
  { target: 'priorities', title: 'Set what matters', body: 'Each slider is a priority. 0 ignores it, 10 makes it count most. The map updates as you drag.' },
  { target: 'jobs', title: 'Where you can work', body: 'Pick the industries you work in. Counties with more of those jobs score higher.' },
  { target: 'lifestyle', title: 'Lifestyle & climate', body: 'Walkability, transit, weather and water. Turn on Climate to set the temperatures you like.' },
  { target: 'dealbreakers', title: 'Rule out dealbreakers', body: 'Uncheck any state law you won’t live with. Those whole states drop out and turn gray.' },
  { target: 'map', title: 'Read the map', body: 'Stronger blue is a better match; gray is excluded. Hover for a score, click a county for the full breakdown.' },
  { target: 'results', title: 'Your top matches', body: 'The best-scoring counties, ranked. Click one to see why it scored well.' },
]

interface Props {
  onClose: () => void
}

/** Lightweight spotlight tour over elements marked with data-tour. */
export default function Tour({ onClose }: Props) {
  const [i, setI] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const step = TOUR[i]
  const last = i === TOUR.length - 1

  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const update = () => setRect(el.getBoundingClientRect())
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [step.target])

  useEffect(() => {
    nextRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && !last) setI((n) => n + 1)
      if (e.key === 'ArrowLeft' && i > 0) setI((n) => n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [i, last, onClose])

  if (!rect) return null
  const pad = 6
  const card = 320
  const vw = window.innerWidth, vh = window.innerHeight
  // Place the card beside the target where it fits, else below/above it.
  const right = rect.right + 16 + card <= vw
  const left = rect.left - 16 - card >= 0
  const pos = right
    ? { left: rect.right + 16, top: Math.min(Math.max(12, rect.top), vh - 220) }
    : left
      ? { left: rect.left - 16 - card, top: Math.min(Math.max(12, rect.top), vh - 220) }
      : { left: Math.min(Math.max(12, rect.left), vw - card - 12), top: rect.bottom + 16 < vh - 200 ? rect.bottom + 16 : Math.max(12, rect.top - 216) }

  return (
    <div className="fixed inset-0 z-[60]" aria-live="polite">
      <div className="absolute inset-0" onClick={onClose} />
      <div aria-hidden className="pointer-events-none absolute rounded-xl ring-2 ring-accent-fg transition-all duration-200"
        style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2,
          boxShadow: '0 0 0 9999px var(--scrim)' }} />
      <div role="dialog" aria-modal="true" aria-label={`Tour step ${i + 1} of ${TOUR.length}: ${step.title}`}
        className="animate-in absolute rounded-xl border border-line bg-surface p-4 text-sm shadow-2xl" style={{ ...pos, width: card }}>
        <div className="text-xs font-medium text-muted">Step {i + 1} of {TOUR.length}</div>
        <h2 className="mt-1 text-base font-semibold">{step.title}</h2>
        <p className="mt-1 leading-relaxed text-muted">{step.body}</p>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" onClick={onClose} className="mr-auto text-muted hover:text-ink">Skip tour</button>
          {i > 0 && (
            <button type="button" onClick={() => setI(i - 1)}
              className="min-h-9 rounded-lg border border-line px-3 hover:bg-surface-2">Back</button>
          )}
          <button ref={nextRef} type="button" onClick={() => (last ? onClose() : setI(i + 1))}
            className="min-h-9 rounded-lg bg-accent px-3 font-semibold text-white hover:bg-accent-hover">
            {last ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  )
}
