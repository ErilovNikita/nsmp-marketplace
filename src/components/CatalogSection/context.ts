import { computed, ref, watch } from 'vue'
import type { TableRecord } from '@minitwiks/nsmp-vue-components'
import { ItemType } from '@/components/Item/types'
import type { FilterModel } from '@/components/FilterPanel/types'
import { getCatalogFilterCriteria, matchesCatalogCondition } from './filters'
import { matchesFilter } from '@/components/FilterPanel/match'
import type { ItemProps } from '@/components/Item'
import type { CatalogSectionProps } from './types'
import { createTableColumns, toTableRow } from './table'
import { nsmp } from '@/utils/nsmp'

export function useCatalogSectionContext(props: Readonly<Required<CatalogSectionProps>>) {
  // Режим отображения и фильтры.
  const tableView = ref(true)
  const selectedType = ref<ItemType | ''>('')
  const typeOptions = computed(() => [
    { label: 'Все типы', value: '' },
    ...props.filterTypes.map(type => ({ label: type, value: type })),
  ])
  const activeFilter = ref<FilterModel>()
  const canDetectInstallation = computed(() => (
    props.showInstallationColumns && !import.meta.env.DEV && nsmp.installation.isEmbedded()
  ))
  const filterCriteria = computed(() => getCatalogFilterCriteria(props.items, canDetectInstallation.value))
  const filteredItems = computed(() => props.items.filter(entry => {
    const hasTypeFilter = props.showTypeFilter
      && selectedType.value !== ''
      && props.filterTypes.includes(selectedType.value)
    if (hasTypeFilter && entry.item.type !== selectedType.value) return false
    return matchesFilter(activeFilter.value, condition => (
      matchesCatalogCondition(entry, condition, canDetectInstallation.value)
    ))
  }))
  // Колонки и строки таблицы.
  const columns = computed(() => createTableColumns({
    showInstallation: canDetectInstallation.value,
    showUpdates: props.showInstallationColumns && props.showUpdateStatus,
  }))
  const rows = computed(() => filteredItems.value.map(toTableRow))

  // Выбор строк и быстрые действия.
  const selectedRows = ref<TableRecord[]>([])
  const selectedEntry = computed(() => {
    if (selectedRows.value.length !== 1) return undefined
    const id = selectedRows.value[0]?.id
    return props.items.find(entry => entry.item.id === id)
  })
  const selectedRepositoryUrl = computed(() => {
    const repository = selectedEntry.value?.item.metadata.links?.repository
    if (!repository) return undefined

    try {
      const url = new URL(repository)
      return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
    } catch {
      return undefined
    }
  })

  watch(rows, visibleRows => {
    const visibleIds = new Set(visibleRows.map(row => row.id))
    selectedRows.value = selectedRows.value.filter(row => visibleIds.has(row.id as string))
  })

  function openRepository() {
    if (selectedRepositoryUrl.value) {
      window.open(selectedRepositoryUrl.value, '_blank', 'noopener,noreferrer')
    }
  }

  function clarifyCompatibility() {
    if (selectedRows.value.length !== 1) return
    const url = new URL('https://github.com/ErilovNikita/nsmp-marketplace/issues/new')
    url.searchParams.set('template', 'compatibility.yml')
    if (selectedEntry.value) url.searchParams.set('package-name', selectedEntry.value.item.name)
    window.open(url.href, '_blank', 'noopener,noreferrer')
  }

  // Открытие подробностей мышью и с клавиатуры.
  const selectedItem = ref<ItemProps>()
  const detailsOpen = ref(false)

  function customRow(record: TableRecord) {
    return {
      class: 'catalog-row',
      tabindex: 0,
      onClick: (event: MouseEvent) => {
        if (event.target instanceof Element && event.target.closest('.ant-table-selection-column')) return
        showDetails(record.id as string)
      },
      onKeydown: (event: KeyboardEvent) => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          showDetails(record.id as string)
        }
      },
    }
  }

  function showDetails(id: string) {
    selectedItem.value = props.items.find(entry => entry.item.id === id)
    detailsOpen.value = true
  }

  return {
    tableView,
    selectedType,
    activeFilter,
    filterCriteria,
    typeOptions,
    filteredItems,
    selectedItem,
    detailsOpen,
    selectedRows,
    selectedRepositoryUrl,
    openRepository,
    clarifyCompatibility,
    columns,
    rows,
    customRow,
  }
}
