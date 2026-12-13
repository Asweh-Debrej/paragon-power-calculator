import type { Profile } from '../data/profile';
import { analyzeSetup, type SetupAnalysis } from '../domain/setup';
import type { SolveRequest } from '../solver/search';
import { familyState, type Workspace } from './schema';

export interface Derived {
  analysis: SetupAnalysis;
  /** Null when the setup has blocking issues; never send an invalid snapshot to the solver. */
  request: SolveRequest | null;
  /** Identity of the request, including the rule profile. Results are only shown for a matching key. */
  key: string | null;
}

export function derive(profile: Profile, w: Workspace): Derived {
  const fam = familyState(w);
  const analysis = analyzeSetup(profile, w.active, fam.setup, w.game);
  const blocked = analysis.issues.some((i) => i.severity === 'error');
  if (blocked) return { analysis, request: null, key: null };
  const request: SolveRequest = {
    familyId: w.active,
    // Planned slider is a check-only input; the solver chooses its own slider.
    setup: { ...fam.setup, slider: null },
    game: w.game,
    target: fam.plan.target,
    limits: {
      extraPops: fam.plan.extraPops,
      maxNewTowers: fam.plan.maxNewTowers,
      bans: [...fam.plan.bans].sort(),
    },
  };
  return { analysis, request, key: `${profile.id}|${JSON.stringify(request)}` };
}
