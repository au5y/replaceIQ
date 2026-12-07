import { useEffect, useState } from 'react'
import { fetchMeta, type Source } from '../api'
import Modal from './Modal'

export default function MethodologyModal({ onClose }: { onClose: () => void }) {
  const [sources, setSources] = useState<Source[] | null>(null)
  useEffect(() => {
    fetchMeta().then((m) => setSources(m.sources)).catch(() => setSources([]))
  }, [])

  return (
    <Modal title={<h2 className="text-lg font-semibold">Methodology &amp; sources</h2>} label="Methodology and sources" onClose={onClose}>
      <div className="space-y-5 px-5 py-5 text-sm leading-relaxed">
        <section>
          <h3 className="mb-1 font-semibold">Scoring</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Dealbreakers remove every county in a state whose law doesn't match your selection.</li>
            <li>Each factor becomes a 0–1 score:
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li><b>Home affordability:</b> median home value ÷ median household income, as a percentile rank (lowest ratio = 1).</li>
                <li><b>Cost of living:</b> BEA Regional Price Parity for the county's metro area (or the state's non-metro portion), as a percentile rank (cheapest = 1).</li>
                <li><b>Median age:</b> 1 at your target, falling linearly to 0 at ± your tolerance.</li>
                <li><b>Job market:</b> for each industry you pick, a percentile rank of jobs (count), share of local jobs vs. the U.S. (concentration) or average weekly pay; averaged across your industries. Industries BLS doesn’t publish for a county score 0. Skipped entirely if you work remotely.</li>
                <li><b>Walkability:</b> EPA National Walkability Index for each block group, weighted by population, as a percentile rank.</li>
                <li><b>Public transit:</b> average of two percentile ranks: share of residents within ¼ mile of a transit stop (EPA Smart Location Database) and share of workers commuting by transit (ACS).</li>
                <li><b>Climate:</b> average summer high and winter low (NOAA, 1991–2020). Each is 1 at your target, falling to 0 at ± your tolerance; the two are averaged.</li>
                <li><b>Sunshine:</b> 100 − average annual cloud cover (NASA POWER), as a percentile rank.</li>
                <li><b>Lakes &amp; coast:</b> water area as a share of total county area, as a percentile rank.</li>
                <li><b>Political lean:</b> 2024 presidential margin. <i>Red/Blue:</i> 1 at a 20-point margin or more for your side, falling to 0 at a 20-point margin the other way. <i>Swing:</i> 1 at a tie, 0 at a 25-point margin either way.</li>
              </ul>
            </li>
            <li>Match = Σ(weight × score) ÷ Σ(weight) × 100. Factors without data for a county are skipped for that county.</li>
          </ol>
          <p className="mt-2">Percentile ranks are used instead of min–max scaling so a handful of very expensive counties don't compress everyone else toward the top.</p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold">Policy categories</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li><b>Abortion:</b> protected (explicit constitutional or statutory right), legal (allowed to about viability, no explicit protection), restricted (limit before viability, e.g. 6–18 weeks, or access in litigation), banned (total or near-total ban).</li>
            <li><b>Gun law tier:</b> strict (assault-weapon sales restriction + universal background checks or permit-to-purchase), moderate (universal background checks or permit-to-purchase only), permissive (neither).</li>
            <li><b>Permitless carry:</b> concealed carry allowed without a permit for adults.</li>
            <li><b>Adult-site age verification:</b> state law requires age verification for adult websites.</li>
          </ul>
          <p className="mt-2 rounded-md bg-warn-bg p-2 text-warn-fg">Policy data is maintained by hand in <code>data/state_policies.csv</code>. Laws change through legislation and court rulings; confirm a state's current status before relying on it.</p>
        </section>

        <section>
          <h3 className="mb-1 font-semibold">Known caveats</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>Alaska reports presidential results by house district, so every borough shows the statewide result.</li>
            <li>Kalawao County, HI votes with Maui County.</li>
            <li>Connecticut uses its nine planning regions (Census county-equivalents since 2022).</li>
            <li>Job figures are BLS QCEW annual averages by county of the workplace, not where workers live. Small counties often have industries withheld for confidentiality; concentration in very small counties can swing on one employer.</li>
            <li>Walkability and transit stop access come from 2021 EPA data on 2010 block groups. Connecticut planning regions use the old county that mostly overlaps them, as do the few counties renamed or split since 2010.</li>
            <li>Climate uses NOAA county averages. Sunshine comes from a roughly 50 km grid, so it's coarse within a county. Water area includes Great Lakes and coastal water inside county lines.</li>
            <li>ACS home values are owner estimates averaged over five years; the Zillow figure in county details is newer but isn't used in scoring.</li>
          </ul>
        </section>

        <section>
          <h3 className="mb-1 font-semibold">Data sources</h3>
          {sources === null ? (
            <p className="text-muted">Loading…</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="text-muted">
                <tr><th className="pb-1 font-normal">Source</th><th className="pb-1 font-normal">Vintage</th><th className="pb-1 font-normal">Loaded</th></tr>
              </thead>
              <tbody>
                {sources.map((s) => (
                  <tr key={s.key} className="border-t border-line align-top">
                    <td className="py-1.5 pr-3">
                      {s.url?.startsWith('http') && !s.url.includes(' ; ') ? (
                        <a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.name}</a>
                      ) : s.name}
                    </td>
                    <td className="py-1.5 pr-3 tabular-nums">{s.vintage}</td>
                    <td className="py-1.5 tabular-nums">{new Date(s.loaded_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </Modal>
  )
}
