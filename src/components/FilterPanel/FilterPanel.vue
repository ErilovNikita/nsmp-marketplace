<script setup lang="ts">
import { Button } from '@minitwiks/nsmp-vue-components'
import { Select } from 'ant-design-vue'
import { useFilterPanelContext } from './context'
import type { FilterModel, FilterPanelProps } from './types'

const props = defineProps<FilterPanelProps>()
const open = defineModel<boolean>('open', { required: true })
const model = defineModel<FilterModel | undefined>()
const { draft, criterion, criterionOptions, canApply, changeCriterion, addOr, addAnd, removeCondition, removeGroup, apply, reset } = useFilterPanelContext(props, open, model)
</script>

<template>
  <form v-if="open" class="filter-panel" aria-label="Фильтрация пакетов" @submit.prevent="apply" @keydown.esc="open = false">
    <div v-for="(group, groupIndex) in draft.groups" :key="groupIndex" class="filter-panel__group-wrapper">
      <span v-if="groupIndex > 0" class="filter-panel__connector">И</span>
      <div class="filter-panel__group" role="group" :aria-label="`Группа условий ${groupIndex + 1}`">
        <Button class="filter-panel__remove filter-panel__remove-group" size="small" type="text" :aria-label="`Удалить группу ${groupIndex + 1}`" @click="removeGroup(groupIndex)">×</Button>
        <template v-for="(condition, conditionIndex) in group.conditions" :key="conditionIndex">
          <span v-if="conditionIndex > 0" class="filter-panel__connector">ИЛИ</span>
          <div class="filter-panel__condition">
            <Button class="filter-panel__remove filter-panel__remove-condition" size="small" type="text" :aria-label="`Удалить условие ${conditionIndex + 1} из группы ${groupIndex + 1}`" @click="removeCondition(groupIndex, conditionIndex)">×</Button>
            <div class="filter-panel__fields">
            <Select v-model:value="condition.criterion" :options="criterionOptions" size="small" aria-label="Критерий поиска" @change="changeCriterion(condition)" />
            <Select v-model:value="condition.operator" :options="criterion(condition)?.operators ?? []" size="small" aria-label="Условие поиска" />
            <Select v-model:value="condition.value" :options="criterion(condition)?.options ?? []" size="small" :placeholder="criterion(condition)?.placeholder ?? 'Выберите значение'" aria-label="Значение фильтра" show-search option-filter-prop="label" />
            </div>
          </div>
        </template>
        <Button class="filter-panel__small-button filter-panel__add-or" size="small" type="primary" @click="addOr(group)">+ Или</Button>
      </div>
    </div>
    <Button class="filter-panel__small-button filter-panel__add-group" size="small" type="primary" @click="addAnd">+ И</Button>
    <div class="filter-panel__actions">
      <Button size="small" type="primary" :disabled="!canApply" @click="apply">Применить</Button>
      <Button size="small" type="primary" @click="open = false">Отмена</Button>
      <Button size="small" type="primary" @click="reset">Сброс</Button>
    </div>
  </form>
</template>

<style scoped src="./FilterPanel.css"></style>
