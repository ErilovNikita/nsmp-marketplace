#!/usr/bin/env node

import fs from 'node:fs/promises'
import MarkdownIt from 'markdown-it'

const root = new URL('../', import.meta.url)
const output = new URL('dist/readme/', root)
const repository = 'https://github.com/ErilovNikita/nsmp-marketplace/blob/main/'
const markdown = new MarkdownIt({ html: true, linkify: true })

// Repository links should still work from the published README subdirectory.
markdown.core.ruler.after('inline', 'repository-links', state => {
  for (const token of state.tokens) {
    for (const child of token.children ?? []) {
      if (child.type !== 'link_open') continue
      const href = child.attrGet('href')
      if (href && !/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(href)) {
        child.attrSet('href', new URL(href, repository).href)
      }
    }
  }
})

const content = markdown.render(await fs.readFile(new URL('README.md', root), 'utf8'))
await fs.mkdir(output, { recursive: true })
await fs.cp(new URL('docs/', root), new URL('docs/', output), { recursive: true })
await fs.writeFile(new URL('index.html', output), `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>README — NSMP Marketplace</title>
  <style>
    :root { color-scheme: light dark; }
    body { max-width: 900px; margin: auto; padding: 32px 24px; font: 16px/1.6 system-ui, sans-serif; }
    a { color: light-dark(#0969da, #58a6ff); }
    img { max-width: 100%; height: auto; }
    table { border-collapse: collapse; display: block; overflow-x: auto; }
    th, td { border: 1px solid #8886; padding: 8px 14px; }
    pre { overflow-x: auto; padding: 16px; background: #8882; }
    code { background: #8882; padding: 2px 4px; border-radius: 4px; }
    pre code { background: none; padding: 0; }
    blockquote { margin-left: 0; padding-left: 16px; border-left: 4px solid #8886; }
    h1, h2 { border-bottom: 1px solid #8886; padding-bottom: 8px; }
  </style>
</head>
<body>
  <nav><a href="../">Открыть Marketplace</a></nav>
  <main>${content}</main>
</body>
</html>
`)
await fs.writeFile(new URL('dist/.nojekyll', root), '')
console.log('GitHub Pages: приложение — /, README — /readme/')
