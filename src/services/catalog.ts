import { isScalar, isSeq, parseDocument } from 'yaml'
import { openNotification } from '@minitwiks/nsmp-vue-components/utils'
import type { ItemProps } from '@/components/Item/types'
import { ItemInstallType, ItemTag, ItemType } from '@/components/Item/types'
import { nsmp } from '@/utils/nsmp'
import type { ApplicationParameters } from '@/utils/nsmp'
import { compareVersions, getLatestStableVersion } from '@/utils/version'

const types = {
  application: ItemType.Application,
  module: ItemType.Module,
  script: ItemType.ScriptCustomization,
  customization: ItemType.ScriptCustomization,
  development: ItemType.Development,
  theme: ItemType.Theme,
}

const tags = {
  integration: ItemTag.Integration,
  analytics: ItemTag.Analytics,
  automation: ItemTag.Automation,
  security: ItemTag.Security,
  infrastructure: ItemTag.Infrastructure,
  interface: ItemTag.Interface,
}

const installationModes = {
  auto: ItemInstallType.Auto,
  manual: ItemInstallType.Manual,
}

interface CatalogItem {
  logo?: string
  id: string
  name: string
  type: keyof typeof types
  summary?: string
  description?: string
  modules?: string[]
  author?: string
  repository?: string
  docs?: string
  license?: string
  version?: string
  supportedVersions?: string[]
  tags?: (keyof typeof tags)[]
  features?: string[]
  installation?: {
    mode: keyof typeof installationModes
    url?: string
    instructions?: string
  }
}

interface Catalog {
  schemaVersion: number
  items: CatalogItem[]
}

export async function loadCatalog(buildIn = false, parameters?: ApplicationParameters): Promise<ItemProps[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}catalog.json`, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`Не удалось загрузить каталог (HTTP ${response.status})`)

  const catalog: Catalog = await response.json()
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.items)) {
    throw new Error('Неподдерживаемый формат каталога')
  }

  const installationVersion = !import.meta.env.DEV && buildIn
    ? await nsmp.installation.getVersion()
    : undefined

  const token = parameters?.githubToken?.trim()
  const logPrefix = '[Marketplace updates]'
  const errorMessage = (cause: unknown) => {
    const message = cause instanceof Error ? cause.message : String(cause)
    return token ? message.split(token).join('[REDACTED]') : message
  }
  const userItems = new Set<CatalogItem>()
  if (token && !import.meta.env.DEV && buildIn) {
    const notify = (url: string, message: string) => openNotification({
      title: 'Ошибка пользовательского репозитория',
      description: `${url}: ${message}`,
      type: 'error',
      key: `repository-manifest:${url}`,
      expandedByDefault: true,
    })
    try {
      const result = await nsmp.repositories.manifests(token)
      for (const notification of result.notifications) notify(notification.url, errorMessage(new Error(notification.message)))
      for (const row of result.manifests) {
        try {
          const document = parseDocument(row.manifest)
          if (document.errors.length) throw new Error(`Некорректный YAML в manifest.yaml: ${document.errors.map(error => error.message).join('; ')}`)
          // Сохраняем исходную запись версий: число 4.20 должно остаться строкой «4.20».
          const versions = document.get('supportedVersions', true)
          if (isSeq(versions)) {
            for (const version of versions.items) {
              if (isScalar(version) && typeof version.value === 'number' && Number.isFinite(version.value)) {
                version.value = version.source
              }
            }
          }
          const item = document.toJS({ maxAliasCount: 100 }) as CatalogItem
          if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('manifest.yaml: ожидается объект с полями пакета')
          }
          const errors: string[] = []
          for (const field of ['id', 'name'] as const) {
            if (typeof item[field] !== 'string' || !item[field].trim()) errors.push(`${field}: ожидается непустая строка`)
          }
          if (!Object.hasOwn(types, item.type)) errors.push(`type: допустимые значения — ${Object.keys(types).join(', ')}`)
          const fields = item as unknown as Record<string, unknown>
          for (const field of ['modules', 'features', 'supportedVersions']) {
            const value = fields[field]
            if (value !== undefined && (!Array.isArray(value)
              || !value.every(entry => typeof entry === 'string' && (field !== 'supportedVersions' || entry.trim())))) {
              errors.push(`${field}: ожидается массив ${field === 'supportedVersions' ? 'непустых строк с версиями' : 'строк'}`)
            }
          }
          for (const field of ['summary', 'description', 'author', 'docs', 'license', 'version', 'logo']) {
            if (fields[field] !== undefined && typeof fields[field] !== 'string') errors.push(`${field}: ожидается строка`)
          }
          if (item.tags !== undefined && (!Array.isArray(item.tags) || item.tags.some(tag => !Object.hasOwn(tags, tag)))) {
            errors.push(`tags: ожидается массив значений из списка ${Object.keys(tags).join(', ')}`)
          }
          if (item.installation !== undefined) {
            if (!item.installation || typeof item.installation !== 'object' || Array.isArray(item.installation)) {
              errors.push('installation: ожидается объект с полями mode, url, instructions')
            } else {
              if (!Object.hasOwn(installationModes, item.installation.mode)) errors.push('installation.mode: ожидается auto или manual')
              for (const field of ['url', 'instructions'] as const) {
                if (item.installation[field] !== undefined && typeof item.installation[field] !== 'string') {
                  errors.push(`installation.${field}: ожидается строка`)
                }
              }
            }
          }
          if (errors.length) throw new Error(`Некорректные поля manifest.yaml: ${errors.join('; ')}`)
          if (catalog.items.some(existing => existing.id === item.id)) {
            throw new Error(`Пакет с id ${item.id} уже присутствует в каталоге`)
          }
          item.repository = row.url
          catalog.items.push(item)
          userItems.add(item)
        } catch (cause) {
          notify(row.url, errorMessage(cause))
        }
      }
    } catch (cause) {
      notify('Пользовательские репозитории', errorMessage(cause))
    }
  }
  console.info(logPrefix, 'Условия проверки обновлений', {
    hasGithubToken: !!token,
    development: import.meta.env.DEV,
    embedded: buildIn,
    applicationIds: catalog.items.filter(item => item.type === 'application').map(item => item.id),
  })
  let installedVersions: Record<string, string | null> = {}
  let installedVersionsError: string | undefined
  if (token && !import.meta.env.DEV && buildIn) {
    try {
      console.info(logPrefix, 'Запрос getInstalledApplicationVersions')
      installedVersions = await nsmp.applications.installedVersions(
        catalog.items.filter(item => item.type === 'application').map(item => item.id),
      )
      console.info(logPrefix, 'Получены установленные версии', installedVersions)
    } catch (cause) {
      console.warn(logPrefix, 'Ошибка getInstalledApplicationVersions', errorMessage(cause))
      installedVersionsError = 'Не удалось получить установленные версии. Проверьте версию серверного модуля marketplace.'
      // Старый контроллер или недоступное хранилище не блокируют каталог.
    }
  } else {
    console.info(logPrefix, 'Получение установленных версий пропущено', {
      reason: !token ? 'Нет токена GitHub' : import.meta.env.DEV ? 'Режим разработки' : 'Приложение открыто вне NSMP',
    })
  }
  const releases = new Map<string, Promise<string>>()

  return Promise.all(catalog.items.map(async item => {
    if ((item.supportedVersions !== undefined
      && (!Array.isArray(item.supportedVersions)
        || !item.supportedVersions.every(version => typeof version === 'string' && version.trim().length > 0)))
      || !Object.hasOwn(types, item.type)
      || (item.tags ?? []).some(tag => !Object.hasOwn(tags, tag))
      || (item.installation && !Object.hasOwn(installationModes, item.installation.mode))) {
      throw new Error(`Некорректные значения в объекте каталога: ${item.id}`)
    }

    let installed = false
    if (!import.meta.env.DEV && buildIn) {
      installed = item.type === 'application'
        ? await nsmp.applications.exists(item.id)
        : item.type === 'theme'
        ? await nsmp.themes.exists(item.id)
        : item.modules?.length ? await nsmp.modules.exists(item.modules) : false
    }

    let updateAvailable = false
    let updateChecked = false
    let updateError: string | undefined
    const currentVersion = installedVersions[item.id]
    if (token && installed && item.type === 'application') {
      updateError = installedVersionsError
        ?? (!currentVersion ? 'Установленная версия неизвестна. Переустановите приложение через Marketplace, чтобы сохранить версию.' : undefined)
      const match = item.repository?.match(/^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/i)
      if (!match && !updateError) updateError = 'Не указан репозиторий GitHub.'
      if (match && currentVersion && !installedVersionsError) {
        try {
          const owner = match[1]!
          const repo = match[2]!.replace(/\.git$/i, '')
          const key = `${owner}/${repo}`.toLowerCase()
          const cached = releases.has(key)
          console.info(logPrefix, 'Получение релизов GitHub через сервер NSMP с токеном', { id: item.id, repository: key, currentVersion, cached })
          if (!cached) releases.set(key, nsmp.applications.releaseTags(item.repository!, token).then(getLatestStableVersion))
          const latestVersion = await releases.get(key)!
          updateAvailable = compareVersions(currentVersion, latestVersion) < 0
          console.info(logPrefix, 'Версии сравнены', { id: item.id, currentVersion, latestVersion, updateAvailable })
          updateChecked = true
        } catch (cause) {
          updateError = errorMessage(cause)
          console.warn(logPrefix, 'Ошибка проверки версии приложения', { id: item.id, currentVersion, error: updateError })
          // Ошибки GitHub и неизвестные форматы версий не блокируют остальные пакеты.
        }
      }
    }

    if (item.type === 'application') {
      console.info(logPrefix, 'Итог проверки приложения', {
        id: item.id,
        installed,
        currentVersion: currentVersion ?? null,
        updateChecked,
        updateAvailable,
        reason: updateChecked ? undefined : updateError
          ?? (!token ? 'Нет токена GitHub' : import.meta.env.DEV ? 'Режим разработки'
            : !buildIn ? 'Приложение открыто вне NSMP' : !installed ? 'Приложение не установлено' : 'Проверка не выполнена'),
      })
    }

    return {
      item: {
        id: item.id,
        name: item.name,
        isStore: !userItems.has(item),
        type: types[item.type],
        modules: item.modules,
        metadata: {
          logo: item.logo ? `${import.meta.env.BASE_URL}${item.logo}` : undefined,
          summary: item.summary,
          description: item.description,
          author: item.author,
          license: item.license,
          version: item.version,
          tags: item.tags?.map(tag => tags[tag]),
          features: item.features,
          links: {
            repository: item.repository,
            docs: item.docs,
          },
        },
        compatibility: {
          supportedVersions: item.supportedVersions ?? [],
        },
        installation: {
          type: item.installation ? installationModes[item.installation.mode] : undefined,
          manual: item.installation?.instructions,
          url: item.installation?.url,
        },
      },
      state: {
        installed,
        supported: installationVersion === undefined
          ? false
          : nsmp.versions.isSupported(installationVersion, item.supportedVersions),
        updateAvailable,
        updateChecked,
        updateError,
      },
    }
  }))
}
