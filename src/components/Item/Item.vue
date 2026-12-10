<script setup lang="ts">
    import { computed, ref } from 'vue'
    import ItemDetails from './ItemDetails.vue'
    import type { ItemProps } from './types'
    import { getItemCompatibility } from './compatibility'
    import { getItemStatus } from './status'
    import { ItemType, iconsByType } from './types'
    import { ArchiveIcon, ChangeRespIcon, HintIcon } from 'nsmp-icons/vue'
    import { nsmp } from '@/utils/nsmp'

    defineOptions({
        name: 'ItemComponent',
        inheritAttrs: false,
    })

    const props = defineProps<ItemProps>()
    const showInstallationState = !import.meta.env.DEV && nsmp.installation.isEmbedded()
    const compatibility = computed(() => getItemCompatibility(props))
    const detailsOpen = ref(false)
    const itemIcon = computed(() => iconsByType[props.item.type ?? ItemType.Development])
</script>

<style scoped src="./Item.css"></style>

<template>
    <article class="item" :aria-label="props.item.name">
        <div class="item__eyebrow">
            <span v-if="props.item.type" class="item__type">{{ props.item.type }}</span>
            <span v-if="props.item.metadata.license" class="item__license" :title="`Лицензия: ${props.item.metadata.license}`">
                <span class="item__sr-only">Лицензия: </span>{{ props.item.metadata.license }}
            </span>
        </div>
        <div class="item__header">
            <div class="item__icon" :class="{ 'item__icon--logo': props.item.metadata.logo }" aria-hidden="true">
                <img v-if="props.item.metadata.logo" class="item__logo" :src="props.item.metadata.logo" loading="lazy" alt="" />
                <component v-else :is="itemIcon" />
            </div>
            <div class="item__labels">
                <h3 class="item__name">
                    <span>{{ props.item.name }}</span>
                    <span v-if="!props.item.isStore" class="item__user-package" title="Пакет из пользовательского репозитория">
                        <ArchiveIcon aria-hidden="true" />
                        <span class="item__sr-only">Пакет из пользовательского репозитория</span>
                    </span>
                </h3>
                <div v-if="props.item.metadata.author" class="item__author" :title="`Автор: ${props.item.metadata.author}`">
                    <ChangeRespIcon aria-hidden="true" />
                    <span><span class="item__sr-only">Автор: </span>{{ props.item.metadata.author }}</span>
                </div>
            </div>
        </div>
        <div v-if="props.item.metadata.tags?.length" class="item__tags" aria-label="Категории">
            <span v-for="tag in props.item.metadata.tags" :key="tag" class="item__tag">{{ tag }}</span>
        </div>
        <p v-if="props.item.metadata.summary" class="item__summary">{{ props.item.metadata.summary }}</p>
        <div class="item__footer" :class="{
            'item__footer--installed': showInstallationState && props.state.installed && !props.state.updateAvailable,
            'item__footer--update': showInstallationState && props.state.updateAvailable,
        }">
            <div class="item__meta">
                <span v-if="props.item.metadata.version" class="item__version">
                    <span class="item__version-label">Версия</span>
                    <span class="item__version-value">{{ props.item.metadata.version }}</span>
                </span>
                <span v-if="showInstallationState && props.item.type !== ItemType.Development" class="item__status" :class="`item__status--${compatibility.tone}`">
                    <span class="item__status-dot" aria-hidden="true"></span>
                    <span>{{ compatibility.label }}</span>
                </span>
                <span v-if="showInstallationState && props.state.updateAvailable" class="item__status item__status--update">
                    <span class="item__status-dot" aria-hidden="true"></span><span>Доступно обновление</span>
                </span>
                <span v-else-if="showInstallationState && props.state.installed" class="item__status item__status--installed">
                    <span class="item__status-dot" aria-hidden="true"></span><span>{{ getItemStatus(props.state) }}</span>
                </span>
            </div>
            <Button type="primary" class="item__button" :icon="HintIcon" @click="detailsOpen = true">Подробнее</Button>
        </div>
        <Teleport to=".library-theme">
            <ItemDetails v-model:open="detailsOpen" v-bind="props" />
        </Teleport>
    </article>
</template>
