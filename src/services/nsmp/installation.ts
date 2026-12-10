import type { NsmpTransport } from './transport.ts'
import type { ApiProvider } from './types.ts'

export class NsmpInstallation {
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
