import type { Metric, Preferences } from './prefs'

export type Components = Record<Metric, number | null>

export interface TopCounty {
  geo_id: string
  name: string
  state: string
  score: number
  components: Components
}

export interface ScoreResponse {
  scores: Record<string, number>
  top: TopCounty[]
  eligible: number
  excluded: number
}

export interface CountyJobs {
  industry: string
  label: string
  jobs: number | null
  weekly_wage: number | null
  pct_chg_1yr: number | null
  lq: number | null
  metro_jobs: number | null
  partial: boolean
  suppressed: boolean
}

export interface CountyDetail {
  geo_id: string
  county_name: string
  state_name: string
  state_abbr: string
  population: number | null
  median_home_value: number | null
  median_household_income: number | null
  median_age: number | null
  zhvi_home_value: number | null
  price_to_income: number | null
  rpp: number | null
  rpp_area: string | null
  dem_pct: number | null
  rep_pct: number | null
  margin_rep: number | null
  election_note: string | null
  abortion_status: string
  abortion_detail: string | null
  gun_law_tier: string
  permitless_carry: boolean
  age_verification_law: boolean
  policy_notes: string | null
  cbsa_title: string | null
  walk_index: number | null
  transit_stop_access_pct: number | null
  transit_commute_pct: number | null
  walk_bike_commute_pct: number | null
  work_from_home_pct: number | null
  summer_high_f: number | null
  winter_low_f: number | null
  annual_precip_in: number | null
  sunny_pct: number | null
  water_pct: number | null
  jobs: CountyJobs[]
}

export interface Breakdown {
  eligible: boolean
  score: number | null
  components: Components
  weights: Record<Metric, number>
}

export interface Source {
  key: string
  name: string
  url: string | null
  vintage: string | null
  loaded_at: string
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

const post = (url: string, body: unknown, signal?: AbortSignal) =>
  fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal })

export const fetchScores = (p: Preferences, signal?: AbortSignal) =>
  post('/api/score', p, signal).then((r) => json<ScoreResponse>(r))

export const fetchCounty = (id: string) => fetch(`/api/county/${id}`).then((r) => json<CountyDetail>(r))

export const fetchBreakdown = (id: string, p: Preferences) =>
  post(`/api/county/${id}/breakdown`, p).then((r) => json<Breakdown>(r))

export const fetchMeta = () => fetch('/api/meta').then((r) => json<{ sources: Source[] }>(r))
