<script setup lang="ts">
import { computed } from 'vue'
import { splitSearchHighlight } from './search-highlight'

const props = defineProps<{
  text: string
  keyword: string
}>()

const parts = computed(() => splitSearchHighlight(props.text, props.keyword))
</script>

<template>
  <span>
    <template v-for="(part, index) in parts" :key="index"><mark v-if="part.highlighted" class="search-highlight">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
  </span>
</template>

<style scoped>
.search-highlight {
  padding: 0 1px;
  border-radius: 2px;
  background-color: #fef08a;
  color: #713f12;
  font-weight: 600;
}

:global(html[theme='dark']) .search-highlight {
  background-color: #854d0e;
  color: #fef9c3;
}
</style>
