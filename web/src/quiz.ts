import { DEFAULT_PREFS, type Industry, type Lean, type Preferences } from './prefs'

export type Importance = 'top' | 'important' | 'some' | 'none'
export type WorkStyle = 'remote' | 'local' | 'none'
export type Community = 'young' | 'families' | 'established' | 'retirees' | 'any'
export type Politics = Lean | 'any'
export type AbortionPref = 'any' | 'legal' | 'restricted'
export type GunPref = 'any' | 'strict' | 'permitless'
export type AvPref = 'any' | 'no' | 'yes'

export interface QuizAnswers {
  housing: Importance
  costs: Importance
  work: WorkStyle
  industries: Industry[]
  community: Community
  politics: Politics
  abortion: AbortionPref
  guns: GunPref
  ageVerification: AvPref
}

export const EMPTY_ANSWERS: QuizAnswers = {
  housing: 'important', costs: 'important', work: 'remote', industries: [], community: 'any',
  politics: 'any', abortion: 'any', guns: 'any', ageVerification: 'any',
}

const WEIGHT: Record<Importance, number> = { top: 10, important: 7, some: 4, none: 0 }

const AGE: Record<Exclude<Community, 'any'>, { age: number; tol: number }> = {
  young: { age: 32, tol: 8 },
  families: { age: 38, tol: 8 },
  established: { age: 44, tol: 8 },
  retirees: { age: 52, tol: 10 },
}

/** Turn quiz answers into model inputs. Everything stays adjustable afterward. */
export function quizToPrefs(a: QuizAnswers): Preferences {
  const local = a.work === 'local' && a.industries.length > 0
  const age = a.community === 'any' ? null : AGE[a.community]
  return {
    weights: {
      affordability: WEIGHT[a.housing],
      cost_of_living: WEIGHT[a.costs],
      age: age ? 6 : 0,
      politics: a.politics === 'any' ? 0 : 6,
      jobs: local ? 8 : 0,
    },
    targets: {
      age: age?.age ?? DEFAULT_PREFS.targets.age,
      age_tolerance: age?.tol ?? DEFAULT_PREFS.targets.age_tolerance,
      lean: a.politics === 'any' ? 'purple' : a.politics,
    },
    jobs: { industries: local ? a.industries : [], measure: 'count', remote: a.work === 'remote' },
    dealbreakers: {
      abortion_status: a.abortion === 'legal' ? ['protected', 'legal']
        : a.abortion === 'restricted' ? ['restricted', 'banned']
        : [...DEFAULT_PREFS.dealbreakers.abortion_status],
      gun_law_tier: a.guns === 'strict' ? ['strict', 'moderate'] : [...DEFAULT_PREFS.dealbreakers.gun_law_tier],
      permitless_carry: a.guns === 'permitless' ? 'yes' : 'any',
      age_verification_law: a.ageVerification,
    },
  }
}
