<script setup lang="ts">
    import { computed, ref } from 'vue'
    import ItemDetails from './ItemDetails.vue'
    import type { ItemProps } from './types'
    import { ItemType, iconsByType } from './types'
    import { ChangeRespIcon, RightIcon } from 'nsmp-icons/vue'

    defineOptions({
        name: 'ItemComponent',
        inheritAttrs: false,
    })

    const props = defineProps<ItemProps>()
    const detailsOpen = ref(false)
    const itemIcon = computed(() => iconsByType[props.type ?? ItemType.Development])
</script>

<style scoped src="./Item.css"></style>

<template>
    <article class="item" :aria-label="props.name">
        <div class="item__eyebrow">
            <span v-if="props.type" class="item__type">{{ props.type }}</span>
            <span v-if="props.license" class="item__license" :title="`Лицензия: ${props.license}`">
                <span class="item__sr-only">Лицензия: </span>{{ props.license }}
            </span>
        </div>
        <div class="item__header">
            <div class="item__icon" :class="{ 'item__icon--logo': props.logo }" aria-hidden="true">
                <img v-if="props.logo" class="item__logo" :src="props.logo" alt="" />
                <component v-else :is="itemIcon" />
            </div>
            <div class="item__labels">
                <h3 class="item__name">{{ props.name }}</h3>
                <div v-if="props.author" class="item__author" :title="`Автор: ${props.author}`">
                    <ChangeRespIcon aria-hidden="true" />
                    <span><span class="item__sr-only">Автор: </span>{{ props.author }}</span>
                </div>
            </div>
        </div>
        <div v-if="props.tags?.length" class="item__tags" aria-label="Категории">
            <span v-for="tag in props.tags" :key="tag" class="item__tag">{{ tag }}</span>
        </div>
        <p v-if="props.summary" class="item__summary">{{ props.summary }}</p>
        <div class="item__footer" :class="{
            'item__footer--installed': props.installed && !props.update,
            'item__footer--update': props.update,
        }">
            <div class="item__meta">
                <span v-if="props.version" class="item__version">
                    <span class="item__version-label">Версия</span>
                    <span class="item__version-value">{{ props.version }}</span>
                </span>
                <span v-if="props.type !== ItemType.Development" class="item__status" :class="props.supported ? 'item__status--supported' : 'item__status--unconfirmed'">
                    <span class="item__status-dot" aria-hidden="true"></span>
                    <span>{{ props.supported ? 'Совместимо' : 'Поддержка не подтверждена' }}</span>
                </span>
                <span v-if="props.update" class="item__status item__status--update">
                    <span class="item__status-dot" aria-hidden="true"></span><span>Доступно обновление</span>
                </span>
                <span v-else-if="props.installed" class="item__status item__status--installed">
                    <span class="item__status-dot" aria-hidden="true"></span><span>Установлено</span>
                </span>
            </div>
            <Button type="primary" class="item__button" size="small" :icon="RightIcon" @click="detailsOpen = true">Подробнее</Button>
        </div>
        <Teleport to=".library-theme">
            <ItemDetails v-model:open="detailsOpen" :item="props" />
        </Teleport>
    </article>
</template>
