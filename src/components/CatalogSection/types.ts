import type { ItemProps } from '@/components/Item'
import type { ItemType } from '@/components/Item/types'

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
  githubToken?: string
  available?: boolean
  unavailableMessage?: string
}

export interface CatalogSectionEmits {
  retry: []
}
