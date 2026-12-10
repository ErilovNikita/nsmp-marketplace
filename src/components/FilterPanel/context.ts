import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import type { FilterCriterion, FilterValue } from './types'

export function useFilterPanelContext(
  props: Readonly<{ criteria: FilterCriterion[] }>,
  open: Ref<boolean>,
  model: Ref<FilterValue | undefined>,
) {
  const draft = ref<FilterValue>({ criterion: '', operator: '', value: '' })
  const criterion = computed(() => props.criteria.find(option => option.value === draft.value.criterion))
  const criterionOptions = computed(() => props.criteria.map(({ value, label }) => ({ value, label })))
  const canApply = computed(() => criterion.value?.operators.some(option => option.value === draft.value.operator)
    && criterion.value.options.some(option => option.value === draft.value.value))

  function initialize() {
    const first = props.criteria[0]
    draft.value = model.value ? { ...model.value } : {
      criterion: first?.value ?? '', operator: first?.operators[0]?.value ?? '', value: '',
    }
  }
  watch(open, value => { if (value) initialize() }, { immediate: true })
  function changeCriterion() {
    draft.value.operator = criterion.value?.operators[0]?.value ?? ''
    draft.value.value = ''
  }
  function apply() {
    if (!canApply.value) return
    model.value = { ...draft.value }
  }
  function reset() {
    model.value = undefined
    initialize()
    open.value = false
  }

  return { draft, criterion, criterionOptions, canApply, changeCriterion, apply, reset }
}
