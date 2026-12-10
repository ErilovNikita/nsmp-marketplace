import type { IJsApi } from '@minitwiks/js-api'
import type { ApiProvider } from './types.ts'

const CONTROLLER_MODULE_CODE = 'marketplace'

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
export class NsmpTransport {
  constructor(private readonly getApi: ApiProvider) {}

  async call(method: string, ...params: Parameters<IJsApi['restCallModule']>[2][]): Promise<unknown> {
    try {
      return await this.getApi().restCallModule(CONTROLLER_MODULE_CODE, method, ...params)
    } catch (error: unknown) {
      throw normalizeError(error)
    }
  }
}
