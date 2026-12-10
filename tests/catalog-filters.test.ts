import assert from 'node:assert/strict'
import test from 'node:test'
import { getCatalogFilterCriteria, matchesCatalogCondition } from '../src/components/CatalogSection/filters.ts'
import { matchesFilter } from '../src/components/FilterPanel/match.ts'
import { ItemType } from '../src/components/Item/enums.ts'
import type { ItemProps } from '../src/components/Item/types.ts'
import type { FilterCondition } from '../src/components/FilterPanel/types.ts'

function entry(type = ItemType.Application, installed = true, supportedVersions: string[] = ['4.21'], supported = true): ItemProps {
  return { item: { id: 'test', name: 'Test', type, metadata: { author: 'Alice' }, installation: {}, compatibility: { supportedVersions } },
    state: { installed, supported, updateAvailable: false } }
}
const condition = (criterion: string, value: string): FilterCondition => ({ criterion, value, operator: 'contains' })

test('matches types and installation statuses including unknown scripts', () => {
  assert.ok(matchesCatalogCondition(entry(), condition('type', ItemType.Application), true))
  assert.ok(matchesCatalogCondition(entry(), condition('status', 'installed'), true))
  assert.ok(matchesCatalogCondition(entry(ItemType.Module, false), condition('status', 'notInstalled'), true))
  for (const installed of [true, false]) {
    const script = entry(ItemType.ScriptCustomization, installed)
    assert.ok(matchesCatalogCondition(script, condition('status', 'unknown'), true))
    assert.equal(matchesCatalogCondition(script, condition('status', 'notInstalled'), true), false)
    assert.equal(matchesCatalogCondition(script, condition('status', 'installed'), true), false)
  }
})

test('matches all three compatibility states without treating unavailable data as incompatible', () => {
  assert.ok(matchesCatalogCondition(entry(), condition('compatibility', 'success'), true))
  assert.ok(matchesCatalogCondition(entry(ItemType.Application, true, ['4.20'], false), condition('compatibility', 'error'), true))
  assert.ok(matchesCatalogCondition(entry(ItemType.Application, true, [], false), condition('compatibility', 'neutral'), true))
  assert.ok(matchesCatalogCondition(entry(ItemType.Development), condition('compatibility', 'unknown'), true))
  for (const criterion of ['status', 'compatibility']) {
    assert.ok(matchesCatalogCondition(entry(), condition(criterion, 'unknown'), false))
  }
  assert.equal(matchesCatalogCondition(entry(), condition('compatibility', 'error'), false), false)
})

test('combines type, status, compatibility and authors with AND/OR and negation', () => {
  const model = { operator: 'and' as const, groups: [
    { operator: 'or' as const, conditions: [condition('type', ItemType.Application), condition('type', ItemType.Module)] },
    { operator: 'or' as const, conditions: [condition('status', 'installed')] },
    { operator: 'or' as const, conditions: [condition('compatibility', 'success')] },
    { operator: 'or' as const, conditions: [{ ...condition('author', 'Bob'), operator: 'notContains' as const }] },
  ] }
  const matches = (item: ItemProps) => matchesFilter(model, value => matchesCatalogCondition(item, value, true))
  assert.ok(matches(entry()))
  assert.equal(matches(entry(ItemType.Application, false)), false)
  assert.equal(matches(entry(ItemType.Application, true, ['4.20'], false)), false)
  assert.equal(matches(entry(ItemType.Theme)), false)
  assert.equal(matchesCatalogCondition(entry(), condition('invalid', 'value'), true), false)
})


test('derives unique filter options from all catalog items and uses the same values for matching', () => {
  const items = [entry(), entry(), entry(ItemType.Module, false, ['4.20'], false),
    entry(ItemType.ScriptCustomization, false, [], false)]
  const criteria = getCatalogFilterCriteria(items, true)
  assert.deepEqual(criteria.find(value => value.value === 'status')?.options.map(value => value.value).sort(),
    ['installed', 'notInstalled', 'unknown'])
  assert.deepEqual(criteria.find(value => value.value === 'compatibility')?.options.map(value => value.value).sort(),
    ['error', 'neutral', 'success'])
  for (const criterion of criteria) {
    for (const option of criterion.options) {
      assert.ok(items.some(item => matchesCatalogCondition(item, condition(criterion.value, option.value), true)))
    }
  }
  const single = getCatalogFilterCriteria([entry()], true)
  assert.deepEqual(single.find(value => value.value === 'status')?.options, [{ value: 'installed', label: 'Установлено' }])
  assert.deepEqual(getCatalogFilterCriteria(items, false).find(value => value.value === 'compatibility')?.options,
    [{ value: 'unknown', label: 'Не определена' }])
  assert.ok(getCatalogFilterCriteria([], true).every(criterion => !criterion.options.length))
})
