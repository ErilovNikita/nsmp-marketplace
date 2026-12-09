<script setup lang="ts">
import { ref, watch } from 'vue'
import { Alert, Button, Modal } from '@minitwiks/nsmp-vue-components'
import { Input, Select, Spin, Table } from 'ant-design-vue'
import { LinkIcon, RemoveIcon } from 'nsmp-icons/vue'
import { ItemType } from '../Item/types'
import { nsmp } from '../../services/nsmp'
import { PlusIcon } from 'nsmp-icons/vue'

interface Repository {
  id: string
  url: string
  type: ItemType
}

let nextRowId = 0
const open = ref(false)
const content = ref<HTMLElement | null>(null)

// Fixed modal overlays do not contribute to the document height measured by iframe-resizer.
watch(content, (element, _, onCleanup) => {
  const modal = element?.closest<HTMLElement>('.ant-modal')
  const app = document.getElementById('app')
  if (!modal || !app) return
  const previousMinHeight = app.style.minHeight
  const updateHeight = () => {
    const top = Number.parseFloat(getComputedStyle(modal).top) || 0
    app.style.minHeight = `${Math.ceil(top + modal.offsetHeight + 24)}px`
  }
  const observer = new ResizeObserver(updateHeight)
  observer.observe(modal)
  updateHeight()
  onCleanup(() => {
    observer.disconnect()
    app.style.minHeight = previousMinHeight
  })
}, { flush: 'post' })

const rows = ref<Repository[]>([])
const error = ref('')
const loading = ref(false)
const saving = ref(false)
const loaded = ref(false)
const typeOptions = Object.values(ItemType).map(value => ({ value, label: value }))
const columns = [
  { title: 'URL', key: 'url', width: '50%' },
  { title: 'Тип репозитория', key: 'type' },
  { title: 'Удалить', key: 'actions', width: 100 },
]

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
    rows.value = stored.map(item => ({ id: String(++nextRowId), url: item.url, type: item.type }))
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
  const repositories: { url: string; type: ItemType }[] = []
  const seen = new Set<string>()
  for (const [index, row] of rows.value.entries()) {
    let url: URL
    try {
      url = new URL(row.url.trim())
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname
        || url.username || url.password || url.search || url.hash
        || !/^\/(?:[a-z\d_.-]+\/)+[a-z\d_.-]+\/?$/i.test(url.pathname)) {
        throw new Error('invalid')
      }
    } catch {
      error.value = `Строка ${index + 1}: укажите HTTP(S) ссылку на репозиторий GitHub или GitLab, например https://gitlab.example.com/group/project.`
      return
    }
    const path = url.pathname.replace(/\/$/, '').replace(/\.git$/i, '')
    if (path.split('/').slice(1).some(segment => !segment || segment === '.' || segment === '..')) {
      error.value = `Строка ${index + 1}: некорректный путь репозитория.`
      return
    }
    const normalized = `${url.origin}${path}`
    if (seen.has(normalized.toLowerCase())) {
      error.value = `Строка ${index + 1}: этот репозиторий уже добавлен.`
      return
    }
    seen.add(normalized.toLowerCase())
    repositories.push({ url: normalized, type: row.type })
  }
  try {
    saving.value = true
    await nsmp.repositories.save(repositories)
    open.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить репозитории'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Button size="small" :icon="LinkIcon" @click="open = true">Пользовательские репозитории</Button>
  <Teleport v-if="open" to=".library-theme">
    <Modal v-model:open="open" title="Пользовательские репозитории" :width="900" :get-container="false"
      :closable="!loading && !saving" :mask-closable="!loading && !saving" :keyboard="!loading && !saving">
      <div ref="content" class="repositories">
        <Alert v-if="error" :open="true" type="error" :message="error" role="alert" />
        <div v-if="loading" class="repositories__loading" role="status" aria-label="Загрузка репозиториев"
          aria-busy="true">
          <Spin size="large" />
        </div>
        <fieldset v-else :disabled="saving || !loaded" class="repositories__fields">
          <Table :columns="columns" :data-source="rows" row-key="id" :pagination="false"
            :scroll="{ x: 660 }" :locale="{ emptyText: 'Репозитории пока не добавлены' }">
            <template #bodyCell="{ column, record, index }">
              <Input :disabled="loading || saving || !loaded" v-if="column.key === 'url'" v-model:value="record.url"
                placeholder="https://gitlab.example.com/group/project" :aria-label="`URL репозитория ${index + 1}`" />
              <Select :disabled="loading || saving || !loaded" v-else-if="column.key === 'type'"
                v-model:value="record.type" class="repositories__type" :options="typeOptions"
                :aria-label="`Тип репозитория ${index + 1}`" />
              <Button :disabled="loading || saving || !loaded" v-else-if="column.key === 'actions'" type="text"
                :aria-label="`Удалить репозиторий ${index + 1}`"
                @click="rows = rows.filter(row => row.id !== record.id)">
                <RemoveIcon />
              </Button>
            </template>
          </Table>
          <Button type="text" :disabled="!loaded || loading || saving" @click="addRow" :icon="PlusIcon">Добавить репозиторий</Button>
        </fieldset>
      </div>
      <template #footer>
        <div class="repositories__actions">
          <Button type="primary" :disabled="!loaded || loading" :loading="saving" @click="save">Сохранить</Button>
          <Button type="text" :disabled="loading || saving" @click="open = false">Отмена</Button>
        </div>
      </template>
    </Modal>
  </Teleport>
</template>

<style scoped>
.repositories {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.repositories> * {
  width: 100%;
}

.repositories__type {
  width: 100%;
  min-width: 190px;
}

.repositories__actions {
  display: flex;
  justify-content: flex-start;
  gap: 8px;
}

.repositories__loading {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 200px;
}

.repositories__fields {
  border: 0;
  padding: 0;
  margin: 0;
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

</style>
