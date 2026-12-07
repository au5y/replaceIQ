import type { ReactNode } from 'react'
import { cap } from '../format'
import {
  ABORTION, GUN_TIERS, METRIC_LABEL, METRICS,
  type Lean, type Metric, type Preferences, type TriState,
} from '../prefs'

interface Props {
  prefs: Preferences
  onChange: (p: Preferences) => void
}

const METRIC_HINT: Record<Metric, string> = {
  affordability: 'Home value ÷ household income',
  cost_of_living: 'BEA regional price parity',
  age: 'Closeness to a target median age',
  politics: '2024 presidential margin',
}

export default function Controls({ prefs, onChange }: Props) {
  const setWeight = (m: Metric, v: number) => onChange({ ...prefs, weights: { ...prefs.weights, [m]: v } })
  const setTarget = <K extends keyof Preferences['targets']>(k: K, v: Preferences['targets'][K]) =>
    onChange({ ...prefs, targets: { ...prefs.targets, [k]: v } })
  const setDeal = <K extends keyof Preferences['dealbreakers']>(k: K, v: Preferences['dealbreakers'][K]) =>
    onChange({ ...prefs, dealbreakers: { ...prefs.dealbreakers, [k]: v } })
  const toggle = <T extends string>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v])

  const noWeights = METRICS.every((m) => prefs.weights[m] === 0)

  return (
    <div className="space-y-6">
      <Section title="Priorities" subtitle="0 = ignore, 10 = most important">
        {METRICS.map((m) => (
          <div key={m}>
            <div className="flex items-baseline justify-between text-sm">
              <label htmlFor={`w-${m}`} className="font-medium">
                {METRIC_LABEL[m]}
              </label>
              <span className="tabular-nums text-neutral-600">{prefs.weights[m]}</span>
            </div>
            <input
              id={`w-${m}`}
              type="range"
              min={0}
              max={10}
              step={1}
              value={prefs.weights[m]}
              onChange={(e) => setWeight(m, Number(e.target.value))}
              className="w-full"
            />
            <div className="text-xs text-neutral-500">{METRIC_HINT[m]}</div>

            {m === 'age' && prefs.weights.age > 0 && (
              <div className="mt-2 grid grid-cols-2 gap-3 rounded-md bg-neutral-100 p-2 text-xs">
                <NumberField label="Target age" value={prefs.targets.age} min={18} max={80}
                  onChange={(v) => setTarget('age', v)} />
                <NumberField label="± tolerance (yrs)" value={prefs.targets.age_tolerance} min={2} max={40}
                  onChange={(v) => setTarget('age_tolerance', v)} />
              </div>
            )}
            {m === 'politics' && prefs.weights.politics > 0 && (
              <div className="mt-2">
                <Segmented<Lean>
                  value={prefs.targets.lean}
                  options={[['red', 'Prefer red'], ['purple', 'Prefer swing'], ['blue', 'Prefer blue']]}
                  onChange={(v) => setTarget('lean', v)}
                />
              </div>
            )}
          </div>
        ))}
        {noWeights && (
          <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
            All priorities are 0, so every county that passes your dealbreakers scores 100%.
          </p>
        )}
      </Section>

      <Section title="Dealbreakers" subtitle="State-level laws. Unchecked states are excluded.">
        <Fieldset legend="Abortion access allowed">
          {ABORTION.map((s) => (
            <Check key={s} label={cap(s)} checked={prefs.dealbreakers.abortion_status.includes(s)}
              onChange={() => setDeal('abortion_status', toggle(prefs.dealbreakers.abortion_status, s))} />
          ))}
        </Fieldset>
        <Fieldset legend="Gun law tier allowed">
          {GUN_TIERS.map((s) => (
            <Check key={s} label={cap(s)} checked={prefs.dealbreakers.gun_law_tier.includes(s)}
              onChange={() => setDeal('gun_law_tier', toggle(prefs.dealbreakers.gun_law_tier, s))} />
          ))}
        </Fieldset>
        <TriSelect label="Permitless (constitutional) carry" value={prefs.dealbreakers.permitless_carry}
          onChange={(v) => setDeal('permitless_carry', v)} />
        <TriSelect label="Adult-site age-verification law" value={prefs.dealbreakers.age_verification_law}
          onChange={(v) => setDeal('age_verification_law', v)} />
      </Section>
    </div>
  )
}

function Section({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <header>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-800">{title}</h2>
        <p className="text-xs text-neutral-500">{subtitle}</p>
      </header>
      {children}
    </section>
  )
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
      <input type="checkbox" checked={checked} onChange={onChange} className="accent-[#1b64be]" />
      {label}
    </label>
  )
}

function TriSelect({ label, value, onChange }: { label: string; value: TriState; onChange: (v: TriState) => void }) {
  return (
    <div>
      <div className="mb-1 text-sm font-medium">{label}</div>
      <Segmented<TriState>
        value={value}
        options={[['any', 'Either'], ['no', 'Exclude states with it'], ['yes', 'Only states with it']]}
        onChange={onChange}
      />
    </div>
  )
}

function Segmented<T extends string>({ value, options, onChange }: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex overflow-hidden rounded-md border border-neutral-300 text-xs">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          aria-pressed={value === v}
          className={`flex-1 px-2 py-1.5 ${value === v ? 'bg-[#1b64be] text-white' : 'bg-white hover:bg-neutral-100'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function NumberField({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-neutral-600">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value)
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
        }}
        className="rounded border border-neutral-300 bg-white px-2 py-1 tabular-nums"
      />
    </label>
  )
}
