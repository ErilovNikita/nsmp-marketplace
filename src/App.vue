<script setup lang="ts">
import { ConfigProvider } from '@minitwiks/nsmp-vue-components'
import { CatalogSection } from './components/CatalogSection'
import { useApp } from './composables/useApp'

const {
  parameters,
  themeProperties,
  themeReady,
  canDetectInstalled,
  tabs,
  solutionTypes,
  loading,
  error,
  solutions,
  devtools,
  installed,
  refreshCatalog,
} = useApp()
</script>

<template>
  <ConfigProvider v-if="themeReady" :nsmpTheme="themeProperties">
    <Tabs :items="Object.values(tabs)">
      <template #solutions>
        <CatalogSection
          :items="solutions"
          :github-token="parameters?.githubToken"
          :show-user-repositories="!!parameters?.githubToken?.trim()"
          :show-update-status="!!parameters?.githubToken?.trim()"
          :filter-types="solutionTypes"
          :loading="loading"
          :error="error"
          empty-message="В каталоге пока нет решений."
          @retry="refreshCatalog"
        />
      </template>
      <template #installed>
        <CatalogSection
          :items="installed"
          :github-token="parameters?.githubToken"
          :show-user-repositories="!!parameters?.githubToken?.trim()"
          :show-update-status="!!parameters?.githubToken?.trim()"
          :filter-types="solutionTypes"
          :loading="loading"
          :error="error"
          :available="canDetectInstalled"
          unavailable-message="Список установленных модулей доступен при запуске приложения внутри NSMP вне режима разработки."
          empty-message="Установленные модули из каталога не найдены."
          @retry="refreshCatalog"
        />
      </template>
      <template #devtools>
        <CatalogSection
          :items="devtools"
          :github-token="parameters?.githubToken"
          :show-user-repositories="!!parameters?.githubToken?.trim()"
          :show-update-status="!!parameters?.githubToken?.trim()"
          :show-type-filter="false"
          :show-installation-columns="false"
          :loading="loading"
          :error="error"
          empty-message="В каталоге пока нет пакетов для разработчиков."
          @retry="refreshCatalog"
        />
      </template>
    </Tabs>
  </ConfigProvider>
</template>
