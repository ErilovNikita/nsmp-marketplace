import type { ItemProps } from '../Item'
import type { ItemType } from '../Item/types'

export interface CatalogSectionProps {
  items: ItemProps[]
  loading: boolean
  error: string
  emptyMessage: string
  filterTypes?: ItemType[]
  showTypeFilter?: boolean
  showInstallationColumns?: boolean
  showUpdateStatus?: boolean
  showUserRepositories?: boolean
  available?: boolean
  unavailableMessage?: string
}

export interface CatalogSectionEmits {
  retry: []
}
