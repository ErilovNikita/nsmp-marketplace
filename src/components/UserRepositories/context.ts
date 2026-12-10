import { ref, watch } from 'vue'
import { ItemType } from '@/components/Item/types'
import { nsmp } from '@/utils/nsmp'
import type { Repository } from './types'
import { prepareRepositories } from './validation'

export function useUserRepositoriesContext(getGithubToken: () => string | undefined) {
  let nextRowId = 0
  const open = ref(false)

  const rows = ref<Repository[]>([])
  const error = ref('')
  const loading = ref(false)
  const saving = ref(false)
  const loaded = ref(false)

  watch(open, async value => {
    if (!value) return
    error.value = ''
    rows.value = []
    loaded.value = false
    loading.value = true
    try {
      const stored = await nsmp.repositories.list()
      if (!stored.every(item => Object.values(ItemType).includes(item.type))) {
        throw new Error('Сервер вернул неизвестный тип репозитория')
      }
      rows.value = stored.map(item => ({ id: String(++nextRowId), url: item.url, type: item.type, saved: true }))
      loaded.value = true
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить репозитории'
    } finally {
      loading.value = false
    }
  })

  function addRow() {
    rows.value.push({ id: String(++nextRowId), url: '', type: ItemType.Application })
  }

  async function save() {
    if (!loaded.value || loading.value || saving.value) return
    error.value = ''
    try {
      const repositories = prepareRepositories(rows.value)
      saving.value = true
      await nsmp.repositories.save(repositories, getGithubToken() ?? '')
      open.value = false
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить репозитории'
    } finally {
      saving.value = false
    }
  }

  return { open, rows, error, loading, saving, loaded, addRow, save }
}
