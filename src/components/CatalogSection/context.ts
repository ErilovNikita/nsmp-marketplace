import { computed, ref, watch } from 'vue'
import type { TableColumn, TableRecord } from '@minitwiks/nsmp-vue-components'
import { ItemType } from '../Item/types'
import type { FilterCriterion, FilterModel } from '../FilterPanel/types'
import { matchesFilter } from '../FilterPanel/match'
import { getItemCompatibility } from '../Item/compatibility'
import { getItemStatus } from '../Item/status'
import type { ItemProps } from '../Item'
import type { CatalogSectionProps } from './types'
import { nsmp } from '../../services/nsmp'

export function useCatalogSectionContext(props: Readonly<Required<CatalogSectionProps>>) {
  const tableView = ref(true)
  const selectedType = ref<ItemType | ''>('')
  const typeOptions = computed(() => [
    { label: 'Все типы', value: '' },
    ...props.filterTypes.map(type => ({ label: type, value: type })),
  ])
  const activeFilter = ref<FilterModel>()
  const filterCriteria = computed<FilterCriterion[]>(() => [{
    value: 'tags',
    label: 'Теги',
    placeholder: 'Выберите тег',
    operators: [
      { value: 'contains', label: 'содержит' },
      { value: 'notContains', label: 'не содержит' },
    ],
    options: [...new Set(props.items.flatMap(entry => entry.item.metadata.tags ?? []))]
      .sort((left, right) => left.localeCompare(right, 'ru'))
      .map(tag => ({ label: tag, value: tag })),
  }, {
    value: 'author',
    label: 'Автор',
    placeholder: 'Выберите автора',
    operators: [
      { value: 'contains', label: 'содержит' },
      { value: 'notContains', label: 'не содержит' },
    ],
    options: [...new Set(props.items.flatMap(entry => entry.item.metadata.author ? [entry.item.metadata.author] : []))]
      .sort((left, right) => left.localeCompare(right, 'ru'))
      .map(author => ({ label: author, value: author })),
  }])
  const filteredItems = computed(() => props.items.filter(entry => {
    const matchesType = !props.showTypeFilter || !selectedType.value || !props.filterTypes.includes(selectedType.value)
      || entry.item.type === selectedType.value
    const matchesExpression = matchesFilter(activeFilter.value, condition => {
      if (!['tags', 'author'].includes(condition.criterion)) return false
      const containsValue = condition.criterion === 'author'
        ? entry.item.metadata.author === condition.value
        : entry.item.metadata.tags?.some(tag => tag === condition.value) ?? false
      return condition.operator === 'notContains' ? !containsValue : containsValue
    })
    return matchesType && matchesExpression
  }))
  const selectedItem = ref<ItemProps>()
  const detailsOpen = ref(false)
  const selectedRows = ref<TableRecord[]>([])
  const selectedRepositoryUrl = computed(() => {
    if (selectedRows.value.length !== 1) return undefined
    const entry = props.items.find(entry => entry.item.id === selectedRows.value[0]?.id)
    const repository = entry?.item.metadata.links?.repository
    if (!repository) return undefined
    try {
      const url = new URL(repository)
      return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
    } catch {
      return undefined
    }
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
    if (selectedRows.value.length === 1) {
      const entry = props.items.find(entry => entry.item.id === selectedRows.value[0]?.id)
      if (entry) url.searchParams.set('package-name', entry.item.name)
    }
    window.open(url.href, '_blank', 'noopener,noreferrer')
  }

  const textCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })
  const columns = computed<TableColumn[]>(() => [
    { title: '', key: 'icon', width: 56, resizable: false },
    { title: 'Название', dataIndex: 'name', key: 'name' },
    { title: 'Тип', dataIndex: 'type', key: 'type' },
    { title: 'Описание', dataIndex: 'summary', key: 'summary' },
    { title: 'Автор', dataIndex: 'author', key: 'author' },
    ...(props.showInstallationColumns && !import.meta.env.DEV && nsmp.installation.isEmbedded() ? [
      { title: 'Совместимость', dataIndex: 'compatibility', key: 'compatibility' },
      { title: 'Статус', dataIndex: 'status', key: 'status' },
    ] : []),
    ...(props.showInstallationColumns && props.showUpdateStatus ? [
      { title: 'Обновление', dataIndex: 'update', key: 'update' },
    ] : []),
  ].map(column => {
    const key = column.dataIndex
    if (!key) return column
    return {
      ...column,
      showSorterTooltip: false,
      sorter: (left: TableRecord, right: TableRecord) => textCollator.compare(
        String(left[key] ?? ''),
        String(right[key] ?? ''),
      ),
    }
  }))
  const rows = computed(() => filteredItems.value.map(entry => ({
    id: entry.item.id,
    name: entry.item.name,
    logo: entry.item.metadata.logo,
    iconType: entry.item.type ?? ItemType.Development,
    type: entry.item.type ?? '—',
    summary: entry.item.metadata.summary ?? '—',
    author: entry.item.metadata.author ?? '—',
    version: entry.item.metadata.version ?? '—',
    compatibility: entry.item.type === ItemType.Development
      ? '—' : getItemCompatibility(entry).label,
    compatibilityTone: entry.item.type === ItemType.Development
      ? undefined : getItemCompatibility(entry).tone,
    statusTone: entry.item.type === ItemType.ScriptCustomization
      ? undefined : entry.state.installed ? 'success' : 'neutral',
    status: entry.item.type === ItemType.ScriptCustomization
      ? '—' : entry.state.installed ? 'Установлено' : 'Не установлено',
    update: entry.item.type !== ItemType.Application || !entry.state.installed ? '—'
      : entry.state.updateChecked || entry.state.updateAvailable ? getItemStatus(entry.state) : 'Не удалось проверить',
    updateError: entry.item.type === ItemType.Application ? entry.state.updateError : undefined,
    updateTone: entry.item.type !== ItemType.Application || !entry.state.installed ? undefined
      : entry.state.updateAvailable ? 'warning' : entry.state.updateChecked ? 'success' : 'neutral',
  })))

  watch(rows, visibleRows => {
    const visibleIds = new Set(visibleRows.map(row => row.id))
    selectedRows.value = selectedRows.value.filter(row => visibleIds.has(row.id as string))
  })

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
