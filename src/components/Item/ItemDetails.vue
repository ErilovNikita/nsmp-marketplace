<script setup lang="ts">
import { Alert, Button, Modal } from '@minitwiks/nsmp-vue-components'
import { LinkIcon, RefreshIcon, DownloadIcon } from 'nsmp-icons/vue'
import ItemMarkdown from './ItemMarkdown.vue'
import type { ItemProps } from './types'
import { useItemDetailsContext } from './Context'

const props = defineProps<ItemProps>()
const open = defineModel<boolean>('open', { required: true })
const {
    detailsElement,
    metadata,
    compatibility,
    itemIcon,
    primaryFields,
    repositoryUrl,
    docsUrl,
    packageUrl,
    installing,
    hasAutoInstallation,
    isScriptInstallation,
    canInstall,
    releaseOpen,
    releaseLoading,
    release,
    releaseError,
    requestInstallation,
    confirmUpdate,
} = useItemDetailsContext(props, open)
</script>

<template>
    <Modal v-model:open="open" title="О пакете" :width="760" :get-container="false" @cancel="open = false">
        <div ref="detailsElement" class="item-details">
            <Alert
                v-if="isScriptInstallation"
                :open="true"
                type="warning"
                :closable="false"
                message="Для установки скриптов кастомизации нужен Tampermonkey или совместимый менеджер скриптов. Подтвердите установку в менеджере."
            />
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
                                    'item-details__status--success': key === 'compatibility' ? compatibility.tone === 'success' : !state.updateAvailable && state.installed,
                                    'item-details__status--unconfirmed': key === 'compatibility' && compatibility.tone === 'neutral',
                                    'item-details__status--error': key === 'compatibility' && compatibility.tone === 'error',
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
            <p v-if="hasAutoInstallation && !canInstall" role="status">
                {{ isScriptInstallation ? 'Для установки требуется прямая ссылка installation.url в манифесте.' : !repositoryUrl ? 'Для установки требуется ссылка на репозиторий GitHub.' : 'Установка доступна при запуске внутри NSMP вне режима разработки.' }}
            </p>
        </div>
        <template #footer>
            <div class="item-details__actions">
                <Button
                    v-if="hasAutoInstallation"
                    type="primary"
                    :loading="(!state.installed && installing) || releaseLoading"
                    :disabled="!canInstall || (!state.installed && installing) || releaseLoading"
                    @click="requestInstallation"
                    :icon="!isScriptInstallation && state.installed ? RefreshIcon : !installing ? DownloadIcon : undefined"
                >
                    {{ !isScriptInstallation && state.installed ? 'Обновить' : 'Установить' }}
                </Button>
                <Button type="text" @click="open = false">Закрыть</Button>
            </div>
        </template>
    </Modal>
    <Modal v-model:open="releaseOpen" title="Подтверждение обновления" :width="760" :get-container="false">
        <div class="item-details item-details__release" aria-live="polite">
            <p v-if="releaseLoading" role="status">Загружаем описание последнего релиза…</p>
            <template v-else-if="release">
                <h2 class="item-details__heading">{{ item.name }} — {{ release.version }}</h2>
                <ItemMarkdown :source="release.notes || 'Автор не добавил описание изменений для этого релиза.'" />
            </template>
            <p v-if="releaseError" role="alert">{{ releaseError }}</p>
        </div>
        <template #footer>
            <div class="item-details__actions">
                <Button type="primary" :loading="installing" :disabled="!release || releaseLoading || installing || !!releaseError" @click="confirmUpdate">Да, установить</Button>
                <Button type="text" :disabled="installing" @click="releaseOpen = false">Отмена</Button>
            </div>
        </template>
    </Modal>
</template>

<style scoped src="./ItemDetails.css"></style>
