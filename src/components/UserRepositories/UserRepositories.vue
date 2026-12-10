<script setup lang="ts">
import { ref } from 'vue'
import { Alert, Button, Modal } from '@minitwiks/nsmp-vue-components'
import { Input, Spin, Table } from 'ant-design-vue'
import { LinkIcon, PlusIcon, RemoveIcon } from 'nsmp-icons/vue'
import { useUserRepositoriesContext } from './context'
import { useModalHeight } from './useModalHeight'
import { columns } from './table'

const props = defineProps<{ githubToken?: string }>()

const { open, rows, error, loading, saving, loaded, addRow, save } = useUserRepositoriesContext(() => props.githubToken)
const content = ref<HTMLElement | null>(null)
useModalHeight(content)
</script>

<template>
  <Button size="small" :icon="LinkIcon" @click="open = true">Пользовательские репозитории</Button>
  
  <Teleport v-if="open" to=".library-theme">
    <Modal v-model:open="open" title="Пользовательские репозитории" :width="900" :get-container="false"
      :closable="!loading && !saving" :mask-closable="!loading && !saving" :keyboard="!loading && !saving">
      
      <div ref="content" class="repositories">
        <Alert v-if="error" :open="true" type="error" :message="error" role="alert" />
        
        <div v-if="loading" class="repositories__loading" role="status" aria-label="Загрузка репозиториев" aria-busy="true">
          <Spin size="large" />
        </div>
        
        <fieldset v-else :disabled="saving || !loaded" class="repositories__fields">
          <Table :columns="columns" :data-source="rows" row-key="id" :pagination="false"
            :scroll="{ x: 660 }" :locale="{ emptyText: 'Репозитории пока не добавлены' }">
            
            <template #bodyCell="{ column, record, index }">
              <a v-if="column.key === 'url' && record.saved" :href="record.url" target="_blank" rel="noopener noreferrer">{{ record.url }}</a>
              <Input :disabled="loading || saving || !loaded" v-else-if="column.key === 'url'" v-model:value="record.url"
                placeholder="https://gitlab.example.com/group/project" :aria-label="`URL репозитория ${index + 1}`" />
              
              <span v-else-if="column.key === 'type'">{{ record.saved ? record.type : 'Определится при сохранении' }}</span>
              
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

<style scoped src="./UserRepositories.css"></style>
