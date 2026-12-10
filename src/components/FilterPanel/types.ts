export type FilterOperator = 'contains' | 'notContains'

export interface FilterCondition {
  criterion: string
  operator: FilterOperator
  value: string
}

/** Alternatives: at least one condition must match. */
export interface FilterGroup {
  operator: 'or'
  conditions: FilterCondition[]
}

/** All groups must match. This serializable model is emitted on Apply. */
export interface FilterModel {
  operator: 'and'
  groups: FilterGroup[]
}

export interface FilterOption {
  value: string
  label: string
}

export interface FilterCriterion {
  placeholder?: string
  value: string
  label: string
  operators: { value: FilterOperator; label: string }[]
  options: FilterOption[]
}

export interface FilterPanelProps {
  criteria: FilterCriterion[]
}
