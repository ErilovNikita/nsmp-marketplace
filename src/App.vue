<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue"
import { ConfigProvider} from "@minitwiks/nsmp-vue-components"
import type { TabItem } from "@minitwiks/nsmp-vue-components"
import type { ItemProps } from "./components/Item"
import { CatalogSection } from "./components/CatalogSection"
import { ItemType } from "./components/Item/types"
import { loadCatalog } from "./services/catalog"
import { nsmp } from "./services/nsmp"
import { NsmpThemeProperties, openNotification, parseNsmpTheme } from '@minitwiks/nsmp-vue-components/utils'
import { getCurrentUserTheme, getThemeConfigurationByCode, ThemeError } from './utils/theme'


const themeProperties = ref<NsmpThemeProperties>()
const themeReady = ref(false)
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

const solutionTypes = Object.values(ItemType).filter(type => type !== ItemType.Development)

const all = ref<ItemProps[]>([])
const loading = ref(true)
const error = ref('')
const solutions = computed(() => all.value.filter(item => item.item.type !== ItemType.Development))
const devtools = computed(() => all.value.filter(item => item.item.type === ItemType.Development))
const installed = computed(() => all.value.filter(item => item.state.installed))
watch(() => installed.value.length, count => { tabs.value.installed!.badge = count })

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
  void refreshCatalog()

  try {
    const themeCode: string = await getCurrentUserTheme(jsApi.getCurrentUser().uuid)
    const configuration: string = await getThemeConfigurationByCode(themeCode)
    themeProperties.value = parseNsmpTheme(configuration)
  } catch (error) {
    if (error instanceof ThemeError) {
      console.error(error.message, error.responseBody)
    } else {
      console.error(error)
    }
  } finally {
    themeReady.value = true
  }

  if (canDetectInstalled) return

  await nextTick()
  
  openNotification({
    title: import.meta.env.DEV
      ? 'Приложение запущено в режиме разработки'
      : 'Приложение запущено в режиме внешнего приложения',
    description: 'Не будет работать опредление установленных модулей и автоматическая установка.',
    type: 'warning',
    expandedByDefault: true,
  })
})

</script>

<template>
  <ConfigProvider v-if="themeReady" :nsmpTheme="themeProperties">
    <Tabs :items="Object.values(tabs)">
      <template #solutions>
        <CatalogSection
          :items="solutions"
          :filter-types="solutionTypes"
          :loading="loading"
          :error="error"
          empty-message="В каталоге пока нет решений."
          @retry="refreshCatalog"
        />
      </template>
      <template #installed>
        <CatalogSection
          :items="installed"
          :filter-types="solutionTypes"
          :loading="loading"
          :error="error"
          :available="canDetectInstalled"
          unavailable-message="Список установленных модулей доступен при запуске приложения внутри NSMP вне режима разработки."
          empty-message="Установленные модули из каталога не найдены."
          @retry="refreshCatalog"
        />
      </template>
      <template #devtools>
        <CatalogSection
          :items="devtools"
          :show-type-filter="false"
          :show-installation-columns="false"
          :loading="loading"
          :error="error"
          empty-message="В каталоге пока нет пакетов для разработчиков."
          @retry="refreshCatalog"
        />
      </template>
    </Tabs>
  </ConfigProvider>
</template>
