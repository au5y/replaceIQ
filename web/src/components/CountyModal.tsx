import { useEffect, useState, type ReactNode } from 'react'
import { fetchBreakdown, fetchCounty, type Breakdown, type CountyDetail, type CountyJobs } from '../api'
import { cap, int, margin, pct, signedPct, usd } from '../format'
import { INDUSTRY_LABEL, METRIC_LABEL, METRICS, jobsActive, type Industry, type Metric, type Preferences } from '../prefs'
import { BriefcaseIcon } from './Icons'
import Modal from './Modal'

type Tab = 'overview' | 'work' | 'lifestyle' | 'living' | 'policy'
const TABS: [Tab, string][] = [
  ['overview', 'Overview'], ['work', 'Work'], ['lifestyle', 'Lifestyle'], ['living', 'Cost & housing'], ['policy', 'State policy'],
]

interface Props {
  geoId: string
  prefs: Preferences
  onClose: () => void
}

export default function CountyModal({ geoId, prefs, onClose }: Props) {
  const [detail, setDetail] = useState<CountyDetail | null>(null)
  const [bd, setBd] = useState<Breakdown | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(() => (jobsActive(prefs) ? 'work' : 'overview'))

  useEffect(() => {
    setDetail(null)
    fetchCounty(geoId).then(setDetail).catch((e) => setError(String(e)))
  }, [geoId])

  useEffect(() => {
    fetchBreakdown(geoId, prefs).then(setBd).catch((e) => setError(String(e)))
  }, [geoId, prefs])

  const name = detail ? `${detail.county_name}, ${detail.state_abbr}` : 'County details'
  const title = (
    <div className="flex items-start gap-4">
      <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold">{detail ? name : 'Loading…'}</h2>
        {detail && (
          <p className="text-sm text-muted">
            {detail.cbsa_title ? `${detail.cbsa_title} area · ` : ''}population {int(detail.population)}
          </p>
        )}
      </div>
      {bd && (
        <div className="ml-auto shrink-0 text-right">
          {bd.eligible ? (
            <>
              <div className="text-2xl font-bold tabular-nums">{bd.score?.toFixed(0)}%</div>
              <div className="text-xs text-muted">match</div>
            </>
          ) : (
            <div className="rounded-md bg-surface-2 px-2 py-1 text-xs text-muted">Excluded by a dealbreaker</div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <Modal title={title} label={name} onClose={onClose}>
      <div role="tablist" aria-label="County details" className="flex gap-1 overflow-x-auto border-b border-line px-5">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id}
            aria-controls={`panel-${id}`} onClick={() => setTab(id)}
            className={`-mb-px min-h-10 whitespace-nowrap border-b-2 px-3 text-sm ${tab === id
              ? 'border-accent-fg font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="space-y-6 px-5 py-5 text-sm">
        {error && <p className="text-danger-fg">{error}</p>}
        {detail && bd && tab === 'overview' && <Overview detail={detail} bd={bd} />}
        {detail && tab === 'work' && <Work detail={detail} prefs={prefs} />}
        {detail && tab === 'lifestyle' && <Lifestyle detail={detail} />}
        {detail && tab === 'living' && <Living detail={detail} />}
        {detail && tab === 'policy' && <Policy detail={detail} />}
      </div>
    </Modal>
  )
}

function Overview({ detail, bd }: { detail: CountyDetail; bd: Breakdown }) {
  return (
    <section>
      <h3 className="mb-2 font-semibold">Why it scored this way</h3>
      <ul className="sm:hidden">
        {METRICS.map((m) => {
          const s = bd.components[m]
          const w = bd.weights[m]
          return (
            <li key={m} className={`border-b border-line py-2.5 ${w === 0 ? 'text-muted' : ''}`}>
              <div className="flex justify-between gap-3">
                <span className="font-medium">{METRIC_LABEL[m]}</span>
                <span className="text-right tabular-nums text-muted">{rawValue(m, detail)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5">
                <span className="w-16 text-xs text-muted">Weight {w}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-sm bg-surface-2 ring-1 ring-line ring-inset">
                  <div className={`h-full rounded-sm ${w === 0 ? 'bg-muted/40' : 'bg-accent'}`} style={{ width: `${(s ?? 0) * 100}%` }} />
                </div>
                <span className="w-8 text-right font-semibold tabular-nums">{s === null ? '—' : Math.round(s * 100)}</span>
              </div>
            </li>
          )
        })}
      </ul>
      <table className="hidden w-full sm:table">
        <thead className="text-left text-xs text-muted">
          <tr>
            <th className="pb-1.5 font-normal">Factor</th>
            <th className="pb-1.5 font-normal">Weight</th>
            <th className="w-1/3 pb-1.5 font-normal">Score</th>
            <th className="pb-1.5 text-right font-normal">Raw value</th>
          </tr>
        </thead>
        <tbody>
          {METRICS.map((m) => {
            const s = bd.components[m]
            const w = bd.weights[m]
            return (
              <tr key={m} className={w === 0 ? 'text-muted' : ''}>
                <td className="py-1.5">{METRIC_LABEL[m]}</td>
                <td className="py-1.5 tabular-nums">{w}</td>
                <td className="py-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-sm bg-surface-2 ring-1 ring-line ring-inset">
                      <div className={`h-full rounded-sm ${w === 0 ? 'bg-muted/40' : 'bg-accent'}`}
                        style={{ width: `${(s ?? 0) * 100}%` }} />
                    </div>
                    <span className="w-8 text-right tabular-nums">{s === null ? '—' : Math.round(s * 100)}</span>
                  </div>
                </td>
                <td className="py-1.5 text-right tabular-nums">{rawValue(m, detail)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-muted">
        Match = weighted average of factor scores (0–100). Factors with weight 0, or without data, are left out.
      </p>
    </section>
  )
}

function Work({ detail, prefs }: { detail: CountyDetail; prefs: Preferences }) {
  const chosen = new Set<string>(prefs.jobs.industries)
  const rows = [...detail.jobs].sort((a, b) => Number(chosen.has(b.industry)) - Number(chosen.has(a.industry)))
  const mine = detail.jobs.filter((j) => chosen.has(j.industry))
  const metroTotal = mine.reduce<number | null>((s, j) => (j.metro_jobs === null ? s : (s ?? 0) + j.metro_jobs), null)

  return (
    <>
      <div className="flex items-start gap-2.5 rounded-lg bg-accent-soft p-3 text-accent-fg">
        <BriefcaseIcon className="mt-0.5 shrink-0" />
        <p>
          {prefs.jobs.remote ? 'You work remotely, so jobs don’t affect the score.'
            : mine.length === 0 ? 'Pick industries in step 2 to score counties on jobs in your field.'
            : <>Scored on <b>{mine.map((j) => INDUSTRY_LABEL[j.industry as Industry]).join(', ')}</b>, measured by {measureLabel(prefs)}.</>}
        </p>
      </div>

      {detail.jobs.length === 0 ? (
        <p className="text-muted">Job data hasn’t been loaded. Run the ETL with JOBS_ENABLED=true.</p>
      ) : (
        <section>
          <h3 className="mb-2 font-semibold">Jobs by industry</h3>
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full tabular-nums">
              <thead className="bg-surface-2 text-left text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-normal">Industry</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Jobs</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Concentration</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">Avg. weekly pay</th>
                  <th scope="col" className="px-3 py-2 text-right font-normal">1-yr change</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((j) => <JobRow key={j.industry} j={j} mine={chosen.has(j.industry)} />)}
              </tbody>
            </table>
          </div>
          <ul className="mt-2 space-y-1 text-xs text-muted">
            <li>Concentration above 1.0 means more of these jobs than the U.S. average for a place this size.</li>
            <li>“Not published”: BLS hides figures when a county has very few employers in an industry. It scores 0 on jobs.</li>
            <li>“≥”: part of the industry wasn’t published, so the real number is higher.</li>
          </ul>
        </section>
      )}

      {mine.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Card label="Median household income" value={usd(detail.median_household_income)} />
          <Card label={`Jobs in your industries, ${detail.cbsa_title ? `${detail.cbsa_title} area` : 'county only (no metro area)'}`}
            value={detail.cbsa_title ? int(metroTotal) : int(mine.reduce((s, j) => s + (j.jobs ?? 0), 0))} />
        </div>
      )}
      <p className="text-xs text-muted">Source: BLS Quarterly Census of Employment and Wages, annual averages.</p>
    </>
  )
}

function JobRow({ j, mine }: { j: CountyJobs; mine: boolean }) {
  return (
    <tr className={`border-t border-line ${mine ? 'bg-accent-soft/50' : ''}`}>
      <th scope="row" className={`px-3 py-2 text-left ${mine ? 'font-semibold' : 'font-normal'}`}>
        {j.label}{mine && <span className="sr-only"> (your industry)</span>}
      </th>
      {j.suppressed ? (
        <td colSpan={4} className="px-3 py-2 text-right text-muted">Not published</td>
      ) : (
        <>
          <td className="px-3 py-2 text-right">{j.partial ? '≥ ' : ''}{int(j.jobs)}</td>
          <td className="px-3 py-2 text-right">{j.lq === null ? '—' : j.lq.toFixed(2)}</td>
          <td className="px-3 py-2 text-right">{usd(j.weekly_wage)}</td>
          <td className="px-3 py-2 text-right">{signedPct(j.pct_chg_1yr)}</td>
        </>
      )}
    </tr>
  )
}

function Lifestyle({ detail: d }: { detail: CountyDetail }) {
  if (d.walk_index === null && d.summer_high_f === null && d.sunny_pct === null)
    return <p className="text-muted">Lifestyle data hasn’t been loaded. Run the ETL with LIFESTYLE_ENABLED=true.</p>
  const deg = (n: number | null) => (n === null ? '—' : `${Math.round(n)}°F`)
  return (
    <>
      <section>
        <h3 className="mb-1 font-semibold">Getting around</h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1">
          <Stat label="Walkability index (1–20)" value={d.walk_index?.toFixed(1) ?? '—'} sub="Population-weighted, EPA" />
          <Stat label="Residents within ¼ mile of transit" value={pct(d.transit_stop_access_pct, 0)} />
          <Stat label="Commute by transit" value={pct(d.transit_commute_pct)} />
          <Stat label="Commute by walking or bike" value={pct(d.walk_bike_commute_pct)} />
          <Stat label="Work from home" value={pct(d.work_from_home_pct)} />
        </div>
      </section>
      <section>
        <h3 className="mb-1 font-semibold">Climate & outdoors</h3>
        <div className="grid grid-cols-2 gap-x-6 gap-y-1">
          <Stat label="Summer high (Jun–Aug avg.)" value={deg(d.summer_high_f)} />
          <Stat label="Winter low (Dec–Feb avg.)" value={deg(d.winter_low_f)} />
          <Stat label="Precipitation per year" value={d.annual_precip_in === null ? '—' : `${Math.round(d.annual_precip_in)} in`} />
          <Stat label="Clear-sky share of the year" value={d.sunny_pct === null ? '—' : `${Math.round(d.sunny_pct)}%`} />
          <Stat label="Water area" value={pct(d.water_pct)} sub="Lakes, rivers and coastal water" />
        </div>
      </section>
      <p className="text-xs text-muted">
        Sources: EPA National Walkability Index; Census ACS commuting (B08301); NOAA nClimDiv 1991–2020 normals;
        NASA POWER cloud cover; Census Gazetteer.
      </p>
    </>
  )
}

function Living({ detail }: { detail: CountyDetail }) {
  return (
    <section className="grid grid-cols-2 gap-x-6 gap-y-1">
      <Stat label="Median home value (Census)" value={usd(detail.median_home_value)} />
      <Stat label="Typical home value (Zillow, newer)" value={usd(detail.zhvi_home_value)} />
      <Stat label="Median household income" value={usd(detail.median_household_income)} />
      <Stat label="Price-to-income ratio" value={detail.price_to_income?.toFixed(1) ?? '—'} />
      <Stat label="Regional price parity" value={detail.rpp?.toFixed(1) ?? '—'} sub={detail.rpp_area ?? undefined} />
      <Stat label="Median age" value={detail.median_age?.toFixed(1) ?? '—'} />
      <Stat label="2024 presidential margin" value={margin(detail.margin_rep)}
        sub={`D ${pct(detail.dem_pct)} · R ${pct(detail.rep_pct)}${detail.election_note ? ` · ${detail.election_note}` : ''}`} />
      <Stat label="Population" value={int(detail.population)} />
    </section>
  )
}

function Policy({ detail }: { detail: CountyDetail }) {
  return (
    <section className="grid grid-cols-2 gap-x-6 gap-y-1">
      <h3 className="col-span-2 mb-1 font-semibold">{detail.state_name}</h3>
      <Stat label="Abortion" value={cap(detail.abortion_status)} sub={detail.abortion_detail ?? undefined} />
      <Stat label="Gun law tier" value={cap(detail.gun_law_tier)} />
      <Stat label="Permitless carry" value={detail.permitless_carry ? 'Yes' : 'No'} />
      <Stat label="Adult-site age verification" value={detail.age_verification_law ? 'Yes' : 'No'} />
      {detail.policy_notes && <p className="col-span-2 rounded-md bg-warn-bg p-2 text-xs text-warn-fg">{detail.policy_notes}</p>}
      <p className="col-span-2 mt-2 text-xs text-muted">
        Sources: <a className="underline" href="https://www.guttmacher.org/state-policy" target="_blank" rel="noreferrer">Guttmacher</a>,{' '}
        <a className="underline" href="https://giffords.org/lawcenter/gun-laws/" target="_blank" rel="noreferrer">Giffords Law Center</a>,{' '}
        <a className="underline" href="https://www.freespeechcoalition.com/age-verification-bills" target="_blank" rel="noreferrer">Free Speech Coalition</a>.
        Laws change; verify before deciding.
      </p>
    </section>
  )
}

const measureLabel = (p: Preferences) =>
  ({ count: 'job count', concentration: 'concentration', pay: 'pay' })[p.jobs.measure]

function rawValue(m: Metric, d: CountyDetail) {
  switch (m) {
    case 'affordability':
      return d.price_to_income === null ? '—' : `${d.price_to_income.toFixed(1)}× income`
    case 'cost_of_living':
      return d.rpp === null ? '—' : `RPP ${d.rpp.toFixed(1)}`
    case 'age':
      return d.median_age === null ? '—' : `${d.median_age.toFixed(1)} yrs`
    case 'politics':
      return margin(d.margin_rep)
    case 'jobs':
      return 'See Work tab'
    case 'walkability':
      return d.walk_index === null ? '—' : `Index ${d.walk_index.toFixed(1)}`
    case 'transit':
      return d.transit_stop_access_pct === null ? '—' : `${pct(d.transit_stop_access_pct, 0)} near a stop`
    case 'climate':
      return d.summer_high_f === null ? '—'
        : `${Math.round(d.summer_high_f)}° / ${d.winter_low_f === null ? '—' : Math.round(d.winter_low_f)}°F`
    case 'sunshine':
      return d.sunny_pct === null ? '—' : `${Math.round(d.sunny_pct)}% clear`
    case 'water':
      return pct(d.water_pct)
  }
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="py-1.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="font-medium tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  )
}

function Card({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
    </div>
  )
}
