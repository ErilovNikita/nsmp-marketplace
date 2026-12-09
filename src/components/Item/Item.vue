<script setup lang="ts">
    import { computed } from 'vue'
    import type { ItemProps } from './types'
    import { ItemType } from './types'
    import { LockIcon, CodeIcon, CopyTemplateIcon, EditIcon, PrivacyIcon, ChangeRespIcon, RightIcon } from 'nsmp-icons/vue'

    defineOptions({
        name: 'ItemComponent',
        inheritAttrs: false,
    })

    const props = defineProps<ItemProps>()

    const iconsByType = {
        [ItemType.Application]: PrivacyIcon,
        [ItemType.Module]: LockIcon,
        [ItemType.ScriptCustomization]: EditIcon,
        [ItemType.Theme]: CopyTemplateIcon,
        [ItemType.Development]: CodeIcon,
    }
    const itemIcon = computed(() => iconsByType[props.type ?? ItemType.Development])
</script>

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
            <Button type="primary" class="item__button" size="small" :icon="RightIcon">Подробнее</Button>
        </div>
    </article>
</template>

<style scoped>
    .item {
        --item-text: var(--library-code-color-text, #333);
        --item-border: var(--library-code-color-border, #d9d9d9);
        --item-accent: var(--library-code-color-link, #085896);
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
        padding: 16px 16px 0;
        background: var(--library-tabs-color-bg-container, #fff);
        color: var(--item-text);
        border: 1px solid var(--item-border);
        border-radius: 3px;
        font-family: inherit;
        transition: border-color 150ms ease;
    }
    .item:hover,
    .item:focus-within {
        border-color: color-mix(in srgb, var(--item-accent) 45%, var(--item-border));
    }
    .item__eyebrow {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        min-height: 20px;
    }
    .item__header {
        display: flex;
        align-items: flex-start;
        gap: 14px;
    }
    .item__icon {
        display: flex;
        align-items: center;
        justify-content: center;
        flex: 0 0 36px;
        height: 36px;
        color: var(--item-accent);
        background: var(--library-code-color-bg-header, #f4f4f4);
        border: 1px solid var(--item-border);
        border-radius: 2px;
    }
    .item__icon--logo {
        background: transparent;
        border: none;
    }
    .item__icon :deep(svg) {
        width: 20px;
        height: 20px;
        fill: currentColor;
    }
    .item__logo {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: inherit;
    }
    .item__labels {
        flex: 1;
        min-width: 0;
    }
    .item__type,
    .item__author {
        font-size: 12px;
        line-height: 1.5;
        color: var(--library-code-color-text-secondary, #777);
    }
    .item__type {
        font-size: 11px;
        font-weight: 500;
        line-height: 1.4;
    }
    .item__name {
        margin: 0;
        font-size: 15px;
        font-weight: 600;
        color: var(--item-accent);
        line-height: 1.4;
        overflow-wrap: anywhere;
    }
    .item__author {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        margin-top: 4px;
        overflow-wrap: anywhere;
    }
    .item__author :deep(svg) {
        flex: 0 0 14px;
        width: 14px;
        height: 14px;
        margin-top: 2px;
        fill: currentColor;
    }
    .item__license {
        max-width: 100%;
        margin-left: auto;
        padding: 2px 6px;
        color: var(--library-code-color-text-secondary, #777);
        border: 1px solid var(--item-border);
        border-radius: 2px;
        font-size: 10px;
        font-weight: 600;
        line-height: 1.5;
        overflow-wrap: anywhere;
    }
    .item__summary {
        margin: 0;
        font-size: 13px;
        line-height: 1.55;
        color: var(--library-code-color-text-secondary, #666);
        overflow-wrap: anywhere;
    }
    .item__tags {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .item__tag {
        padding: 3px 6px;
        background: var(--library-code-color-bg-header, #f4f4f4);
        color: var(--library-code-color-text-secondary, #666);
        border-radius: 2px;
        font-size: 11px;
        line-height: 1.4;
        overflow-wrap: anywhere;
    }
    .item__footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 12px 16px;
        margin: auto -16px 0;
        padding: 12px 16px;
        border-top: 1px solid var(--item-border);
        border-radius: 0 0 2px 2px;
        background: #fff;
        min-height: 62px;
    }
    .item__footer--installed {
        background: #edf7ef;
        border-top-color: #cce5d2;
    }
    .item__footer--update {
        background: #fff3e5;
        border-top-color: #f0d7b8;
    }
    .item__meta {
        display: flex;
        flex: 1 1 120px;
        flex-direction: column;
        justify-content: center;
        gap: 5px;
        min-width: 0;
    }
    .item__version {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 6px;
        font-size: 11px;
        line-height: 1.4;
    }
    .item__version-label {
        color: var(--library-code-color-text-secondary, #777);
    }
    .item__version-value {
        color: var(--item-text);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        overflow-wrap: anywhere;
        min-width: 0;
    }
    .item__status {
        display: flex;
        align-items: flex-start;
        gap: 6px;
        color: var(--library-code-color-text-secondary, #666);
        font-size: 11px;
        line-height: 1.4;
        overflow-wrap: anywhere;
    }
    .item__status-dot {
        flex: 0 0 6px;
        width: 6px;
        height: 6px;
        margin-top: 5px;
        border-radius: 50%;
        background: var(--item-status-color);
    }
    .item__status--installed { --item-status-color: #299568; }
    .item__status--supported { --item-status-color: #299568; }
    .item__status--unconfirmed { --item-status-color: #999; }
    .item__status--update { --item-status-color: #c28a28; }
    .item__button {
        flex-shrink: 0;
        margin-left: auto;
    }
    .item__button :deep(svg) {
        fill: currentColor;
    }
    .item__sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    @media (prefers-reduced-motion: reduce) {
        .item { transition: none; }
    }
</style>
