import type { ItemProps } from '../components/Item/types'
import { ItemInstallType, ItemTag, ItemType } from '../components/Item/types'
import { nsmp } from './nsmp'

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
    instructions?: string
  }
}

interface Catalog {
  schemaVersion: number
  items: CatalogItem[]
}

export async function loadCatalog(buildIn = false): Promise<ItemProps[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}catalog.json`, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`Не удалось загрузить каталог (HTTP ${response.status})`)

  const catalog: Catalog = await response.json()
  if (catalog?.schemaVersion !== 1 || !Array.isArray(catalog.items)) {
    throw new Error('Неподдерживаемый формат каталога')
  }

  const installationVersion = !import.meta.env.DEV && buildIn
    ? await nsmp.installation.getVersion()
    : undefined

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

    return {
      item: {
        id: item.id,
        name: item.name,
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
        },
      },
      state: {
        installed,
        supported: installationVersion === undefined
          ? false
          : nsmp.versions.isSupported(installationVersion, item.supportedVersions),
        updateAvailable: false,
      },
    }
  }))
}
