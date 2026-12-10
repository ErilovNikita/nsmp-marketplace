export interface FilterValue {
  criterion: string
  operator: string
  value: string
}

export interface FilterCriterion {
  value: string
  label: string
  operators: { value: string; label: string }[]
  options: { value: string; label: string }[]
}
