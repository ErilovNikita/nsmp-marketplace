<script setup lang="ts">
import { computed } from 'vue'
import { renderMarkdown } from '../../utils/markdown'

const props = defineProps<{ source: string }>()
const html = computed(() => renderMarkdown(props.source))
</script>

<template>
    <div class="item-markdown" v-html="html"></div>
</template>

<style scoped src="./ItemMarkdown.css"></style>
