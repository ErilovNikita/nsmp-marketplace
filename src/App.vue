<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { ConfigProvider} from "@minitwiks/nsmp-vue-components"
import type { TabItem } from "@minitwiks/nsmp-vue-components"
import { ItemComponent, type ItemProps } from "./components/Item"
import { ItemType } from "./components/Item/types"
import { loadCatalog } from "./services/catalog"
import { nsmp } from "./services/nsmp"
import { openNotification } from '@minitwiks/nsmp-vue-components/utils'

const buildIn = ref<boolean>(nsmp.installation.isEmbedded())
const canDetectInstalled = !import.meta.env.DEV && buildIn.value

const tabs = ref<Record<string, TabItem>>({
  solutions: {
    key: 'solutions',
    label: 'Решения',
    badge: 0,
  },
  installed: {
    key: 'installed',
    label: 'Установлено',
    badge: 0,
    disabled: !canDetectInstalled,
  },
  devtools: {
    key: 'devtools',
    label: 'Для разработчиков',
    badge: 0,
  },
});

const all = ref<ItemProps[]>([])
const loading = ref(true)
const error = ref('')
const solutions = computed(() => all.value.filter(item => item.item.type !== ItemType.Development))
const devtools = computed(() => all.value.filter(item => item.item.type === ItemType.Development))
const installed = computed(() => all.value.filter(item => item.state.installed))

async function refreshCatalog() {
  loading.value = true
  error.value = ''
  try {
    all.value = await loadCatalog(buildIn.value)
    tabs.value.solutions!.badge = solutions.value.length
    tabs.value.installed!.badge = installed.value.length
    tabs.value.devtools!.badge = devtools.value.length
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить каталог'
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await refreshCatalog()
  
  openNotification({
    title: import.meta.env.DEV
      ? 'Приложение запущено в режиме разработки'
      : 'Приложение запущено в режиме ' + (buildIn.value ? 'встроенного приложения' : 'внешнего приложения'),
    description: import.meta.env.DEV
      ? 'Не будет работать опредление установленных модулей и автоматическая установка.'
      : buildIn.value 
        ? 'Доступен полный функционал.'
        : 'Не будет работать опредление установленных модулей и автоматическая установка.',
    type: import.meta.env.DEV ? 'info' : buildIn.value ? 'success' : 'warning',
    expandedByDefault: true,
  })
})

</script>

<template>
  <ConfigProvider>
    <Tabs :items="Object.values(tabs)">
      <template #solutions>
        <div class="section">
          <p v-if="loading" role="status">Загрузка каталога…</p>
          <div v-else-if="error" role="alert">
            <p>{{ error }}</p>
            <button type="button" @click="refreshCatalog">Повторить загрузку</button>
          </div>
          <p v-else-if="!solutions.length">В каталоге пока нет решений.</p>
          <a-row v-else class="item-list" :gutter="[16,16]">
            <a-col class="item-col" :xs="24" :sm="24" :md="12" :lg="8" :xl="6" v-for="item in solutions" :key="item.item.id">
              <ItemComponent v-bind="item" />
            </a-col>
          </a-row>
        </div>
      </template>
      <template #installed>
        <div class="section">
          <p v-if="!canDetectInstalled">Список установленных модулей доступен при запуске приложения внутри NSMP вне режима разработки.</p>
          <p v-else-if="loading" role="status">Загрузка установленных модулей…</p>
          <div v-else-if="error" role="alert">
            <p>{{ error }}</p>
            <button type="button" @click="refreshCatalog">Повторить загрузку</button>
          </div>
          <p v-else-if="!installed.length">Установленные модули из каталога не найдены.</p>
          <a-row v-else class="item-list" :gutter="[16,16]">
            <a-col class="item-col" :xs="24" :sm="24" :md="12" :lg="8" :xl="6" v-for="item in installed" :key="item.item.id">
              <ItemComponent v-bind="item" />
            </a-col>
          </a-row>
        </div>
      </template>
      <template #devtools>
        <div class="section">
          <p v-if="loading" role="status">Загрузка каталога…</p>
          <div v-else-if="error" role="alert">
            <p>{{ error }}</p>
            <button type="button" @click="refreshCatalog">Повторить загрузку</button>
          </div>
          <p v-else-if="!devtools.length">В каталоге пока нет пакетов для разработчиков.</p>
          <a-row v-else class="item-list" :gutter="[16,16]">
            <a-col class="item-col" :xs="24" :sm="24" :md="12" :lg="8" :xl="6" v-for="item in devtools" :key="item.item.id">
              <ItemComponent v-bind="item" />
            </a-col>
          </a-row>
        </div>
      </template>
    </Tabs>
  </ConfigProvider>
</template>

<style scoped>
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
