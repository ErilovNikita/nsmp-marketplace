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

  async save(repositories: UserRepository[]): Promise<UserRepository[]> {
    return this.decode(await this.transport.call('saveUserRepositories', JSON.stringify(repositories)))
  }
}
