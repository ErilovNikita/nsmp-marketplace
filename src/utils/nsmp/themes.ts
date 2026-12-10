import type { NsmpTransport } from './transport.ts'

export class NsmpThemes {
  constructor(private readonly transport: NsmpTransport) {}

  async exists(code: string): Promise<boolean> {
    return await this.transport.call('checkTheme', code) as boolean
  }
}
