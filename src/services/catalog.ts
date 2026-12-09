import type { ItemProps } from '../components/Item/types'
import { ItemInstallType, ItemTag, ItemType } from '../components/Item/types'
import { checkModule, checkSupportedVersion, checkTheme, getInstallationVersion } from './nsmp'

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
    ? await getInstallationVersion()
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
      installed = item.type === 'theme'
        ? await checkTheme(item.id)
        : item.modules?.length ? await checkModule(item.modules) : false
    }

    return {
      id: item.id,
      name: item.name,
      logo: item.logo,
      modules: item.modules,
      installed,
      summary: item.summary,
      description: item.description,
      author: item.author,
      repository: item.repository,
      license: item.license,
      version: item.version,
      supportedVersions: item.supportedVersions ?? [],
      supported: installationVersion === undefined
        ? false
        : checkSupportedVersion(installationVersion, item.supportedVersions),
      features: item.features,
      type: types[item.type],
      tags: item.tags?.map(tag => tags[tag]),
      installType: item.installation ? installationModes[item.installation.mode] : undefined,
      installManual: item.installation?.instructions,
    }
  }))
}
