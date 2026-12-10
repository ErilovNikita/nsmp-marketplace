import type { NsmpTransport } from './transport.ts'

export class NsmpModules {
  constructor(private readonly transport: NsmpTransport) {}

  async exists(codes: string[]): Promise<boolean> {
    return await this.transport.call('checkModule', codes) as boolean
  }
}
