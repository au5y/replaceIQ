import { useEffect, useState } from 'react'
import { fetchBreakdown, fetchCounty, type Breakdown, type CountyDetail } from '../api'
import { cap, int, margin, pct, usd } from '../format'
import { METRIC_LABEL, METRICS, type Preferences } from '../prefs'
import Modal from './Modal'

interface Props {
  geoId: string
  prefs: Preferences
  onClose: () => void
}

export default function CountyModal({ geoId, prefs, onClose }: Props) {
  const [detail, setDetail] = useState<CountyDetail | null>(null)
  const [bd, setBd] = useState<Breakdown | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setDetail(null)
    fetchCounty(geoId).then(setDetail).catch((e) => setError(String(e)))
  }, [geoId])

  useEffect(() => {
    fetchBreakdown(geoId, prefs).then(setBd).catch((e) => setError(String(e)))
  }, [geoId, prefs])

  const title = detail ? (
    <>
      <h2 className="truncate text-lg font-semibold">{detail.county_name}, {detail.state_abbr}</h2>
      <p className="text-sm text-neutral-600">
        {bd?.eligible === false ? 'Excluded by a dealbreaker' : bd?.score != null ? `${bd.score.toFixed(0)}% match` : ' '}
      </p>
    </>
  ) : (
    <h2 className="text-lg font-semibold">Loading…</h2>
  )

  return (
    <Modal title={title} onClose={onClose}>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {detail && bd && (
        <div className="space-y-6 text-sm">
          <section>
            <h3 className="mb-2 font-semibold">Why it scored this way</h3>
            <table className="w-full">
              <thead className="text-left text-xs text-neutral-500">
                <tr>
                  <th className="pb-1 font-normal">Factor</th>
                  <th className="pb-1 font-normal">Weight</th>
                  <th className="w-1/3 pb-1 font-normal">Score</th>
                  <th className="pb-1 text-right font-normal">Raw value</th>
                </tr>
              </thead>
              <tbody>
                {METRICS.map((m) => {
                  const s = bd.components[m]
                  const w = bd.weights[m]
                  return (
                    <tr key={m} className={w === 0 ? 'text-neutral-400' : ''}>
                      <td className="py-1">{METRIC_LABEL[m]}</td>
                      <td className="py-1 tabular-nums">{w}</td>
                      <td className="py-1">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-neutral-200">
                            <div className="h-full rounded-sm" style={{ width: `${(s ?? 0) * 100}%`,
                              background: w === 0 ? '#b5b5b5' : '#338ced' }} />
                          </div>
                          <span className="w-8 text-right tabular-nums">{s === null ? '—' : Math.round(s * 100)}</span>
                        </div>
                      </td>
                      <td className="py-1 text-right tabular-nums">{rawValue(m, detail)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-neutral-500">
              Match = weighted average of factor scores (0–100). Factors with weight 0 or no data are ignored.
            </p>
          </section>

          <section className="grid grid-cols-2 gap-x-6 gap-y-1">
            <h3 className="col-span-2 mb-1 font-semibold">County stats</h3>
            <Stat label="Population" value={int(detail.population)} />
            <Stat label="Median age" value={detail.median_age?.toFixed(1) ?? '—'} />
            <Stat label="Median home value (ACS)" value={usd(detail.median_home_value)} />
            <Stat label="Typical home value (Zillow)" value={usd(detail.zhvi_home_value)} />
            <Stat label="Median household income" value={usd(detail.median_household_income)} />
            <Stat label="Price-to-income ratio" value={detail.price_to_income?.toFixed(1) ?? '—'} />
            <Stat label="Regional price parity" value={detail.rpp?.toFixed(1) ?? '—'} sub={detail.rpp_area ?? undefined} />
            <Stat label="2024 presidential margin" value={margin(detail.margin_rep)}
              sub={`D ${pct(detail.dem_pct)} · R ${pct(detail.rep_pct)}${detail.election_note ? ` · ${detail.election_note}` : ''}`} />
          </section>

          <section className="grid grid-cols-2 gap-x-6 gap-y-1">
            <h3 className="col-span-2 mb-1 font-semibold">{detail.state_name} state policy</h3>
            <Stat label="Abortion" value={cap(detail.abortion_status)} sub={detail.abortion_detail ?? undefined} />
            <Stat label="Gun law tier" value={cap(detail.gun_law_tier)} />
            <Stat label="Permitless carry" value={detail.permitless_carry ? 'Yes' : 'No'} />
            <Stat label="Adult-site age verification" value={detail.age_verification_law ? 'Yes' : 'No'} />
            {detail.policy_notes && <p className="col-span-2 text-xs text-amber-800">{detail.policy_notes}</p>}
            <p className="col-span-2 mt-1 text-xs text-neutral-500">
              Sources: <a className="underline" href="https://www.guttmacher.org/state-policy" target="_blank" rel="noreferrer">Guttmacher</a>,{' '}
              <a className="underline" href="https://giffords.org/lawcenter/gun-laws/" target="_blank" rel="noreferrer">Giffords Law Center</a>,{' '}
              <a className="underline" href="https://www.freespeechcoalition.com/age-verification-bills" target="_blank" rel="noreferrer">Free Speech Coalition tracker</a>.
              Laws change; verify before deciding.
            </p>
          </section>
        </div>
      )}
    </Modal>
  )
}

function rawValue(m: (typeof METRICS)[number], d: CountyDetail) {
  switch (m) {
    case 'affordability':
      return d.price_to_income === null ? '—' : `${d.price_to_income.toFixed(1)}× income`
    case 'cost_of_living':
      return d.rpp === null ? '—' : `RPP ${d.rpp.toFixed(1)}`
    case 'age':
      return d.median_age === null ? '—' : `${d.median_age.toFixed(1)} yrs`
    case 'politics':
      return margin(d.margin_rep)
  }
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="py-1">
      <div className="text-xs text-neutral-500">{label}</div>
      <div className="font-medium tabular-nums">{value}</div>
      {sub && <div className="text-xs text-neutral-500">{sub}</div>}
    </div>
  )
}
