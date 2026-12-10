<script setup lang="ts">
import { Button } from '@minitwiks/nsmp-vue-components'
import { Select } from 'ant-design-vue'
import { useFilterPanelContext } from './context'
import type { FilterCriterion, FilterValue } from './types'

const props = defineProps<{ criteria: FilterCriterion[] }>()
const open = defineModel<boolean>('open', { required: true })
const model = defineModel<FilterValue | undefined>()
const { draft, criterion, criterionOptions, canApply, changeCriterion, apply, reset } = useFilterPanelContext(props, open, model)
</script>

<template>
  <form v-if="open" class="filter-panel" aria-label="Фильтрация пакетов" @submit.prevent="apply" @keydown.esc="open = false">
    <div class="filter-panel__fields">
      <Select v-model:value="draft.criterion" :options="criterionOptions" size="small" aria-label="Критерий поиска" @change="changeCriterion" />
      <Select v-model:value="draft.operator" :options="criterion?.operators ?? []" size="small" aria-label="Условие поиска" />
      <Select v-model:value="draft.value" :options="criterion?.options ?? []" size="small" placeholder="Выберите тег" aria-label="Значение фильтра" show-search option-filter-prop="label" />
    </div>
    <div class="filter-panel__actions">
      <Button size="small" type="primary" :disabled="!canApply" @click="apply">Применить</Button>
      <Button size="small" type="primary" @click="open = false">Отмена</Button>
      <Button size="small" type="primary" @click="reset">Сброс</Button>
    </div>
  </form>
</template>

<style scoped src="./FilterPanel.css"></style>
