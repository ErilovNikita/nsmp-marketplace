import type { IJsApi } from '@minitwiks/js-api'
import type { ItemType } from '../components/Item/types.ts'

export interface UserRepository {
  url: string
  type: ItemType
}

const CONTROLLER_MODULE_CODE = 'marketplace'

type ApiProvider = () => IJsApi

export interface ApplicationRelease {
  token: string
  version: string
  notes: string
}

export interface ApplicationParameters {
  githubToken?: string
}

function decodeErrorMessage(message: string): string {
  try {
    const decoded: unknown = JSON.parse(message)
    if (typeof decoded === 'string') return decoded
    if (Array.isArray(decoded) && decoded.length > 0 && decoded.every(value => typeof value === 'string')) {
      return decoded.join('\n')
    }
  } catch {
    // Ответ может быть обычным текстом, а не JSON.
  }
  return message
}

function normalizeError(error: unknown): Error {
  if (typeof error === 'object' && error !== null) {
    if ('responseText' in error && typeof error.responseText === 'string' && error.responseText) {
      return new Error(decodeErrorMessage(error.responseText))
    }
    if ('message' in error && typeof error.message === 'string') {
      return new Error(decodeErrorMessage(error.message))
    }
  }
  return new Error(decodeErrorMessage(String(error)))
}

/** Общий транспорт для вызовов контроллера marketplace. */
class NsmpTransport {
  constructor(private readonly getApi: ApiProvider) {}

  async call(method: string, ...params: Parameters<IJsApi['restCallModule']>[2][]): Promise<unknown> {
    try {
      return await this.getApi().restCallModule(CONTROLLER_MODULE_CODE, method, ...params)
    } catch (error: unknown) {
      throw normalizeError(error)
    }
  }
}

class NsmpRepositories {
  constructor(private readonly transport: NsmpTransport) {}

  private decode(response: unknown): UserRepository[] {
    let result = Array.isArray(response) ? response[0] : response
    if (typeof result === 'string') result = JSON.parse(result)
    if (typeof result !== 'object' || result === null || !('repositories' in result)
      || !Array.isArray(result.repositories)
      || !result.repositories.every((row: unknown) => typeof row === 'object' && row !== null
        && 'url' in row && typeof row.url === 'string' && 'type' in row
        && typeof row.type === 'string')) {
      throw new Error('Некорректный ответ получения пользовательских репозиториев')
    }
    return (result.repositories as UserRepository[]).map(row => ({ url: row.url, type: row.type }))
  }

  async list(): Promise<UserRepository[]> {
    return this.decode(await this.transport.call('getUserRepositories'))
  }

  async save(repositories: UserRepository[]): Promise<UserRepository[]> {
    return this.decode(await this.transport.call('saveUserRepositories', JSON.stringify(repositories)))
  }
}

class NsmpModules {
  constructor(private readonly transport: NsmpTransport) {}

  async exists(codes: string[]): Promise<boolean> {
    return await this.transport.call('checkModule', codes) as boolean
  }
}

class NsmpThemes {
  constructor(private readonly transport: NsmpTransport) {}

  async exists(code: string): Promise<boolean> {
    return await this.transport.call('checkTheme', code) as boolean
  }
}

class NsmpApplications {
  constructor(private readonly transport: NsmpTransport) {}

  async installedVersions(codes: string[]): Promise<Record<string, string | null>> {
    const response = await this.transport.call('getInstalledApplicationVersions', codes)
    const result = Array.isArray(response) ? response[0] : response
    if (typeof result !== 'object' || result === null || Array.isArray(result)
      || !Object.values(result).every(value => value === null || typeof value === 'string')) {
      throw new Error('Некорректный ответ получения установленных версий')
    }
    return result as Record<string, string | null>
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

class NsmpInstallation {
  constructor(
    private readonly transport: NsmpTransport,
    private readonly getApi: ApiProvider,
  ) {}

  isEmbedded(): boolean {
    try {
      const subjectUuid = this.getApi().extractSubjectUuid()
      return subjectUuid !== undefined && subjectUuid !== null
    } catch {
      return false
    }
  }

  async getVersion(): Promise<string> {
    const response = await this.transport.call('getInstallationVersion')
    const version = Array.isArray(response) ? response[0] : response
    if (typeof version !== 'string') {
      throw new Error('Некорректная версия инсталляции')
    }
    return version
  }
}

class NsmpVersions {
  isSupported(version: string, supportedVersions: string[] = []): boolean {
    if (supportedVersions.length === 0) return false

    const baseVersion = version.trim().match(/^(\d+)\.(\d+)(?:\.\d+)*$/)
    if (!baseVersion) return false

    return supportedVersions.some(supported => {
      const match = supported.trim().match(/^(\d+)\.(\d+)$/)
      return match !== null
        && Number(match[1]) === Number(baseVersion[1])
        && Number(match[2]) === Number(baseVersion[2])
    })
  }
}

/** Коннектор с отдельными сервисами для каждой области NSMP. */
export class NsmpConnector {
  readonly repositories: NsmpRepositories
  readonly modules: NsmpModules
  readonly themes: NsmpThemes
  readonly applications: NsmpApplications
  readonly installation: NsmpInstallation
  readonly versions: NsmpVersions

  // API разрешается при обращении, после инициализации окружения приложения.
  constructor(getApi: ApiProvider = () => jsApi) {
    const transport = new NsmpTransport(getApi)
    this.repositories = new NsmpRepositories(transport)
    this.modules = new NsmpModules(transport)
    this.themes = new NsmpThemes(transport)
    this.applications = new NsmpApplications(transport)
    this.installation = new NsmpInstallation(transport, getApi)
    this.versions = new NsmpVersions()
  }
}

export const nsmp = new NsmpConnector()
