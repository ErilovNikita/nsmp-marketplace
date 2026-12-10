#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isScalar, isSeq, parseDocument } from 'yaml'

const rootDir = fileURLToPath(new URL('../', import.meta.url))
const types = ['module', 'application', 'theme', 'customization', 'development']
const tags = ['integration', 'analytics', 'automation', 'security', 'infrastructure', 'interface']
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isText = value => typeof value === 'string' && value.trim().length > 0

export function validateManifest(item) {
  if (!isObject(item)) throw new Error('манифест должен быть объектом')
  if (item.schemaVersion !== 1) throw new Error('schemaVersion должен быть равен 1')
  if (item.isStore !== undefined && typeof item.isStore !== 'boolean') {
    throw new Error('isStore должен быть булевым значением')
  }
  for (const field of ['id', 'name', 'type']) {
    if (!isText(item[field])) throw new Error(`обязательное поле ${field} должно быть непустой строкой`)
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id)) {
    throw new Error('id должен содержать строчные латинские буквы, цифры и разделяющие дефисы')
  }
  if (![...types, 'script'].includes(item.type)) throw new Error(`неизвестный type: ${item.type}`)
  for (const field of ['summary', 'description', 'author', 'repository', 'docs', 'license', 'version', 'category']) {
    if (item[field] !== undefined && !isText(item[field])) {
      throw new Error(`${field} должен быть непустой строкой`)
    }
  }
  for (const field of ['tags', 'features', 'modules', 'supportedVersions']) {
    if (item[field] !== undefined && (!Array.isArray(item[field]) || !item[field].every(isText))) {
      throw new Error(`${field} должен быть массивом непустых строк`)
    }
  }
  for (const tag of item.tags ?? []) {
    if (!tags.includes(tag)) throw new Error(`неизвестный тег: ${tag}`)
  }
  if (item.installation !== undefined) {
    if (!isObject(item.installation) || !['manual', 'auto'].includes(item.installation.mode)) {
      throw new Error('installation.mode должен быть manual или auto')
    }
    if (item.installation.url !== undefined) {
      let url
      try { url = new URL(item.installation.url) } catch { /* Проверяется ниже. */ }
      if (!isText(item.installation.url) || !url || !['http:', 'https:'].includes(url.protocol)) {
        throw new Error('installation.url должен быть прямой HTTP(S)-ссылкой на установку скрипта')
      }
    }
    if (['customization', 'script'].includes(item.type) && item.installation.mode === 'auto' && !item.installation.url) {
      throw new Error('Автоустановка скрипта кастомизации требует installation.url')
    }
    if (item.installation.instructions !== undefined && !isText(item.installation.instructions)) {
      throw new Error('installation.instructions должен быть непустой строкой')
    }
  }
}

async function findManifests(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(entry => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return findManifests(entryPath)
    return entry.isFile() && /^manifest\.ya?ml$/.test(entry.name) ? [entryPath] : []
  }))
  return files.flat().sort()
}

async function readLogo(directory, id, assetsDirectory) {
  for (const filename of ['logo.png', 'logo.svg']) {
    try {
      const source = path.join(directory, filename)
      await fs.access(source)
      const outputName = `${id}${path.extname(filename)}`
      if (assetsDirectory) await fs.copyFile(source, path.join(assetsDirectory, outputName))
      return `catalog-assets/${outputName}`
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}

export async function buildCatalog(directory = path.join(rootDir, 'catalog'), assetsDirectory) {
  const files = await findManifests(directory)
  if (!files.length) throw new Error(`В ${directory} не найдено манифестов`)

  const items = []
  const ids = new Set()
  for (const file of files) {
    try {
      const document = parseDocument(await fs.readFile(file, 'utf8'))
      if (document.errors.length) throw new Error(document.errors.map(error => error.message).join('\n'))
      // Preserve the original spelling of numeric versions (e.g. 4.10).
      const supportedVersions = document.get('supportedVersions', true)
      if (isSeq(supportedVersions)) {
        for (const version of supportedVersions.items) {
          if (isScalar(version) && typeof version.value === 'number' && Number.isFinite(version.value)) {
            version.value = version.source
          }
        }
      }
      const item = document.toJS({ maxAliasCount: 100 })
      validateManifest(item)
      const folder = path.relative(directory, file).split(path.sep)[0]
      if (!types.includes(folder)) {
        throw new Error(`манифест должен находиться в папке одного из типов: ${types.join(', ')}`)
      }
      const itemType = item.type === 'script' ? 'customization' : item.type
      if (itemType !== folder) {
        throw new Error(`type: ${item.type} не соответствует папке ${folder}`)
      }
      if (ids.has(item.id)) throw new Error(`повторяющийся id: ${item.id}`)
      ids.add(item.id)
      const { schemaVersion, logo: manifestLogo, ...data } = item
      const logo = await readLogo(path.dirname(file), item.id, assetsDirectory)
      items.push({ ...data, type: itemType, supportedVersions: data.supportedVersions ?? [], ...(logo ? { logo } : {}) })
    } catch (error) {
      throw new Error(`${path.relative(rootDir, file)}: ${error.message}`)
    }
  }
  return { schemaVersion: 1, items }
}

async function main() {
  const assetsDirectory = path.join(rootDir, 'public', 'catalog-assets')
  await fs.rm(assetsDirectory, { recursive: true, force: true })
  await fs.mkdir(assetsDirectory, { recursive: true })
  const catalog = await buildCatalog(undefined, assetsDirectory)
  const output = path.join(rootDir, 'public', 'catalog.json')
  await fs.mkdir(path.dirname(output), { recursive: true })
  await fs.writeFile(output, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8')
  console.log(`Собрано объектов: ${catalog.items.length}. Файл: public/catalog.json`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(`Ошибка сборки каталога: ${error.message}`)
    process.exitCode = 1
  })
}
