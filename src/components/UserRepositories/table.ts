import { ItemType } from '@/components/Item/types'

export const typeOptions = Object.values(ItemType).map(value => ({ value, label: value }))
export const columns = [
  { title: 'URL', key: 'url', width: '50%' },
  { title: 'Тип репозитория', key: 'type' },
  { title: 'Удалить', key: 'actions', width: 100 },
]
