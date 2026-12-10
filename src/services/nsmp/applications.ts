import type { NsmpTransport } from './transport.ts'
import type { ApplicationRelease, ApplicationParameters } from './types.ts'

export class NsmpApplications {
  constructor(private readonly transport: NsmpTransport) {}

  async installedVersions(codes: string[]): Promise<Record<string, string | null>> {
    const response = await this.transport.call('getInstalledApplicationVersions', codes)
    let result = Array.isArray(response) ? response[0] : response
    console.info('[Marketplace updates]', 'Формат ответа getInstalledApplicationVersions', {
      wrappedInArray: Array.isArray(response),
      resultType: result === null ? 'null' : typeof result,
    })
    if (typeof result === 'string') result = JSON.parse(result)
    if (typeof result !== 'object' || result === null || Array.isArray(result)
      || !Object.values(result).every(value => value === null || typeof value === 'string')) {
      throw new Error('Некорректный ответ получения установленных версий')
    }
    return result as Record<string, string | null>
  }

  async releaseTags(repository: string, token: string): Promise<string[]> {
    if (!token.trim()) throw new Error('Для проверки обновлений необходим токен GitHub')
    const response = await this.transport.call('getApplicationReleaseTags', repository, token.trim())
    // execmf может вернуть и готовый список тегов, и список внутри обёртки ответа.
    // Нельзя безусловно брать response[0]: первый тег не является JSON-документом.
    let result: unknown = response
    if (Array.isArray(result) && result.length === 1) {
      const first: unknown = result[0]
      if (Array.isArray(first) || (typeof first === 'string' && first.trimStart().startsWith('['))) {
        result = first
      }
    }
    console.info('[Marketplace updates]', 'Формат ответа getApplicationReleaseTags', {
      responseType: Array.isArray(response) ? 'array' : typeof response,
      resultType: Array.isArray(result) ? 'array' : typeof result,
    })
    if (typeof result === 'string') {
      try {
        result = JSON.parse(result)
      } catch {
        throw new Error('Некорректный JSON в ответе получения релизов GitHub')
      }
    }
    if (!Array.isArray(result) || !result.every(tag => typeof tag === 'string')) {
      throw new Error('Некорректный ответ получения релизов GitHub')
    }
    console.info('[Marketplace updates]', 'Получены теги релизов GitHub', { repository, tags: result })
    return result
  }

  async exists(code: string): Promise<boolean> {
    const response = await this.transport.call('checkEmbeddedApplication', code)
    const result = Array.isArray(response) ? response[0] : response
    if (typeof result !== 'boolean') throw new Error('Некорректный ответ проверки наличия встроенного приложения')
    return result
  }

  async latestRelease(repository: string): Promise<ApplicationRelease> {
    const response = await this.transport.call('getLatestApplicationRelease', repository)
    const result = Array.isArray(response) ? response[0] : response
    assertReleaseAvailable(result)
    if (typeof result !== 'object' || result === null
      || !('token' in result) || typeof result.token !== 'string' || !result.token
      || !('version' in result) || typeof result.version !== 'string'
      || !('notes' in result) || typeof result.notes !== 'string') {
      throw new Error('Некорректный ответ получения релиза приложения')
    }
    return { token: result.token, version: result.version, notes: result.notes }
  }

  async install(repository: string, code: string, title: string, releaseToken?: string): Promise<{ version?: string }> {
    const params = releaseToken === undefined ? [repository, code, title] : [repository, code, title, releaseToken]
    const response = await this.transport.call('installEmbeddedApplication', ...params)
    const result = Array.isArray(response) ? response[0] : response
    assertReleaseAvailable(result)
    // Старый контроллер не возвращает версию: установку всё равно считаем успешной.
    const version = typeof result === 'object' && result !== null && 'version' in result
      && typeof result.version === 'string' ? result.version.trim() : undefined
    return { version: version || undefined }
  }

  async getParameters(): Promise<ApplicationParameters> {
    const data = await jsApi.contents.getParameters()
    return data as ApplicationParameters
  }
}

function assertReleaseAvailable(result: unknown): void {
  if (typeof result === 'object' && result !== null && 'error' in result
    && typeof result.error === 'object' && result.error !== null
    && 'code' in result.error && result.error.code === 'NO_PUBLISHED_RELEASE') {
    throw new Error('Опубликованные релизы приложения не обнаружены.')
  }
}
