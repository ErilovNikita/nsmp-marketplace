import type { IJsApi } from '@minitwiks/js-api'
import type { ItemType } from '../../components/Item/types.ts'

export type ApiProvider = () => IJsApi

export interface UserRepository {
  url: string
  type: ItemType
}

export interface ApplicationRelease {
  token: string
  version: string
  notes: string
}

export interface ApplicationParameters {
  githubToken?: string
}
