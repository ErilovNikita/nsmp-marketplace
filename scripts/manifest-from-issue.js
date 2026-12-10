#!/usr/bin/env node

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse, stringify } from 'yaml'
import { validateManifest, buildCatalog } from './build-catalog.js'

const rootDir = fileURLToPath(new URL('../', import.meta.url))
const defaultRepository = 'ErilovNikita/nsmp-marketplace'
const templateUrl = new URL('../.github/ISSUE_TEMPLATE/module-request.yml', import.meta.url)
const template = parse(await fs.readFile(templateUrl, 'utf8'))
const fields = template.body.filter(field => field.id)
const labels = new Map(fields.map(field => [field.attributes.label, field]))

export function manifestFromIssue(body) {
  const answers = new Map()
  let current
  let fence

  for (const line of body.replace(/\r\n/g, '\n').split('\n')) {
    const marker = line.match(/^\s{0,3}(`{3,}|~{3,})/)
    if (marker) {
      if (!fence) {
        fence = marker[1]
      } else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) {
        fence = undefined
      }
    }

    const heading = !fence && line.match(/^### (.+?)\s*$/)
    if (heading && labels.has(heading[1])) {
      current = labels.get(heading[1]).id
      if (answers.has(current)) {
        throw new Error(`Повторяющееся поле: ${heading[1]}`)
      }

      answers.set(current, [])
    } else if (current) {
      answers.get(current).push(line)
    }
  }

  const values = Object.fromEntries(
    [...answers].map(([key, lines]) => {
      const value = lines.join('\n').trim()
      return [key, value === '_No response_' ? '' : value]
    }),
  )

  for (const field of fields) {
    if (field.validations?.required && !values[field.id]) {
      throw new Error(`Заполните поле «${field.attributes.label}» в issue`)
    }
  }

  const list = id => (values[id] || '')
    .split('\n')
    .map(line => line.trim().replace(/^(?:[-*+] |\d+[.)] )/, ''))
    .filter(Boolean)

  const manifest = {
    schemaVersion: 1,
    isStore: true,
    id: values['package-id'],
    name: values['package-name'],
    type: values['package-type'],
  }

  for (const key of ['summary', 'description', 'author', 'repository', 'docs', 'license']) {
    if (values[key]) {
      manifest[key] = values[key]
    }
  }

  const listFields = [
    ['supported-versions', 'supportedVersions'],
    ['modules', 'modules'],
    ['features', 'features'],
  ]

  for (const [id, key] of listFields) {
    const items = list(id)
    if (items.length) {
      manifest[key] = items
    }
  }

  if (values.tags) {
    manifest.tags = values.tags
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean)
  }

  manifest.installation = {
    mode: values['installation-mode'],
    ...(values['installation-url'] ? { url: values['installation-url'] } : {}),
    instructions: values['installation-instructions'],
  }

  validateManifest(manifest)

  if (manifest.supportedVersions?.some(version => !/^\d+\.\d+$/.test(version))) {
    throw new Error('Версии NSMP указываются по одной на строку в формате major.minor, например 4.21')
  }

  if (
    manifest.installation.mode === 'auto'
    && !['customization', 'script'].includes(manifest.type)
    && (
      manifest.type !== 'application'
      || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(manifest.repository)
    )
  ) {
    throw new Error('Автоустановка требует customization с installation.url либо application с repository вида https://github.com/owner/repo')
  }

  return manifest
}

export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log('Использование: node scripts/manifest-from-issue.js <номер issue> [owner/repo]')
    return
  }

  const [number, repository = defaultRepository] = args
  if (
    args.length > 2
    || !/^[1-9]\d*$/.test(number || '')
    || !/^[\w.-]+\/[\w.-]+$/.test(repository)
  ) {
    throw new Error('Использование: node scripts/manifest-from-issue.js <номер issue> [owner/repo]')
  }

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN
  const response = await fetch(`https://api.github.com/repos/${repository}/issues/${number}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'nsmp-marketplace',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok) {
    throw new Error(
      `Не удалось получить issue: HTTP ${response.status}. `
      + 'Проверьте номер, репозиторий и доступ; при необходимости задайте GITHUB_TOKEN.',
    )
  }

  const issue = await response.json()
  if (issue.pull_request) {
    throw new Error('Указанный номер относится к Pull Request, а не issue')
  }
  if (typeof issue.body !== 'string' || !issue.body.trim()) {
    throw new Error('Issue не содержит заполненной формы')
  }

  const manifest = manifestFromIssue(issue.body)
  const catalogDir = path.join(rootDir, 'catalog')
  const catalog = await buildCatalog(catalogDir)
  if (catalog.items.some(item => item.id === manifest.id)) {
    throw new Error(`Пакет с id «${manifest.id}» уже есть в каталоге`)
  }

  const output = path.join(catalogDir, manifest.type, manifest.id, 'manifest.yaml')
  await fs.mkdir(path.dirname(output))
  await fs.writeFile(output, stringify(manifest, { lineWidth: 0 }), {
    encoding: 'utf8',
    flag: 'wx',
  })

  console.log(`Манифест создан: ${path.relative(rootDir, output)}`)
  console.log(
    'Проверьте текст и установку. '
    + 'Если в issue есть логотип, сохраните его рядом как logo.png или logo.svg. '
    + 'Затем выполните npm run build:catalog.',
  )
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(`Ошибка создания манифеста: ${error.message}`)
    process.exitCode = 1
  })
}
