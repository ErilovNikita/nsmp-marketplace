import type { UserRepository } from '../../services/nsmp'

export function prepareRepositories(rows: UserRepository[]): UserRepository[] {
  const repositories: UserRepository[] = []
  const seen = new Set<string>()
  for (const [index, row] of rows.entries()) {
    let url: URL
    try {
      url = new URL(row.url.trim())
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname
        || url.username || url.password || url.search || url.hash
        || !/^\/(?:[a-z\d_.-]+\/)+[a-z\d_.-]+\/?$/i.test(url.pathname)) {
        throw new Error('invalid')
      }
    } catch {
      throw new Error(`Строка ${index + 1}: укажите HTTP(S) ссылку на репозиторий GitHub или GitLab, например https://gitlab.example.com/group/project.`)
    }
    const path = url.pathname.replace(/\/$/, '').replace(/\.git$/i, '')
    if (path.split('/').slice(1).some(segment => !segment || segment === '.' || segment === '..')) {
      throw new Error(`Строка ${index + 1}: некорректный путь репозитория.`)
    }
    const normalized = `${url.origin}${path}`
    if (seen.has(normalized.toLowerCase())) {
      throw new Error(`Строка ${index + 1}: этот репозиторий уже добавлен.`)
    }
    seen.add(normalized.toLowerCase())
    repositories.push({ url: normalized, type: row.type })
  }
  return repositories
}
