import type { FilterCondition, FilterCriterion, FilterOption } from '@/components/FilterPanel/types'
import type { ItemProps } from '@/components/Item/types.ts'
import { ItemType } from '@/components/Item/enums.ts'
import { getItemCompatibility } from '@/components/Item/compatibility.ts'

interface CatalogCriterion extends Omit<FilterCriterion, 'operators' | 'options'> {
  getOptions: (entry: ItemProps, canDetectInstallation: boolean) => FilterOption[]
}

const option = (value: string): FilterOption => ({ value, label: value })
const criteria: CatalogCriterion[] = [
  {
    value: 'tags', 
    label: 'Теги', 
    placeholder: 'Выберите тег',
    getOptions: entry => (entry.item.metadata.tags ?? []).map(option)
  },
  {
    value: 'author', 
    label: 'Автор', 
    placeholder: 'Выберите автора',
    getOptions: entry => entry.item.metadata.author ? [option(entry.item.metadata.author)] : []
  },
  {
    value: 'type', 
    label: 'Тип', 
    placeholder: 'Выберите тип',
    getOptions: entry => entry.item.type ? [option(entry.item.type)] : []
  },
  {
    value: 'status', 
    label: 'Статус', 
    placeholder: 'Выберите статус',
    getOptions: (entry, canDetect) => [!canDetect || entry.item.type === ItemType.ScriptCustomization
      ? { value: 'unknown', label: 'Не определён' }
      : entry.state.installed
        ? { value: 'installed', label: 'Установлено' }
        : { value: 'notInstalled', label: 'Не установлено' }]
  },
  {
    value: 'compatibility', 
    label: 'Совместимость', 
    placeholder: 'Выберите совместимость',
    getOptions: (entry, canDetect) => {
      if (!canDetect || entry.item.type === ItemType.Development) return [{ value: 'unknown', label: 'Не определена' }]
      const { tone, label } = getItemCompatibility(entry)
      return [{ value: tone, label }]
    }
  },
]

export function getCatalogFilterCriteria(items: ItemProps[], canDetectInstallation: boolean): FilterCriterion[] {
  return criteria.map(({ getOptions, ...definition }) => ({
    ...definition,
    operators: [
      { value: 'contains', label: 'содержит' },
      { value: 'notContains', label: 'не содержит' },
    ],
    options: [...new Map(items.flatMap(entry => getOptions(entry, canDetectInstallation))
      .map(option => [option.value, option])).values()]
      .sort((left, right) => left.label.localeCompare(right.label, 'ru')),
  }))
}

export function matchesCatalogCondition(entry: ItemProps, condition: FilterCondition, canDetectInstallation: boolean): boolean {
  const definition = criteria.find(criterion => criterion.value === condition.criterion)
  if (!definition) return false
  const contains = definition.getOptions(entry, canDetectInstallation).some(option => option.value === condition.value)
  return condition.operator === 'notContains' ? !contains : contains
}
