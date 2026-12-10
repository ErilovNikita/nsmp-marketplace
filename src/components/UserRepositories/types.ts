import type { UserRepository } from '@/utils/nsmp'

export interface Repository extends UserRepository {
  id: string
  saved?: boolean
}
