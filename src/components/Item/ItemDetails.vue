<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button, Modal } from '@minitwiks/nsmp-vue-components'
import { LinkIcon } from 'nsmp-icons/vue'
import ItemMarkdown from './ItemMarkdown.vue'
import type { ItemProps } from './types'
import { ItemType, iconsByType } from './types'
import { nsmp } from '../../services/nsmp'
import { openNotification } from '@minitwiks/nsmp-vue-components/utils'

const props = defineProps<ItemProps>()
const open = defineModel<boolean>('open', { required: true })
const detailsElement = ref<HTMLElement>()

watch([open, detailsElement], ([isOpen, element], _, onCleanup) => {
    if (!isOpen || !element) return
    const dialog = element.closest<HTMLElement>('.ant-modal')
    const app = document.getElementById('app')
    if (!dialog || !app) return

    const previousMinHeight = app.style.minHeight
    const updateHeight = () => {
        const top = parseFloat(getComputedStyle(dialog).top) || 0
        app.style.minHeight = `${Math.ceil(top + dialog.offsetHeight)}px`
    }
    const observer = new ResizeObserver(updateHeight)
    observer.observe(dialog)
    updateHeight()

    onCleanup(() => {
        observer.disconnect()
        app.style.minHeight = previousMinHeight
    })
}, { flush: 'post' })

const metadata = computed(() => {
    const { item, state } = props
    return {
        id: item.id,
        type: item.type,
        author: item.metadata.author,
        version: item.metadata.version,
        license: item.metadata.license,
        supportedVersions: item.compatibility.supportedVersions?.join(', '),
        compatibility: item.type === ItemType.Development
            ? undefined
            : state.supported ? 'Совместимо' : 'Поддержка не подтверждена',
        status: state.updateAvailable ? 'Доступно обновление' : state.installed ? 'Установлено' : undefined,
        tags: item.metadata.tags?.join(', '),
        installType: item.type === ItemType.Development ? undefined : item.installation.type,
    }
})
const itemIcon = computed(() => iconsByType[props.item.type ?? ItemType.Development])
const fields: [string, keyof typeof metadata.value][] = [
    ['Идентификатор', 'id'],
    ['Тип', 'type'],
    ['Автор', 'author'],
    ['Версия', 'version'],
    ['Лицензия', 'license'],
    ['Поддерживаемые версии NSMP', 'supportedVersions'],
    ['Совместимость', 'compatibility'],
    ['Состояние', 'status'],
    ['Категории', 'tags'],
    ['Способ установки', 'installType'],
]
const primaryKeys = new Set(['id', 'author', 'version', 'license', 'compatibility', 'status', 'supportedVersions', 'installType'])
const visibleFields = computed(() => fields.filter(([, key]) => metadata.value[key]))
const primaryFields = computed(() => visibleFields.value.filter(([, key]) => primaryKeys.has(key)))

function externalUrl(value?: string) {
    if (!value) return undefined
    try {
        const url = new URL(value)
        return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
    } catch {
        return undefined
    }
}
const repositoryUrl = computed(() => externalUrl(props.item.metadata.links?.repository))
const docsUrl = computed(() => externalUrl(props.item.metadata.links?.docs))
const packageUrl = computed(() => externalUrl(props.item.metadata.links?.website))
const installing = ref(false)
const installError = ref('')
const canInstall = computed(() => !import.meta.env.DEV && nsmp.installation.isEmbedded() && !!repositoryUrl.value)
watch(() => props.item.id, () => { installError.value = '' })

async function installApplication() {
    if (installing.value || !canInstall.value || !repositoryUrl.value) return
    installing.value = true
    installError.value = ''
    // Сохраняем ссылку на состояние: пользователь может открыть другую запись во время запроса.
    const { item, state } = props
    const wasInstalled = state.installed
    try {
        await nsmp.applications.install(repositoryUrl.value, item.id, item.name)
        state.installed = true
        state.updateAvailable = false
        openNotification({
            title: wasInstalled ? 'Приложение обновлено' : 'Приложение установлено',
            description: item.name,
            type: 'success',
        })
    } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause)
        if (props.item.id === item.id) installError.value = message
        openNotification({ title: 'Не удалось установить приложение', description: message, type: 'error' })
    } finally {
        installing.value = false
    }
}
</script>

<template>
    <Modal v-model:open="open" title="О пакете" :width="760" :get-container="false" @cancel="open = false">
        <div ref="detailsElement" class="item-details">
            <header class="item-details__header">
                <div class="item-details__logo" :class="{ 'item-details__logo--image': item.metadata.logo }" aria-hidden="true">
                    <img v-if="item.metadata.logo" :src="item.metadata.logo" alt="" />
                    <component v-else :is="itemIcon" />
                </div>
                <div class="item-details__overview">
                    <p v-if="item.type" class="item-details__type">{{ item.type }}</p>
                    <h2 class="item-details__name">{{ item.name }}</h2>
                    <div v-if="item.metadata.tags?.length" class="item-details__tags" aria-label="Категории">
                        <span v-for="tag in item.metadata.tags" :key="tag" class="item-details__tag">{{ tag }}</span>
                    </div>
                    <dl v-if="primaryFields.length" class="item-details__facts">
                        <div v-for="[label, key] in primaryFields" :key="key" class="item-details__fact">
                            <dt>{{ label }}</dt>
                            <dd>
                                <code v-if="key === 'id'" class="item-details__code">{{ item.id }}</code>
                                <div v-else-if="key === 'supportedVersions'" class="item-details__versions">
                                    <span v-for="version in item.compatibility.supportedVersions" :key="version" class="item-details__tag">{{ version }}</span>
                                </div>
                                <span v-else-if="key === 'compatibility' || key === 'status'" class="item-details__status" :class="{
                                    'item-details__status--success': key === 'compatibility' ? state.supported : !state.updateAvailable && state.installed,
                                    'item-details__status--unconfirmed': key === 'compatibility' && !state.supported,
                                    'item-details__status--update': key === 'status' && state.updateAvailable,
                                }">
                                    <span class="item-details__status-dot" aria-hidden="true"></span>
                                    {{ metadata[key] }}
                                </span>
                                <template v-else>{{ metadata[key] }}</template>
                            </dd>
                        </div>
                    </dl>
                </div>
            </header>
            <section class="item-details__section" aria-label="Описание">
                <h3 class="item-details__heading">Описание</h3>
                <ItemMarkdown :source="item.metadata.description || item.metadata.summary || 'Описание пакета пока не добавлено.'" />
            </section>
            <section v-if="item.metadata.features?.length" class="item-details__section" aria-label="Возможности">
                <h3 class="item-details__heading">Возможности</h3>
                <ul class="item-details__features">
                    <li v-for="(feature, index) in item.metadata.features" :key="index"><ItemMarkdown :source="feature" /></li>
                </ul>
            </section>
            <section v-if="item.installation.manual" class="item-details__section" aria-label="Установка">
                <h3 class="item-details__heading">Установка</h3>
                <ItemMarkdown :source="item.installation.manual" />
            </section>
            <nav v-if="repositoryUrl || docsUrl || packageUrl" class="item-details__links" aria-label="Ссылки пакета">
                <a v-if="repositoryUrl" :href="repositoryUrl" target="_blank" rel="noopener noreferrer"><LinkIcon aria-hidden="true" />Репозиторий</a>
                <a v-if="docsUrl" :href="docsUrl" target="_blank" rel="noopener noreferrer"><LinkIcon aria-hidden="true" />Документация</a>
                <a v-if="packageUrl" :href="packageUrl" target="_blank" rel="noopener noreferrer">Страница пакета</a>
            </nav>
            <p v-if="installError" role="alert">{{ installError }}</p>
            <p v-if="item.type === ItemType.Application && !canInstall" role="status">
                {{ !repositoryUrl ? 'Для установки требуется ссылка на репозиторий GitHub.' : 'Установка доступна при запуске внутри NSMP вне режима разработки.' }}
            </p>
        </div>
        <template #footer>
            <Button v-if="item.type === ItemType.Application" type="primary" :loading="installing" :disabled="!canInstall || installing" @click="installApplication">
                {{ state.installed ? 'Обновить' : 'Установить' }}
            </Button>
            <Button type="default" @click="open = false">Закрыть</Button>
        </template>
    </Modal>
</template>

<style scoped src="./ItemDetails.css"></style>
