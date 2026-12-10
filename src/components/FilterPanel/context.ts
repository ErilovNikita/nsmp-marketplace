import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { FilterCondition, FilterGroup, FilterModel, FilterPanelProps } from './types'

export function useFilterPanelContext(
  props: Readonly<FilterPanelProps>,
  open: Ref<boolean>,
  model: Ref<FilterModel | undefined>,
) {
  const draft = ref<FilterModel>({ operator: 'and', groups: [] })
  const criterion = (condition: FilterCondition) => props.criteria.find(option => option.value === condition.criterion)
  const criterionOptions = computed(() => props.criteria.map(({ value, label }) => ({ value, label })))
  const canApply = computed(() => draft.value.groups.length > 0 && draft.value.groups.every(group => group.conditions.length > 0
    && group.conditions.every(condition => {
      const definition = criterion(condition)
      return definition?.operators.some(option => option.value === condition.operator)
        && definition.options.some(option => option.value === condition.value)
    })))

  function newCondition(): FilterCondition {
    const first = props.criteria[0]
    return { criterion: first?.value ?? '', operator: first?.operators[0]?.value ?? 'contains', value: '' }
  }
  function newGroup(): FilterGroup {
    return { operator: 'or', conditions: [newCondition()] }
  }
  function copy(filter: FilterModel): FilterModel {
    return {
      operator: filter.operator,
      groups: filter.groups.map(group => ({
        operator: group.operator,
        conditions: group.conditions.map(condition => ({ ...condition })),
      })),
    }
  }
  function initialize() {
    draft.value = model.value?.groups.length ? copy(model.value) : { operator: 'and', groups: [newGroup()] }
  }
  watch(open, value => { if (value) initialize() }, { immediate: true })
  function changeCriterion(condition: FilterCondition) {
    condition.operator = criterion(condition)?.operators[0]?.value ?? 'contains'
    condition.value = ''
  }
  function addOr(group: FilterGroup) {
    group.conditions.push(newCondition())
  }
  function addAnd() {
    draft.value.groups.push(newGroup())
  }
  function removeCondition(groupIndex: number, conditionIndex: number) {
    const group = draft.value.groups[groupIndex]
    group.conditions.splice(conditionIndex, 1)
    if (!group.conditions.length) removeGroup(groupIndex)
  }
  function removeGroup(groupIndex: number) {
    draft.value.groups.splice(groupIndex, 1)
    if (!draft.value.groups.length) draft.value.groups = [newGroup()]
  }
  function apply() {
    if (!canApply.value) return
    model.value = copy(draft.value)
  }
  function reset() {
    model.value = undefined
    initialize()
    open.value = false
  }

  return { draft, criterion, criterionOptions, canApply, changeCriterion, addOr, addAnd, removeCondition, removeGroup, apply, reset }
}
