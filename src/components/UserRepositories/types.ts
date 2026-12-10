import type { UserRepository } from '../../services/nsmp'

export interface Repository extends UserRepository {
  id: string
}
