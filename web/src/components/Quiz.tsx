import { useState, type ReactNode } from 'react'
import { INDUSTRIES, type Industry, type Preferences } from '../prefs'
import {
  EMPTY_ANSWERS, quizToPrefs,
  type AbortionPref, type AvPref, type ClimatePref, type Community, type Getaround, type YesAny, type GunPref, type Importance, type Politics,
  type QuizAnswers, type WorkStyle,
} from '../quiz'
import Modal from './Modal'

interface Props {
  onFinish: (p: Preferences) => void
  onSkip: () => void
}

const IMPORTANCE: [Importance, string, string][] = [
  ['top', 'Top priority', 'I want the most for my money'],
  ['important', 'Important', 'It matters a lot, but not above everything'],
  ['some', 'Somewhat', 'Nice to have'],
  ['none', 'Not a factor', 'Leave it out'],
]

const TOTAL = 8

export default function Quiz({ onFinish, onSkip }: Props) {
  const [step, setStep] = useState(0)
  const [a, setA] = useState<QuizAnswers>(EMPTY_ANSWERS)
  const set = <K extends keyof QuizAnswers>(k: K, v: QuizAnswers[K]) => setA((x) => ({ ...x, [k]: v }))
  const last = step === TOTAL - 1
  const needsIndustry = step === 2 && a.work === 'local' && a.industries.length === 0

  const questions: ReactNode[] = [
    <Question key="housing" title="How much does an affordable home matter?"
      hint="Compares local home prices with local incomes.">
      <Choices name="housing" value={a.housing} onChange={(v) => set('housing', v)} options={IMPORTANCE} />
    </Question>,
    <Question key="costs" title="And everyday costs like groceries, rent and services?"
      hint="Compares local prices with the U.S. average.">
      <Choices name="costs" value={a.costs} onChange={(v) => set('costs', v)} options={IMPORTANCE} />
    </Question>,
    <Question key="work" title="How do you work?" hint="This decides whether local jobs count toward a county’s score.">
      <Choices<WorkStyle> name="work" value={a.work} onChange={(v) => set('work', v)} options={[
        ['remote', 'Remotely', 'I can live anywhere with internet'],
        ['local', 'I need local jobs', 'I’ll pick my industries next'],
        ['none', 'Not working / retired', 'Jobs don’t matter to me'],
      ]} />
      {a.work === 'local' && (
        <fieldset className="mt-4">
          <legend className="mb-2 text-sm font-medium">Which industries? Pick one or more.</legend>
          <div className="flex flex-wrap gap-1.5">
            {INDUSTRIES.map(([id, label]) => {
              const on = a.industries.includes(id)
              return (
                <button key={id} type="button" aria-pressed={on}
                  onClick={() => set('industries', on ? a.industries.filter((x) => x !== id) : [...a.industries, id as Industry])}
                  className={`min-h-9 rounded-full border px-3 text-sm ${on
                    ? 'border-accent-fg bg-accent-soft font-medium text-accent-fg' : 'border-line bg-surface hover:bg-surface-2'}`}>
                  {label}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}
    </Question>,
    <Question key="community" title="What kind of community fits you?" hint="Matched on each county’s median age.">
      <Choices<Community> name="community" value={a.community} onChange={(v) => set('community', v)} options={[
        ['young', 'Young adults', 'Median age around 32'],
        ['families', 'Families', 'Median age around 38'],
        ['established', 'Established', 'Median age around 44'],
        ['retirees', 'Retirees', 'Median age around 52'],
        ['any', 'Doesn’t matter', 'Leave it out'],
      ]} />
    </Question>,
    <Question key="politics" title="Do you have a political preference for your community?"
      hint="Based on the 2024 presidential vote in each county.">
      <Choices<Politics> name="politics" value={a.politics} onChange={(v) => set('politics', v)} options={[
        ['blue', 'Lean blue', 'Democratic-leaning counties'],
        ['purple', 'Swing / mixed', 'Close to evenly split'],
        ['red', 'Lean red', 'Republican-leaning counties'],
        ['any', 'Doesn’t matter', 'Leave it out'],
      ]} />
    </Question>,
    <Question key="climate" title="What climate do you want?"
      hint="Matched on average summer highs and winter lows, 1991–2020.">
      <Choices<ClimatePref> name="climate" value={a.climate} onChange={(v) => set('climate', v)} options={[
        ['hot', 'Hot', 'Summers in the 90s, mild winters'],
        ['warm', 'Warm', 'Hot summers, rare freezes'],
        ['seasons', 'Four seasons', 'Warm summers, snowy winters'],
        ['cool', 'Cool', 'Mild summers'],
        ['any', 'Doesn’t matter', 'Leave it out'],
      ]} />
      <div className="mt-4">
        <Choices<YesAny> name="sunshine" label="Lots of sunshine?" compact value={a.sunshine}
          onChange={(v) => set('sunshine', v)} options={[['any', 'No preference', ''], ['yes', 'Yes, sunny skies', '']]} />
      </div>
    </Question>,
    <Question key="getaround" title="How do you want to get around?"
      hint="Uses EPA walkability scores, transit stop access and how people commute.">
      <Choices<Getaround> name="getaround" value={a.getaround} onChange={(v) => set('getaround', v)} options={[
        ['car', 'Driving is fine', 'Leave it out'],
        ['walk', 'Walkable', 'Shops and errands on foot'],
        ['transit', 'Reliable public transit', 'Live without a car'],
      ]} />
      <div className="mt-4">
        <Choices<YesAny> name="water" label="Near lakes, rivers or the coast?" compact value={a.water}
          onChange={(v) => set('water', v)} options={[['any', 'No preference', ''], ['yes', 'Yes, near water', '']]} />
      </div>
    </Question>,
    <Question key="deals" title="Any state laws that are dealbreakers?"
      hint="States that don’t match are removed entirely. “No preference” keeps every state.">
      <div className="space-y-4">
        <Choices<AbortionPref> name="abortion" label="Abortion" compact value={a.abortion}
          onChange={(v) => set('abortion', v)} options={[
            ['any', 'No preference', ''], ['legal', 'Must be legal', ''], ['restricted', 'Restricted or banned', ''],
          ]} />
        <Choices<GunPref> name="guns" label="Guns" compact value={a.guns} onChange={(v) => set('guns', v)} options={[
          ['any', 'No preference', ''], ['strict', 'Stricter gun laws', ''], ['permitless', 'Permitless carry', ''],
        ]} />
        <Choices<AvPref> name="av" label="Adult-site age verification" compact value={a.ageVerification}
          onChange={(v) => set('ageVerification', v)} options={[
            ['any', 'No preference', ''], ['no', 'Avoid states with it', ''], ['yes', 'Only states with it', ''],
          ]} />
      </div>
    </Question>,
  ]

  const footer = (
    <div className="flex items-center gap-2 px-5 py-3 sm:py-4">
      <button type="button" onClick={onSkip} className="mr-auto min-h-11 text-sm text-muted hover:text-ink">Skip quiz</button>
      {step > 0 && (
        <button type="button" onClick={() => setStep(step - 1)}
          className="min-h-12 sm:min-h-10 rounded-lg border border-line px-4 text-sm hover:bg-surface-2">Back</button>
      )}
      <button type="button" disabled={needsIndustry}
        onClick={() => (last ? onFinish(quizToPrefs(a)) : setStep(step + 1))}
        className="min-h-12 flex-1 rounded-lg bg-accent px-5 sm:min-h-10 sm:flex-none text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-50">
        {last ? 'See my matches' : 'Next'}
      </button>
    </div>
  )

  return (
    <Modal label="Quick start quiz" onClose={onSkip} footer={footer} title={
      <div>
        <h2 className="text-lg font-semibold">Find your fit in 8 questions</h2>
        <p className="text-sm text-muted">Your answers set the sliders. You can change anything afterward.</p>
      </div>
    }>
      <div className="px-5 pt-4">
        <div className="flex items-center justify-between text-xs text-muted">
          <span>Question {step + 1} of {TOTAL}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar"
          aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={step + 1} aria-label="Quiz progress">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((step + 1) / TOTAL) * 100}%` }} />
        </div>
      </div>
      <div className="px-5 py-5">{questions[step]}</div>
    </Modal>
  )
}

function Question({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mb-4 mt-0.5 text-sm text-muted">{hint}</p>
      {children}
    </section>
  )
}

function Choices<T extends string>({ name, label, value, options, compact, onChange }: {
  name: string; label?: string; value: T; options: [T, string, string][]; compact?: boolean; onChange: (v: T) => void
}) {
  return (
    <fieldset>
      {label && <legend className="mb-1.5 text-sm font-medium">{label}</legend>}
      <div className={compact ? 'flex flex-wrap gap-2' : 'grid gap-2 sm:grid-cols-2'}>
        {options.map(([v, title, sub]) => (
          <label key={v}
            className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-fg ${value === v
              ? 'border-accent-fg bg-accent-soft' : 'border-line hover:bg-surface-2'} ${compact ? 'py-2' : ''}`}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)}
              className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              <span className="block font-medium">{title}</span>
              {sub && <span className="block text-xs text-muted">{sub}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
