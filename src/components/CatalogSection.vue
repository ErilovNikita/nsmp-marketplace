<script setup lang="ts">
import { Spin } from 'ant-design-vue'
import { ItemComponent, type ItemProps } from './Item'

withDefaults(defineProps<{
  items: ItemProps[]
  loading: boolean
  error: string
  emptyMessage: string
  available?: boolean
  unavailableMessage?: string
}>(), {
  available: true,
  unavailableMessage: '',
})

defineEmits<{
  retry: []
}>()
</script>

<template>
  <div class="section">
    <p v-if="!available">{{ unavailableMessage }}</p>
    <div v-else-if="loading" class="loading" role="status" aria-label="Загрузка">
      <Spin />
    </div>
    <div v-else-if="error" role="alert">
      <p>{{ error }}</p>
      <button type="button" @click="$emit('retry')">Повторить загрузку</button>
    </div>
    <p v-else-if="!items.length">{{ emptyMessage }}</p>
    <a-row v-else class="item-list" :gutter="[16,16]">
      <a-col class="item-col" :xs="24" :sm="24" :md="12" :lg="8" :xl="6" v-for="item in items" :key="item.item.id">
        <ItemComponent v-bind="item" />
      </a-col>
    </a-row>
  </div>
</template>

<style scoped>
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
