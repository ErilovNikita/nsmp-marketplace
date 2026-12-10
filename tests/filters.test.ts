import assert from 'node:assert/strict'
import test from 'node:test'
import { nextTick, ref } from 'vue'
import { matchesFilter } from '../src/components/FilterPanel/match.ts'
import { useFilterPanelContext } from '../src/components/FilterPanel/context.ts'
import type { FilterModel, FilterCondition } from '../src/components/FilterPanel/types.ts'

const expression = (groups: FilterCondition[][]): FilterModel => ({
  operator: 'and', groups: groups.map(conditions => ({ operator: 'or', conditions })),
})

const condition = (value: string): FilterCondition => ({ criterion: 'tags', operator: 'contains', value })

test('matches alternatives within each group and requires every group', () => {
  const model = expression([[condition('integration'), condition('automation')], [condition('author')]])
  for (const [values, expected] of [
    [['integration', 'author'], true],
    [['automation', 'author'], true],
    [['integration', 'automation'], false],
    [['author'], false],
    [[], false],
  ] as [string[], boolean][]) {
    assert.equal(matchesFilter(model, row => values.includes(row.value)), expected)
  }
  assert.equal(matchesFilter(undefined, () => false), true)
})

function setup() {
  const model = ref<FilterModel | undefined>(expression([[condition('integration')]]))
  const open = ref(true)
  const context = useFilterPanelContext({ criteria: [{ value: 'tags', label: 'Теги',
    operators: [{ value: 'contains', label: 'содержит' }],
    options: ['integration', 'automation'].map(value => ({ value, label: value })),
  }] }, open, model)
  return { model, open, ...context }
}

test('keeps edits separate until apply and leaves panel open after applying', () => {
  const state = setup()
  state.draft.value.groups[0].conditions[0].value = 'automation'
  assert.equal(state.model.value?.groups[0].conditions[0].value, 'integration')
  state.apply()
  assert.equal(state.model.value?.groups[0].conditions[0].value, 'automation')
  assert.equal(state.open.value, true)
  state.draft.value.groups[0].conditions[0].value = 'integration'
  assert.equal(state.model.value?.groups[0].conditions[0].value, 'automation')
})

test('rejects unfinished alternatives and groups and removes empty groups', () => {
  const state = setup()
  state.addOr(state.draft.value.groups[0])
  assert.equal(state.canApply.value, false)
  state.apply()
  assert.equal(state.model.value?.groups[0].conditions.length, 1)
  state.draft.value.groups[0].conditions[1].value = 'automation'
  assert.equal(state.canApply.value, true)
  state.addAnd()
  assert.equal(state.canApply.value, false)
  state.removeCondition(1, 0)
  assert.equal(state.canApply.value, true)
  state.removeCondition(0, 1)
  state.removeCondition(0, 0)
  assert.equal(state.draft.value.groups.length, 1)
  assert.equal(state.canApply.value, false)
})

test('cancel discards draft on reopening and reset clears applied expression', async () => {
  const state = setup()
  state.addAnd()
  state.open.value = false
  await nextTick()
  state.open.value = true
  await nextTick()
  assert.deepEqual(state.draft.value, expression([[condition('integration')]]))
  state.reset()
  assert.equal(state.model.value, undefined)
  assert.equal(state.open.value, false)
})


test('emits a serializable model with explicit AND/OR and independent nested conditions', () => {
  const state = setup()
  state.addOr(state.draft.value.groups[0])
  state.draft.value.groups[0].conditions[1].value = 'automation'
  state.addAnd()
  state.draft.value.groups[1].conditions[0].value = 'integration'
  state.apply()
  const expected = expression([[condition('integration'), condition('automation')], [condition('integration')]])
  assert.deepEqual(JSON.parse(JSON.stringify(state.model.value)), expected)
  state.removeGroup(0)
  assert.deepEqual(state.model.value, expected)
})
