export type Lean = 'red' | 'blue' | 'purple'
export type TriState = 'any' | 'yes' | 'no'
export type JobMeasure = 'count' | 'concentration' | 'pay'
export const ABORTION = ['protected', 'legal', 'restricted', 'banned'] as const
export const GUN_TIERS = ['strict', 'moderate', 'permissive'] as const
export type AbortionStatus = (typeof ABORTION)[number]
export type GunTier = (typeof GUN_TIERS)[number]

// Mirrors etl/relocateiq_etl/jobs.py INDUSTRIES.
export const INDUSTRIES = [
  ['healthcare', 'Healthcare'],
  ['tech', 'Tech & professional'],
  ['education', 'Education'],
  ['manufacturing', 'Manufacturing'],
  ['finance', 'Finance & insurance'],
  ['government', 'Government'],
  ['construction', 'Construction'],
  ['energy', 'Energy & utilities'],
  ['hospitality', 'Hospitality & food'],
  ['retail', 'Retail'],
  ['logistics', 'Transportation & logistics'],
] as const
export type Industry = (typeof INDUSTRIES)[number][0]
const INDUSTRY_IDS = INDUSTRIES.map(([id]) => id)
export const INDUSTRY_LABEL = Object.fromEntries(INDUSTRIES) as Record<Industry, string>

export const METRICS = ['affordability', 'cost_of_living', 'age', 'politics', 'jobs'] as const
export type Metric = (typeof METRICS)[number]

export const METRIC_LABEL: Record<Metric, string> = {
  affordability: 'Home affordability',
  cost_of_living: 'Cost of living',
  age: 'Median age',
  politics: 'Political lean',
  jobs: 'Job market',
}

export interface Preferences {
  weights: Record<Metric, number>
  targets: { age: number; age_tolerance: number; lean: Lean }
  jobs: { industries: Industry[]; measure: JobMeasure; remote: boolean }
  dealbreakers: {
    abortion_status: AbortionStatus[]
    gun_law_tier: GunTier[]
    permitless_carry: TriState
    age_verification_law: TriState
  }
}

export const DEFAULT_PREFS: Preferences = {
  weights: { affordability: 5, cost_of_living: 5, age: 0, politics: 0, jobs: 0 },
  targets: { age: 38, age_tolerance: 10, lean: 'purple' },
  jobs: { industries: [], measure: 'count', remote: false },
  dealbreakers: {
    abortion_status: [...ABORTION],
    gun_law_tier: [...GUN_TIERS],
    permitless_carry: 'any',
    age_verification_law: 'any',
  },
}

/** Whether the jobs factor actually counts toward the score. */
export const jobsActive = (p: Preferences) => p.weights.jobs > 0 && !p.jobs.remote && p.jobs.industries.length > 0

// Short query keys keep shared URLs readable: ?aff=8&col=5&job=7&ind=healthcare,tech&lean=blue
const W_KEYS: Record<Metric, string> = {
  affordability: 'aff', cost_of_living: 'col', age: 'age', politics: 'pol', jobs: 'job',
}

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
    jobs: {
      industries: list(q.get('ind'), INDUSTRY_IDS, d.jobs.industries),
      measure: pick(q.get('jm'), ['count', 'concentration', 'pay'] as const, d.jobs.measure),
      remote: q.get('remote') === '1',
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
  for (const m of METRICS) if (m !== 'jobs' || p.weights.jobs > 0) q.set(W_KEYS[m], String(p.weights[m]))
  if (p.weights.age > 0) {
    q.set('ta', String(p.targets.age))
    q.set('tol', String(p.targets.age_tolerance))
  }
  if (p.weights.politics > 0) q.set('lean', p.targets.lean)
  if (p.jobs.industries.length) q.set('ind', p.jobs.industries.join(','))
  if (p.jobs.measure !== 'count') q.set('jm', p.jobs.measure)
  if (p.jobs.remote) q.set('remote', '1')
  const d = p.dealbreakers
  if (d.abortion_status.length !== ABORTION.length) q.set('ab', d.abortion_status.join(','))
  if (d.gun_law_tier.length !== GUN_TIERS.length) q.set('gun', d.gun_law_tier.join(','))
  if (d.permitless_carry !== 'any') q.set('pc', d.permitless_carry)
  if (d.age_verification_law !== 'any') q.set('av', d.age_verification_law)
  return q.toString()
}
