import type { TourStep, WhenCondition } from '@cueline/schema';
import type { ContextValue, CuelineContext } from './types';

export const getViewport = (width: number): 'mobile' | 'tablet' | 'desktop' =>
  width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';

export function matchesWhen(
  when: WhenCondition | undefined,
  context: CuelineContext,
  viewport: 'mobile' | 'tablet' | 'desktop',
): boolean {
  if (!when) return true;
  return Object.entries(when).every(([key, expected]) => {
    const actual: ContextValue | undefined = key === 'viewport' ? viewport : context[key];
    return Array.isArray(expected) ? expected.includes(actual as string & boolean) : actual === expected;
  });
}

export const isStepEligible = (
  step: TourStep,
  context: CuelineContext,
  viewport: 'mobile' | 'tablet' | 'desktop',
  onlyNewSince = 0,
) =>
  (!onlyNewSince || (step.since ?? 1) > onlyNewSince) &&
  step.responsive?.[viewport]?.enabled !== false &&
  matchesWhen(step.when, context, viewport);

export const matchesRoute = (pattern: string | undefined, path: string): boolean => {
  if (!pattern) return true;
  const expression = pattern.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${expression}$`).test(path);
};
