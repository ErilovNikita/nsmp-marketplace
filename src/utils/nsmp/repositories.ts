import { parseDocument } from 'yaml'
import { ItemType } from '../../components/Item/enums.ts'
import type { NsmpTransport } from './transport.ts'
import type { UserRepository } from './types.ts'

export class NsmpRepositories {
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

  async manifests(githubToken: string): Promise<{
    manifests: (UserRepository & { manifest: string })[]
    notifications: { url: string; type: 'error'; code: string; message: string }[]
  }> {
    const token = githubToken.trim()
    if (!token) throw new Error('Для получения manifest.yaml необходим токен GitHub')
    const response = await this.transport.call('getUserRepositoryManifests', token)
    let result = Array.isArray(response) ? response[0] : response
    if (typeof result === 'string') result = JSON.parse(result)
    if (!result || !Array.isArray(result.manifests) || !Array.isArray(result.notifications)
      || !result.manifests.every((row: any) => row && typeof row.url === 'string'
        && typeof row.type === 'string' && typeof row.manifest === 'string')
      || !result.notifications.every((row: any) => row && typeof row.url === 'string'
        && row.type === 'error' && typeof row.code === 'string' && typeof row.message === 'string')) {
      throw new Error('Некорректный ответ получения манифестов пользовательских репозиториев')
    }
    return result
  }

  async manifestType(url: string, githubToken: string): Promise<ItemType> {
    const token = githubToken.trim()
    if (!token) throw new Error('Для получения manifest.yaml необходим токен GitHub')
    try {
      const response = await this.transport.call('getRepositoryManifest', url, token)
      let result = Array.isArray(response) ? response[0] : response
      if (typeof result === 'string') result = JSON.parse(result)
      const document = parseDocument(result?.manifest)
      if (document.errors.length) throw new Error('Некорректный YAML в manifest.yaml')
      const types: Record<string, ItemType> = {
        application: ItemType.Application, module: ItemType.Module,
        customization: ItemType.ScriptCustomization, theme: ItemType.Theme,
        development: ItemType.Development,
      }
      const type = document.get('type')
      if (typeof type !== 'string' || !Object.hasOwn(types, type)) {
        throw new Error('В manifest.yaml отсутствует поддерживаемый type')
      }
      return types[type]!
    } catch (cause) {
      throw new Error(`${url}: ${cause instanceof Error ? cause.message.split(token).join('[REDACTED]') : 'Не удалось прочитать manifest.yaml'}`)
    }
  }

  async save(repositories: UserRepository[], githubToken: string): Promise<UserRepository[]> {
    const verified: UserRepository[] = []
    for (const repository of repositories) {
      verified.push({ url: repository.url, type: await this.manifestType(repository.url, githubToken) })
    }
    return this.decode(await this.transport.call('saveUserRepositories', JSON.stringify(verified)))
  }
}
