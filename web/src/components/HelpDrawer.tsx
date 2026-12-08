import type { ReactNode } from 'react'
import Modal from './Modal'

interface Props {
  onClose: () => void
  onTour: () => void
  onQuiz: () => void
  onMethodology: () => void
  /** Theme switch, shown here on phones where the header has no room for it. */
  themeSwitch?: ReactNode
}

const STEPS = [
  ['Set what matters', 'Drag each slider. 0 ignores a factor, 10 makes it count most.'],
  ['Add where you can work', 'Pick your industries so counties with jobs in your field rise to the top. Working remotely? Tick the box to skip it.'],
  ['Pick your lifestyle', 'Weight walkability, transit, climate, sunshine and water. Set the summer and winter temperatures you like.'],
  ['Rule out dealbreakers', 'Uncheck state laws you won’t live with. Those states turn gray.'],
  ['Explore the results', 'Hover the map for a county’s score, or click a county or a top match for the full breakdown.'],
]

const TERMS = [
  ['Match score', 'A weighted average of your factors, from 0 to 100. Only factors you weight above 0 count.'],
  ['Price-to-income', 'Median home value divided by median household income. Lower is more affordable.'],
  ['Regional price parity (RPP)', 'Local prices compared with the U.S. average of 100. 90 means about 10% cheaper.'],
  ['Walkability index', 'EPA score from 1 to 20 based on intersection density, mixed land use and transit proximity, averaged over where people live.'],
  ['Transit access', 'Share of residents within a quarter mile of a transit stop, combined with the share who commute by transit.'],
  ['Climate', 'Average summer daily high (June–August) and winter daily low (December–February), 1991–2020.'],
  ['Job concentration', 'How much of a county’s work is in your industry compared with the nation. Above 1.0 means more than average.'],
  ['Political margin', 'The 2024 presidential vote gap. R+10 means the Republican won by 10 points.'],
]

export default function HelpDrawer({ onClose, onTour, onQuiz, onMethodology, themeSwitch }: Props) {
  return (
    <Modal variant="right" label="Help" onClose={onClose} title={<h2 className="text-xl font-bold">Help</h2>}>
      <div className="space-y-7 px-5 py-5 text-sm">
        {themeSwitch && (
          <section className="flex items-center justify-between gap-3 lg:hidden">
            <h3 className="font-semibold">Appearance</h3>
            {themeSwitch}
          </section>
        )}
        <section>
          <h3 className="mb-3 font-semibold">Get started in {STEPS.length} steps</h3>
          <ol className="space-y-3">
            {STEPS.map(([t, body], i) => (
              <li key={t} className="grid grid-cols-[1.75rem_1fr] gap-2.5">
                <span aria-hidden className="flex size-6 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-fg">
                  {i + 1}
                </span>
                <div>
                  <div className="font-semibold">{t}</div>
                  <div className="leading-relaxed text-muted">{body}</div>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onQuiz}
              className="min-h-11 rounded-lg bg-accent px-4 lg:min-h-10 font-semibold text-white hover:bg-accent-hover">
              Retake the 8-question quiz
            </button>
            <button type="button" onClick={onTour}
              className="hidden min-h-10 rounded-lg lg:block border border-line px-4 font-medium hover:bg-surface-2">
              Take the 60-second tour
            </button>
          </div>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Reading the map</h3>
          <p className="leading-relaxed text-muted">
            Each county is colored by its match score. Darker blue (brighter in dark mode) fits your settings better.
            Gray counties are in a state that fails one of your dealbreakers. Scroll or use + and − to zoom.
          </p>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Terms</h3>
          <dl className="space-y-2.5">
            {TERMS.map(([term, def]) => (
              <div key={term}>
                <dt className="font-semibold">{term}</dt>
                <dd className="mt-0.5 leading-relaxed text-muted">{def}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Tips</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-muted">
            <li>Share copies a link with all your settings, so a partner sees exactly what you see.</li>
            <li>The theme switch in the header follows your device when set to System.</li>
            <li>Press Esc to close any panel.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-surface-2 p-4">
          <div className="font-semibold">Where do the numbers come from?</div>
          <p className="mt-0.5 text-muted">Every source, its date, and how scores are calculated.</p>
          <button type="button" onClick={onMethodology} className="mt-2 font-medium text-accent-fg hover:underline">
            Open methodology &amp; sources
          </button>
        </section>
      </div>
    </Modal>
  )
}
