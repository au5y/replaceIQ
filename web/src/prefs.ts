export type Lean = 'red' | 'blue' | 'purple'
export type TriState = 'any' | 'yes' | 'no'
export const ABORTION = ['protected', 'legal', 'restricted', 'banned'] as const
export const GUN_TIERS = ['strict', 'moderate', 'permissive'] as const
export type AbortionStatus = (typeof ABORTION)[number]
export type GunTier = (typeof GUN_TIERS)[number]

export const METRICS = ['affordability', 'cost_of_living', 'age', 'politics'] as const
export type Metric = (typeof METRICS)[number]

export const METRIC_LABEL: Record<Metric, string> = {
  affordability: 'Home affordability',
  cost_of_living: 'Cost of living',
  age: 'Median age',
  politics: 'Political lean',
}

export interface Preferences {
  weights: Record<Metric, number>
  targets: { age: number; age_tolerance: number; lean: Lean }
  dealbreakers: {
    abortion_status: AbortionStatus[]
    gun_law_tier: GunTier[]
    permitless_carry: TriState
    age_verification_law: TriState
  }
}

export const DEFAULT_PREFS: Preferences = {
  weights: { affordability: 5, cost_of_living: 5, age: 0, politics: 0 },
  targets: { age: 38, age_tolerance: 10, lean: 'purple' },
  dealbreakers: {
    abortion_status: [...ABORTION],
    gun_law_tier: [...GUN_TIERS],
    permitless_carry: 'any',
    age_verification_law: 'any',
  },
}

// Short query keys keep shared URLs readable: ?aff=8&col=5&pol=5&lean=blue&ab=protected,legal
const W_KEYS: Record<Metric, string> = { affordability: 'aff', cost_of_living: 'col', age: 'age', politics: 'pol' }

const num = (v: string | null, lo: number, hi: number, d: number) => {
  const n = v === null ? NaN : Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}
const pick = <T extends string>(v: string | null, allowed: readonly T[], d: T): T =>
  allowed.includes(v as T) ? (v as T) : d
const list = <T extends string>(v: string | null, allowed: readonly T[], d: T[]): T[] =>
  v === null ? d : (v.split(',').filter((x) => allowed.includes(x as T)) as T[])

export function prefsFromQuery(search: string): Preferences {
  const q = new URLSearchParams(search)
  const d = DEFAULT_PREFS
  const weights = { ...d.weights }
  for (const m of METRICS) weights[m] = num(q.get(W_KEYS[m]), 0, 10, d.weights[m])
  return {
    weights,
    targets: {
      age: num(q.get('ta'), 18, 80, d.targets.age),
      age_tolerance: num(q.get('tol'), 2, 40, d.targets.age_tolerance),
      lean: pick(q.get('lean'), ['red', 'blue', 'purple'] as const, d.targets.lean),
    },
    dealbreakers: {
      abortion_status: list(q.get('ab'), ABORTION, d.dealbreakers.abortion_status),
      gun_law_tier: list(q.get('gun'), GUN_TIERS, d.dealbreakers.gun_law_tier),
      permitless_carry: pick(q.get('pc'), ['any', 'yes', 'no'] as const, 'any'),
      age_verification_law: pick(q.get('av'), ['any', 'yes', 'no'] as const, 'any'),
    },
  }
}

export function prefsToQuery(p: Preferences): string {
  const q = new URLSearchParams()
  for (const m of METRICS) q.set(W_KEYS[m], String(p.weights[m]))
  if (p.weights.age > 0) {
    q.set('ta', String(p.targets.age))
    q.set('tol', String(p.targets.age_tolerance))
  }
  if (p.weights.politics > 0) q.set('lean', p.targets.lean)
  const d = p.dealbreakers
  if (d.abortion_status.length !== ABORTION.length) q.set('ab', d.abortion_status.join(','))
  if (d.gun_law_tier.length !== GUN_TIERS.length) q.set('gun', d.gun_law_tier.join(','))
  if (d.permitless_carry !== 'any') q.set('pc', d.permitless_carry)
  if (d.age_verification_law !== 'any') q.set('av', d.age_verification_law)
  return q.toString()
}
