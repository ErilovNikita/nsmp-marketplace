<script setup lang="ts">
import { Button, Table } from '@minitwiks/nsmp-vue-components'
import { Select, Spin } from 'ant-design-vue'
import { ArchiveIcon, ChangeRespIcon, FilterIcon, UnmassIcon } from 'nsmp-icons/vue'
import FilterPanel from '@/components/FilterPanel/FilterPanel.vue'
import ItemDetails from '@/components/Item/ItemDetails.vue'
import UserRepositories from '@/components/UserRepositories/UserRepositories.vue'
import { ItemType, iconsByType } from '@/components/Item/types'
import { ItemComponent } from '@/components/Item'
import { useCatalogSectionContext } from './context'
import type { CatalogSectionProps, CatalogSectionEmits } from './types'
import { ref } from 'vue'
import { nsmp } from '@/utils/nsmp'

const filterOpen = ref(false)
const buildIn = ref<boolean>(nsmp.installation.isEmbedded())
const canDetectInstalled = !import.meta.env.DEV && buildIn.value

const props = withDefaults(defineProps<CatalogSectionProps>(), {
  filterTypes: () => Object.values(ItemType),
  showTypeFilter: true,
  showInstallationColumns: true,
  showUpdateStatus: false,
  showUserRepositories: false,
  githubToken: '',
  available: true,
  unavailableMessage: '',
})

const {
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
} = useCatalogSectionContext(props)

defineEmits<CatalogSectionEmits>()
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
      <Button
        size="small"
        :icon="FilterIcon"
        class="filter-toggle active" 
        :aria-expanded="filterOpen"
        :aria-pressed="filterOpen"
        @click="filterOpen = !filterOpen"
      >
        Фильтрация
      </Button>
      
      <UserRepositories v-if="canDetectInstalled && showUserRepositories" :github-token="githubToken"/>
    </div>

    <FilterPanel v-model="activeFilter" v-model:open="filterOpen" :criteria="filterCriteria" />
    
    <p v-if="!available">{{ unavailableMessage }}</p>
    
    <div v-else-if="loading" class="loading" role="status" aria-label="Загрузка">
      <Spin />
    </div>
    
    <div v-else-if="error" role="alert">
      <p>{{ error }}</p>
      <button type="button" @click="$emit('retry')">Повторить загрузку</button>
    </div>
    
    <p v-else-if="!items.length">{{ emptyMessage }}</p>
    <p v-else-if="!filteredItems.length">Нет пакетов, соответствующих выбранным фильтрам.</p>
    
    <Table
      v-else-if="tableView"
      :columns="columns"
      :data-source="rows"
      :custom-row="customRow"
      row-key="id"
      :pagination="{ defaultPageSize: 10, showSizeChanger: false, hideOnSinglePage: false }"
      selectable
      v-model:selected-objects="selectedRows"
      :show-title="false"
      :show-view-select="false"
      :scroll="{ x: 1000 }"
      size="small"
    >
      <template #selectedObjectsActions>
        <Button
          v-if="selectedRows.length === 1"
          type="text"
          :disabled="!selectedRepositoryUrl"
          @click="openRepository"
        >Открыть репозиторий</Button>
        <Button
          type="text"
          v-if="selectedRows.length === 1"
          @click="openRepository"
        >Обратная связь</Button>
        <Button
          type="text"
          v-if="selectedRows.length === 1"
          @click="clarifyCompatibility"
        >Уточнить совместимость</Button>
      </template>
      
      <template #bodyCell="{ column, record }">
        <span v-if="column.key === 'icon'" class="table-icon" aria-hidden="true">
          <img v-if="record.logo" :src="record.logo" alt="" />
          <component v-else :is="iconsByType[record.iconType as ItemType]" />
        </span>
        <span v-else-if="column.key === 'name'">
          {{ record.name }}
          <span v-if="!record.isStore" class="table-user-package" title="Пакет из пользовательского репозитория">
            <ArchiveIcon aria-hidden="true" />
            <span class="table-sr-only">Пакет из пользовательского репозитория</span>
          </span>
        </span>
        <span v-else-if="column.key === 'author'" class="table-author">
          <ChangeRespIcon v-if="record.author !== '—'" aria-hidden="true" />
          <span>{{ record.author }}</span>
        </span>
        <template v-else-if="column.key === 'compatibility' || column.key === 'status' || column.key === 'update'">
          <span
            v-if="record[column.key + 'Tone']"
            :title="column.key === 'update' ? record.updateError : undefined"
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

    <Teleport v-if="selectedItem" to=".library-theme">
      <ItemDetails v-model:open="detailsOpen" v-bind="selectedItem" />
    </Teleport>
  </div>
</template>

<style scoped src="./CatalogSection.css"></style>
