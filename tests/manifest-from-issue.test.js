import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { parse, stringify } from 'yaml'
import { manifestFromIssue } from '../scripts/manifest-from-issue.js'
import { buildCatalog } from '../scripts/build-catalog.js'

const template = parse(await fs.readFile(new URL('../.github/ISSUE_TEMPLATE/module-request.yml', import.meta.url), 'utf8'))
const answers = {
  'package-name': 'Тестовый пакет', 'package-id': 'test-package', 'package-type': 'module',
  summary: 'Краткое описание', description: '## Возможности\n\nТекст с **Markdown**.\n\n```md\n### Автор (author)\nПример\n```',
  features: '- Первая возможность\n- Вторая возможность', author: 'Автор', repository: 'https://github.com/example/package',
  'supported-versions': '4.10\n4.21', modules: 'testModule', tags: 'integration, automation',
  'installation-mode': 'manual', 'installation-instructions': '1. Установите модуль.\n2. Настройте его.',
}
const body = (overrides = {}) => template.body.filter(field => field.id).map(field => `### ${field.attributes.label}\n\n${({ ...answers, ...overrides })[field.id] || '_No response_'}`).join('\n\n')

test('сохраняет Markdown, версии строками и списки; пропускает пустые поля', async () => {
  const manifest = manifestFromIssue(body().replaceAll('\n', '\r\n'))
  assert.equal(manifest.description, answers.description)
  assert.deepEqual(manifest.supportedVersions, ['4.10', '4.21'])
  assert.deepEqual(manifest.tags, ['integration', 'automation'])
  assert.deepEqual(manifest.features, ['Первая возможность', 'Вторая возможность'])
  assert.equal(manifest.docs, undefined)
  assert.equal(manifest.logo, undefined)
  assert.deepEqual(parse(stringify(manifest)), manifest)
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'issue-manifest-'))
  try {
    await fs.mkdir(path.join(directory, 'module', manifest.id), { recursive: true })
    await fs.writeFile(path.join(directory, 'module', manifest.id, 'manifest.yaml'), stringify(manifest))
    const catalog = await buildCatalog(directory)
    assert.equal(catalog.items[0].id, manifest.id)
    assert.deepEqual(catalog.items[0].supportedVersions, ['4.10', '4.21'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})

test('отклоняет неполные формы и некорректные значения', () => {
  for (const overrides of [
    { 'package-name': '' }, { 'package-id': '../escape' }, { 'package-type': 'unknown' },
    { tags: 'unknown' }, { 'supported-versions': '4.21.7' }, { 'installation-mode': 'auto' },
    { 'package-type': 'application', 'installation-mode': 'auto', repository: 'https://example.com/package' },
  ]) assert.throws(() => manifestFromIssue(body(overrides)))
  assert.throws(() => manifestFromIssue('Обычный текст issue'))
  assert.throws(() => manifestFromIssue(`${body()}\n\n### Автор (author)\n\nДругой автор`), /Повторяющееся/)
})

test('поддерживает автоматическую установку встроенного приложения', () => {
  const manifest = manifestFromIssue(body({ 'package-type': 'application', 'installation-mode': 'auto' }))
  assert.equal(manifest.installation.mode, 'auto')
})
