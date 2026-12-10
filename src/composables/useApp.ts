import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { TabItem } from '@minitwiks/nsmp-vue-components'
import type { NsmpThemeProperties } from '@minitwiks/nsmp-vue-components/utils'
import { openNotification, parseNsmpTheme } from '@minitwiks/nsmp-vue-components/utils'
import type { ItemProps } from '../components/Item'
import { ItemType } from '../components/Item/types'
import { loadCatalog } from '../services/catalog'
import { nsmp } from '../services/nsmp'
import type { ApplicationParameters } from '../services/nsmp'
import { getCurrentUserTheme, getThemeConfigurationByCode, ThemeError } from '../utils/theme'
import removeIframePadding from '../services/iframe'

export function useApp() {
  const themeProperties = ref<NsmpThemeProperties>()
  const themeReady = ref(false)
  const buildIn = ref<boolean>(nsmp.installation.isEmbedded())
  const parameters = ref<ApplicationParameters>()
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

  const refreshCatalog = async () => {
    loading.value = true
    error.value = ''
    try {
      if (canDetectInstalled) {
        try {
          parameters.value = await nsmp.applications.getParameters()
        } catch (cause) {
          console.warn('[Marketplace updates]', 'Не удалось получить параметры приложения; проверка обновлений будет пропущена', {
            errorType: cause instanceof Error ? cause.name : typeof cause,
          })
          // Параметры необязательны: каталог работает и без проверки обновлений.
          parameters.value = undefined
        }
      }
      all.value = await loadCatalog(buildIn.value, parameters.value)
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
    void removeIframePadding()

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

  return {
    parameters,
    themeProperties,
    themeReady,
    canDetectInstalled,
    tabs,
    solutionTypes,
    loading,
    error,
    solutions,
    devtools,
    installed,
    refreshCatalog,
  }
}
