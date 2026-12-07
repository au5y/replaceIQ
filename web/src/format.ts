export const usd = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export const int = (n: number | null) => (n === null ? '—' : n.toLocaleString('en-US'))

export const pct = (n: number | null, digits = 1) => (n === null ? '—' : `${(n * 100).toFixed(digits)}%`)

export const signedPct = (n: number | null) =>
  n === null ? '—' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n * 100).toFixed(1)}%`

/** margin_rep is (rep - dem) as a fraction: 0.04 -> "R+4", -0.12 -> "D+12" */
export const margin = (m: number | null) => {
  if (m === null) return '—'
  const pts = Math.abs(m * 100)
  if (pts < 0.5) return 'Even'
  return `${m > 0 ? 'R' : 'D'}+${pts.toFixed(pts < 10 ? 1 : 0)}`
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export interface MapColors {
  ramp: [number, string][]
  excluded: string
  background: string
  countyLine: string
  stateLine: string
  highlight: string
}

// Sequential blue for 0..100 match scores. On dark, the ramp runs dark -> light so the
// best matches are the brightest marks against the dark surface.
export const MAP_COLORS: Record<'light' | 'dark', MapColors> = {
  light: {
    ramp: [[0, '#cce3fd'], [25, '#84b9f3'], [50, '#338ced'], [75, '#1b64be'], [100, '#0e3d7e']],
    excluded: '#dcdcd8',
    background: '#eef1f4',
    countyLine: '#ffffff',
    stateLine: '#ffffff',
    highlight: '#1a1d21',
  },
  dark: {
    ramp: [[0, '#173a6b'], [25, '#1b64be'], [50, '#338ced'], [75, '#84b9f3'], [100, '#cce3fd']],
    excluded: '#3a3f47',
    background: '#11151a',
    countyLine: '#0e1116',
    stateLine: '#0e1116',
    highlight: '#ffffff',
  },
}
