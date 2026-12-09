import type { GitHubRelease, GitHubVersionOptions } from './types'

/**
 * Получает теги опубликованных стабильных релизов публичного репозитория GitHub.
 * Запросы выполняются только с токеном, без анонимных повторов.
 * Черновики и prerelease-релизы не включаются в результат.
 *
 * @param options Владелец и имя публичного репозитория GitHub.
 * @returns Список тегов релизов в порядке ответа GitHub API.
 * @throws Если параметры пусты, API вернул ошибку или ответ имеет неверный формат.
 */
export const getGitHubReleaseTags = async ({
  owner,
  repo,
  token,
}: GitHubVersionOptions): Promise<string[]> => {
  if (!owner.trim() || !repo.trim()) {
    throw new Error('GitHub owner and repository must not be empty')
  }

  const headers: HeadersInit = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  const credential = token?.trim()
  if (!credential) throw new Error('Для проверки обновлений необходим токен GitHub')
  const redact = (message: string) => credential ? message.split(credential).join('[REDACTED]') : message
  headers.Authorization = `Bearer ${credential}`

  console.info('[Marketplace updates]', 'Формат токена для запроса GitHub', {
    repository: `${owner}/${repo}`,
    hasToken: !!credential,
    hasAuthorizationPrefix: /^(Bearer|token)\s/i.test(credential ?? ''),
    hasQuotes: /^["']|["']$/.test(credential ?? ''),
    hasWhitespace: /\s/.test(credential ?? ''),
    looksMasked: /[*•●]{3,}/.test(credential ?? ''),
    recognizedTokenFormat: /^(gh[pousr]_|github_pat_)/.test(credential ?? ''),
  })

  try {
    const url = new URL(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases`,
      'https://api.github.com',
    )
    url.searchParams.set('per_page', '100')

    const response = await fetch(url, { headers, cache: 'no-store', credentials: 'omit' })
    if (!response.ok) {
      let detail = ''
      try {
        const body: unknown = await response.json()
        if (typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string') {
          detail = redact(body.message)
        }
      } catch {
        // Не-JSON ответ не должен скрывать исходный HTTP-статус.
      }
      console.warn('[Marketplace updates]', 'GitHub отклонил запрос релизов', {
        repository: `${owner}/${repo}`,
        status: response.status,
        message: detail,
        requestId: response.headers.get('x-github-request-id'),
      })
      const status = `${response.status} ${response.statusText}`.trim()
      throw new Error(`${status}${detail ? `: ${detail}` : ''}`)
    }

    const data: unknown = await response.json()
    if (!Array.isArray(data)) throw new Error('response is not an array')

    return (data as GitHubRelease[])
      .filter(release => !release.draft && !release.prerelease && typeof release.tag_name === 'string')
      .map(release => release.tag_name as string)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Failed to get GitHub releases: ${redact(message)}`)
  }
}
