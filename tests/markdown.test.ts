import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { stringify } from 'yaml'
import { buildCatalog } from '../scripts/build-catalog.js'
import { renderMarkdown } from '../src/utils/markdown/index.ts'

test('renders formatting, lists, tables, links and code', () => {
    const html = renderMarkdown('# Заголовок\n\n**Важно** и `npm install`\n\n- Возможность\n\n[Документация](https://example.com)\n\n```js\nconst x = "<tag>"\n```\n\n| Версия | Статус |\n| --- | --- |\n| 4.20 | Да |')
    for (const fragment of ['<h1>Заголовок</h1>', '<strong>Важно</strong>', '<code>npm install</code>', '<ul>', 'href="https://example.com"', '<pre><code class="language-js">', '&lt;tag&gt;', '<table>']) {
        assert.ok(html.includes(fragment), fragment)
    }
})

test('does not execute raw HTML or unsafe Markdown links', () => {
    const html = renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[Открыть](javascript:alert(1))\n\n![Изображение](javascript:alert(1))')
    assert.ok(!html.includes('<script>'))
    assert.ok(!html.includes('<img'))
    assert.ok(!html.includes('href="javascript:'))
    assert.ok(html.includes('&lt;script&gt;'))
})

test('preserves multiline Markdown from YAML through JSON for all three fields', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'catalog-markdown-'))
    try {
        const folder = path.join(directory, 'development', 'markdown-example')
        await mkdir(folder, { recursive: true })
        const description = '## Описание\n\n**Пакет** с `кодом`.\n\n```js\nconst value = "test"\n```\n'
        const instructions = '1. Установите пакет.\n2. Выполните:\n\n```sh\nnpm install example\n```\n'
        const docs = 'https://example.com/docs'
        const features = ['**Быстрая** настройка', 'Пример:\n\n```js\nsetup()\n```\n']
        await writeFile(path.join(folder, 'manifest.yaml'), stringify({ schemaVersion: 1, id: 'markdown-example', name: 'Markdown', type: 'development', docs, description, features, installation: { mode: 'manual', instructions } }))
        const catalog = JSON.parse(JSON.stringify(await buildCatalog(directory)))
        const item = catalog.items[0]
        assert.equal(item.docs, docs)
        assert.equal(item.description, description)
        assert.equal(item.installation.instructions, instructions)
        assert.deepEqual(item.features, features)
        assert.ok(renderMarkdown(item.description).includes('<h2>Описание</h2>'))
        assert.ok(renderMarkdown(item.installation.instructions).includes('<ol>'))
        assert.ok(renderMarkdown(item.features[1]).includes('<pre><code'))
    } finally {
        await rm(directory, { recursive: true, force: true })
    }
})
