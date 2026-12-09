import MarkdownIt from 'markdown-it'

// Raw HTML stays text; markdown-it also rejects unsafe link protocols.
const markdown = new MarkdownIt({ html: false, linkify: true, breaks: true })

export function renderMarkdown(source: string): string {
    return markdown.render(source)
}
