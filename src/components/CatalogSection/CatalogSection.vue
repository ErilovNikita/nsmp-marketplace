<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button, Table, type TableColumn, type TableRecord } from '@minitwiks/nsmp-vue-components'
import ItemDetails from '../Item/ItemDetails.vue'
import { ItemType, iconsByType } from '../Item/types'
import { Select, Spin } from 'ant-design-vue'
import { UnmassIcon } from 'nsmp-icons/vue'
import { ItemComponent, type ItemProps } from '../Item'

const props = withDefaults(defineProps<{
  items: ItemProps[]
  loading: boolean
  error: string
  emptyMessage: string
  filterTypes?: ItemType[]
  showTypeFilter?: boolean
  showInstallationColumns?: boolean
  available?: boolean
  unavailableMessage?: string
}>(), {
  filterTypes: () => Object.values(ItemType),
  showTypeFilter: true,
  showInstallationColumns: true,
  available: true,
  unavailableMessage: '',
})

const tableView = ref(false)
const selectedType = ref<ItemType | ''>('')
const typeOptions = computed(() => [
  { label: 'Все типы', value: '' },
  ...props.filterTypes.map(type => ({ label: type, value: type })),
])
const filteredItems = computed(() => props.showTypeFilter && selectedType.value && props.filterTypes.includes(selectedType.value)
  ? props.items.filter(entry => entry.item.type === selectedType.value)
  : props.items)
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

function feedback() {
  if (selectedRepositoryUrl.value) {
    window.open(selectedRepositoryUrl.value, '_blank', 'noopener,noreferrer')
  }
}

function clarifyCompatibility() {
  const url = new URL('https://github.com/ErilovNikita/nsmp-marketplace/issues/new')
  url.searchParams.set('template', 'compatibility.yml')
  if (selectedRows.value.length === 1) {
    const entry = props.items.find(entry => entry.item.id === selectedRows.value[0]?.id)
    if (entry) url.searchParams.set('package-name', entry.item.name)
  }
  window.open(url.href, '_blank', 'noopener,noreferrer')
}

const columns = computed<TableColumn[]>(() => [
  { title: '', key: 'icon', width: 56, resizable: false },
  { title: 'Название', dataIndex: 'name', key: 'name' },
  { title: 'Тип', dataIndex: 'type', key: 'type' },
  { title: 'Описание', dataIndex: 'summary', key: 'summary' },
  { title: 'Автор', dataIndex: 'author', key: 'author' },
  ...(props.showInstallationColumns ? [
    { title: 'Совместимость', dataIndex: 'compatibility', key: 'compatibility' },
    { title: 'Статус', dataIndex: 'status', key: 'status' },
  ] : []),
])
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
    ? '—' : entry.state.supported ? 'Совместимо' : 'Поддержка не подтверждена',
  compatibilityTone: entry.item.type === ItemType.Development
    ? undefined : entry.state.supported ? 'success' : 'neutral',
  statusTone: entry.state.updateAvailable ? 'warning' : entry.state.installed ? 'success' : 'neutral',
  status: entry.state.updateAvailable ? 'Доступно обновление' : entry.state.installed ? 'Установлено' : 'Не установлено',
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

defineEmits<{
  retry: []
}>()
</script>

<template>
  <div class="section">
    <div class="toolbar">
      <Select
        v-if="showTypeFilter"
        v-model:value="selectedType"
        class="type-filter"
        :options="typeOptions"
        size="small"
        aria-label="Тип элементов"
      />
      <Button
        size="small"
        :icon="UnmassIcon"
        :aria-pressed="tableView"
        @click="tableView = !tableView"
      >Вид отображения</Button>
    </div>
    <p v-if="!available">{{ unavailableMessage }}</p>
    <div v-else-if="loading" class="loading" role="status" aria-label="Загрузка">
      <Spin />
    </div>
    <div v-else-if="error" role="alert">
      <p>{{ error }}</p>
      <button type="button" @click="$emit('retry')">Повторить загрузку</button>
    </div>
    <p v-else-if="!items.length">{{ emptyMessage }}</p>
    <p v-else-if="!filteredItems.length">Нет элементов выбранного типа.</p>
    <Table
      v-else-if="tableView"
      :columns="columns"
      :data-source="rows"
      :custom-row="customRow"
      row-key="id"
      :pagination="false"
      selectable
      v-model:selected-objects="selectedRows"
      :show-title="false"
      :show-view-select="false"
      :scroll="{ x: 1000 }"
      size="small"
    >
      <template #selectedObjectsActions>
        <Button
          type="text"
          :disabled="!selectedRepositoryUrl"
          @click="feedback"
        >Обратная связь</Button>
        <Button
          type="text"
          @click="clarifyCompatibility"
        >Уточнить совместимость</Button>
      </template>
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'icon'" class="table-icon" aria-hidden="true">
          <img v-if="record.logo" :src="record.logo" alt="" />
          <component v-else :is="iconsByType[record.iconType as ItemType]" />
        </span>
        <template v-else-if="column.key === 'compatibility' || column.key === 'status'">
          <span
            v-if="record[column.key + 'Tone']"
            class="table-status"
            :class="`table-status--${record[column.key + 'Tone']}`"
          >
            <span class="table-status__dot" aria-hidden="true"></span>
            {{ record[column.key] }}
          </span>
          <span v-else>{{ record[column.key] }}</span>
        </template>
      </template>
    </Table>
    <a-row v-else class="item-list" :gutter="[16,16]">
      <a-col class="item-col" :xs="24" :sm="24" :md="12" :lg="8" :xl="6" v-for="item in filteredItems" :key="item.item.id">
        <ItemComponent v-bind="item" />
      </a-col>
    </a-row>
    <Teleport to=".library-theme">
      <ItemDetails v-if="selectedItem" v-model:open="detailsOpen" v-bind="selectedItem" />
    </Teleport>
  </div>
</template>

<style scoped>
:deep(.catalog-row) {
  cursor: pointer;
}

:deep(.catalog-row:focus-visible) {
  outline: 2px solid var(--library-code-color-link, #085896);
  outline-offset: -2px;
}

.table-status {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  color: var(--status-color);
}

.table-status__dot {
  flex: 0 0 6px;
  width: 6px;
  height: 6px;
  align-self: flex-start;
  margin-top: 0.5em;
  border-radius: 50%;
  background: currentColor;
}

.table-status--success { --status-color: #299568; }
.table-status--neutral { --status-color: #999; }
.table-status--warning { --status-color: #c28a28; }

.table-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  color: var(--library-code-color-link, #085896);
}

.table-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.table-icon :deep(svg) {
  width: 20px;
  height: 20px;
  fill: currentColor;
}

.toolbar {
  display: flex;
  justify-content: flex-start;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.type-filter {
  width: 240px;
  max-width: 100%;
}

.loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.item-col {
  display: flex;
}

.item-col > * {
  width: 100%;
}

div.section {
  padding: 15px;
}
</style>
