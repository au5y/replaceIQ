export const usd = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

export const int = (n: number | null) => (n === null ? '—' : n.toLocaleString('en-US'))

export const pct = (n: number | null, digits = 1) => (n === null ? '—' : `${(n * 100).toFixed(digits)}%`)

/** margin_rep is (rep - dem) as a fraction: 0.04 -> "R+4", -0.12 -> "D+12" */
export const margin = (m: number | null) => {
  if (m === null) return '—'
  const pts = Math.abs(m * 100)
  if (pts < 0.5) return 'Even'
  return `${m > 0 ? 'R' : 'D'}+${pts.toFixed(pts < 10 ? 1 : 0)}`
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// Sequential blue ramp (light -> dark) for 0..100 match scores.
export const RAMP: [number, string][] = [
  [0, '#cce3fd'],
  [25, '#84b9f3'],
  [50, '#338ced'],
  [75, '#1b64be'],
  [100, '#0e3d7e'],
]
export const EXCLUDED = '#dcdcd8'
