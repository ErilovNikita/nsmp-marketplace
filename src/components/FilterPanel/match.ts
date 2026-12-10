import type { FilterCondition, FilterModel } from './types'

/** The parent supplies criterion matching; the panel only builds the model. */
export function matchesFilter(
  model: FilterModel | undefined,
  matchesCondition: (condition: FilterCondition) => boolean,
): boolean {
  return !model || model.groups.every(group => group.conditions.some(matchesCondition))
}
