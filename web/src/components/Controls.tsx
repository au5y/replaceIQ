import { useState, type ReactNode } from 'react'
import { cap } from '../format'
import {
  ABORTION, GUN_TIERS, INDUSTRIES, LIFESTYLE_METRICS, METRIC_LABEL,
  type Industry, type JobMeasure, type Lean, type Metric, type Preferences, type TriState,
} from '../prefs'

interface Props {
  prefs: Preferences
  onChange: (p: Preferences) => void
  /** Phone layout: show only this step (1-4). Omit to show all. */
  activeStep?: number
}

/** Short step names for the phone step tabs. */
export const STEP_TITLES = ['Priorities', 'Work', 'Lifestyle', 'State laws'] as const

const LIVING: Exclude<Metric, 'jobs'>[] = ['affordability', 'cost_of_living', 'age', 'politics']

const HINT: Record<Exclude<Metric, 'jobs'>, string> = {
  affordability: 'Home price compared with local income',
  cost_of_living: 'Everyday prices vs. the U.S. average',
  age: 'How close the median age is to your target',
  politics: '2024 presidential vote margin',
  walkability: 'EPA walkability index: street grid, mixed uses, transit',
  transit: 'Residents near a stop, and how many commute by transit',
  climate: 'How close summer highs and winter lows are to yours',
  sunshine: 'Share of the year with clear skies',
  water: 'Lakes, rivers and coastline as a share of the county',
}

const CLIMATE_PRESETS: [string, number, number][] = [
  ['Hot', 92, 45], ['Warm', 88, 38], ['Four seasons', 84, 22], ['Cool', 76, 25],
]

export default function Controls({ prefs, onChange, activeStep }: Props) {
  const [moreDeals, setMoreDeals] = useState(false)
  const setWeight = (m: Metric, v: number) => onChange({ ...prefs, weights: { ...prefs.weights, [m]: v } })
  const setTarget = <K extends keyof Preferences['targets']>(k: K, v: Preferences['targets'][K]) =>
    onChange({ ...prefs, targets: { ...prefs.targets, [k]: v } })
  const setJobs = <K extends keyof Preferences['jobs']>(k: K, v: Preferences['jobs'][K]) =>
    onChange({ ...prefs, jobs: { ...prefs.jobs, [k]: v } })
  const setDeal = <K extends keyof Preferences['dealbreakers']>(k: K, v: Preferences['dealbreakers'][K]) =>
    onChange({ ...prefs, dealbreakers: { ...prefs.dealbreakers, [k]: v } })
  const toggle = <T extends string>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  const toggleIndustry = (id: Industry) => {
    const industries = toggle(prefs.jobs.industries, id)
    // Picking the first industry with the weight at 0 would do nothing visible: give it a sensible weight.
    const weights = industries.length && prefs.weights.jobs === 0 ? { ...prefs.weights, jobs: 5 } : prefs.weights
    onChange({ ...prefs, weights, jobs: { ...prefs.jobs, industries } })
  }

  const allZero = Object.values(prefs.weights).every((w) => w === 0)
  const jobsNoIndustry = prefs.weights.jobs > 0 && !prefs.jobs.remote && prefs.jobs.industries.length === 0

  const show = (n: number) => activeStep === undefined || activeStep === n

  return (
    <div className="space-y-6">
      {show(1) && <Step n={1} title="What matters to you" subtitle="0 ignores a factor, 10 makes it count most." tour="priorities">
        {LIVING.map((m) => (
          <div key={m}>
            <Slider id={`w-${m}`} label={METRIC_LABEL[m]} value={prefs.weights[m]} onChange={(v) => setWeight(m, v)} />
            <p className="text-xs text-muted">{HINT[m]}</p>
            {m === 'age' && prefs.weights.age > 0 && (
              <div className="mt-2 grid grid-cols-2 gap-3 rounded-lg bg-surface-2 p-2.5 text-xs">
                <NumberField label="Target age" value={prefs.targets.age} min={18} max={80}
                  onChange={(v) => setTarget('age', v)} />
                <NumberField label="± tolerance (years)" value={prefs.targets.age_tolerance} min={2} max={40}
                  onChange={(v) => setTarget('age_tolerance', v)} />
              </div>
            )}
            {m === 'politics' && prefs.weights.politics > 0 && (
              <div className="mt-2">
                <Segmented<Lean> label="Political preference" value={prefs.targets.lean}
                  options={[['red', 'Prefer red'], ['purple', 'Prefer swing'], ['blue', 'Prefer blue']]}
                  onChange={(v) => setTarget('lean', v)} />
              </div>
            )}
          </div>
        ))}
      </Step>}

      {show(2) && <Step n={2} title="Where you can work" subtitle="Pick your industries. Counties with more of that work score higher."
        tour="jobs" boxed>
        <div role="group" aria-label="Industries" className="flex flex-wrap gap-1.5">
          {INDUSTRIES.map(([id, label]) => {
            const on = prefs.jobs.industries.includes(id)
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => toggleIndustry(id)}
                disabled={prefs.jobs.remote}
                className={`min-h-8 rounded-full border px-3 text-xs transition-colors disabled:opacity-50 ${on
                  ? 'border-accent-fg bg-accent-soft font-medium text-accent-fg'
                  : 'border-line bg-surface text-ink hover:bg-surface-2'}`}>
                {label}
              </button>
            )
          })}
        </div>
        <Slider id="w-jobs" label="Job market weight" value={prefs.weights.jobs} disabled={prefs.jobs.remote}
          onChange={(v) => setWeight('jobs', v)} />
        <Segmented<JobMeasure> label="Measure by" value={prefs.jobs.measure} disabled={prefs.jobs.remote}
          options={[['count', 'Job count'], ['concentration', 'Concentration'], ['pay', 'Pay']]}
          onChange={(v) => setJobs('measure', v)} />
        <p className="text-xs text-muted">
          {prefs.jobs.measure === 'count' && 'Total jobs in your industries. Favors bigger places.'}
          {prefs.jobs.measure === 'concentration' && 'Share of local jobs vs. the U.S. Finds industry hubs of any size.'}
          {prefs.jobs.measure === 'pay' && 'Average weekly pay in your industries.'}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4" checked={prefs.jobs.remote}
            onChange={(e) => setJobs('remote', e.target.checked)} />
          I work remotely, skip job scoring
        </label>
        {jobsNoIndustry && <Notice>Pick at least one industry for the job market to count.</Notice>}
      </Step>}

      {show(3) && <Step n={3} title="Lifestyle & climate" subtitle="Getting around, weather and the outdoors." tour="lifestyle">
        {LIFESTYLE_METRICS.map((m) => (
          <div key={m}>
            <Slider id={`w-${m}`} label={METRIC_LABEL[m]} value={prefs.weights[m]} onChange={(v) => setWeight(m, v)} />
            <p className="text-xs text-muted">{HINT[m]}</p>
            {m === 'climate' && prefs.weights.climate > 0 && (
              <div className="mt-2 space-y-2.5 rounded-lg bg-surface-2 p-2.5 text-xs">
                <div role="group" aria-label="Climate presets" className="flex flex-wrap gap-1.5">
                  {CLIMATE_PRESETS.map(([label, hi, lo]) => {
                    const on = prefs.targets.summer_high === hi && prefs.targets.winter_low === lo
                    return (
                      <button key={label} type="button" aria-pressed={on}
                        onClick={() => onChange({ ...prefs, targets: { ...prefs.targets, summer_high: hi, winter_low: lo } })}
                        className={`min-h-7 rounded-full border px-2.5 ${on
                          ? 'border-accent-fg bg-accent-soft font-medium text-accent-fg'
                          : 'border-line bg-surface text-ink hover:bg-surface-2'}`}>
                        {label}
                      </button>
                    )
                  })}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <NumberField label="Summer high" value={prefs.targets.summer_high} min={50} max={110}
                    onChange={(v) => setTarget('summer_high', v)} />
                  <NumberField label="Winter low" value={prefs.targets.winter_low} min={-20} max={70}
                    onChange={(v) => setTarget('winter_low', v)} />
                  <NumberField label="± tolerance" value={prefs.targets.climate_tolerance} min={2} max={40}
                    onChange={(v) => setTarget('climate_tolerance', v)} />
                </div>
                <p className="text-muted">Degrees °F. Daily highs averaged over Jun–Aug, lows over Dec–Feb.</p>
              </div>
            )}
          </div>
        ))}
      </Step>}

      {show(4) && <Step n={4} title="Dealbreakers" subtitle="Uncheck anything you won’t live with. Those states turn gray." tour="dealbreakers">
        <Fieldset legend="Abortion access">
          {ABORTION.map((s) => (
            <Check key={s} label={cap(s)} checked={prefs.dealbreakers.abortion_status.includes(s)}
              onChange={() => setDeal('abortion_status', toggle(prefs.dealbreakers.abortion_status, s))} />
          ))}
        </Fieldset>
        {moreDeals ? (
          <>
            <Fieldset legend="Gun law tier">
              {GUN_TIERS.map((s) => (
                <Check key={s} label={cap(s)} checked={prefs.dealbreakers.gun_law_tier.includes(s)}
                  onChange={() => setDeal('gun_law_tier', toggle(prefs.dealbreakers.gun_law_tier, s))} />
              ))}
            </Fieldset>
            <TriSelect label="Permitless (constitutional) carry" value={prefs.dealbreakers.permitless_carry}
              onChange={(v) => setDeal('permitless_carry', v)} />
            <TriSelect label="Adult-site age-verification law" value={prefs.dealbreakers.age_verification_law}
              onChange={(v) => setDeal('age_verification_law', v)} />
          </>
        ) : null}
        <button type="button" onClick={() => setMoreDeals(!moreDeals)} aria-expanded={moreDeals}
          className="self-start text-sm font-medium text-accent-fg hover:underline">
          {moreDeals ? 'Show fewer dealbreakers' : 'Show 3 more dealbreakers'}
        </button>
      </Step>}

      {allZero && <Notice>All priorities are 0, so every county that passes your dealbreakers scores 100%.</Notice>}
    </div>
  )
}

function Step({ n, title, subtitle, tour, boxed, children }: {
  n: number; title: string; subtitle: string; tour: string; boxed?: boolean; children: ReactNode
}) {
  return (
    <section data-tour={tour}
      className={`flex flex-col gap-4 ${boxed ? 'rounded-xl border border-line bg-surface-2 p-3.5' : ''}`}>
      <header className="flex gap-2.5">
        <span aria-hidden className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-fg">
          {n}
        </span>
        <div>
          <h2 className="text-sm font-semibold"><span className="sr-only">Step {n}: </span>{title}</h2>
          <p className="text-xs text-muted">{subtitle}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

function Slider({ id, label, value, disabled, onChange }: {
  id: string; label: string; value: number; disabled?: boolean; onChange: (v: number) => void
}) {
  return (
    <div className={disabled ? 'opacity-50' : ''}>
      <div className="flex items-baseline justify-between text-sm">
        <label htmlFor={id} className="font-medium">{label}</label>
        <span className="tabular-nums text-muted">{value}</span>
      </div>
      <input id={id} type="range" min={0} max={10} step={1} value={value} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))} className="w-full" />
    </div>
  )
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-warn-bg p-2.5 text-xs text-warn-fg">{children}</p>
}

function Fieldset({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-1">{children}</div>
    </fieldset>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center gap-1.5 text-sm">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4" />
      {label}
    </label>
  )
}

function TriSelect({ label, value, onChange }: { label: string; value: TriState; onChange: (v: TriState) => void }) {
  return (
    <Segmented<TriState> label={label} value={value}
      options={[['any', 'Either'], ['no', 'Exclude states with it'], ['yes', 'Only states with it']]}
      onChange={onChange} />
  )
}

function Segmented<T extends string>({ label, value, options, disabled, onChange }: {
  label: string; value: T; options: [T, string][]; disabled?: boolean; onChange: (v: T) => void
}) {
  return (
    <div className={disabled ? 'opacity-50' : ''}>
      <div className="mb-1 text-sm font-medium">{label}</div>
      <div role="group" aria-label={label} className="flex overflow-hidden rounded-lg border border-line text-xs">
        {options.map(([v, text], i) => (
          <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} disabled={disabled}
            className={`min-h-8 flex-1 px-2 py-1.5 ${i ? 'border-l border-line' : ''} ${value === v
              ? 'bg-accent font-medium text-white'
              : 'bg-surface text-ink hover:bg-surface-2'}`}>
            {text}
          </button>
        ))}
      </div>
    </div>
  )
}

function NumberField({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted">{label}</span>
      <input type="number" min={min} max={max} value={value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
        }}
        className="rounded-md border border-line bg-surface px-2 py-1 tabular-nums text-ink" />
    </label>
  )
}
