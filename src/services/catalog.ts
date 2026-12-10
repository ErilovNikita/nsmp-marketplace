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
  isStore?: boolean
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
      || (item.isStore !== undefined && typeof item.isStore !== 'boolean')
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
        isStore: item.isStore ?? false,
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
