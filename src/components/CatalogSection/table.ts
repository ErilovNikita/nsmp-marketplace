import type { TableColumn, TableRecord } from '@minitwiks/nsmp-vue-components'
import { ItemType } from '@/components/Item/enums'
import type { ItemProps } from '@/components/Item/types'
import { getItemCompatibility } from '@/components/Item/compatibility'
import { getItemStatus } from '@/components/Item/status'

interface TableOptions {
  showInstallation: boolean
  showUpdates: boolean
}

const textCollator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' })

export function createTableColumns({ showInstallation, showUpdates }: TableOptions): TableColumn[] {
  const columns: TableColumn[] = [
    { title: '', key: 'icon', width: 56, resizable: false },
    { title: 'Название', dataIndex: 'name', key: 'name' },
    { title: 'Тип', dataIndex: 'type', key: 'type' },
    { title: 'Описание', dataIndex: 'summary', key: 'summary' },
    { title: 'Автор', dataIndex: 'author', key: 'author' },
  ]

  if (showInstallation) {
    columns.push(
      { title: 'Совместимость', dataIndex: 'compatibility', key: 'compatibility' },
      { title: 'Статус', dataIndex: 'status', key: 'status' },
    )
  }
  if (showUpdates) columns.push({ title: 'Обновление', dataIndex: 'update', key: 'update' })

  return columns.map(withTextSorting)
}

function withTextSorting(column: TableColumn): TableColumn {
  const key = column.dataIndex
  if (typeof key !== 'string' && typeof key !== 'number') return column

  return {
    ...column,
    showSorterTooltip: false,
    sorter: (left: TableRecord, right: TableRecord) => textCollator.compare(
      String(left[key] ?? ''),
      String(right[key] ?? ''),
    ),
  }
}

export function toTableRow(entry: ItemProps) {
  const { item, state } = entry
  const compatibility = item.type === ItemType.Development ? undefined : getItemCompatibility(entry)
  const canShowStatus = item.type !== ItemType.ScriptCustomization
  const update = getUpdateCell(entry)

  return {
    id: item.id,
    name: item.name,
    isStore: item.isStore,
    logo: item.metadata.logo,
    iconType: item.type ?? ItemType.Development,
    type: item.type ?? '—',
    summary: item.metadata.summary ?? '—',
    author: item.metadata.author ?? '—',
    version: item.metadata.version ?? '—',
    compatibility: compatibility?.label ?? '—',
    compatibilityTone: compatibility?.tone,
    status: canShowStatus ? (state.installed ? 'Установлено' : 'Не установлено') : '—',
    statusTone: canShowStatus ? (state.installed ? 'success' : 'neutral') : undefined,
    update: update.label,
    updateTone: update.tone,
    updateError: item.type === ItemType.Application ? state.updateError : undefined,
  }
}

function getUpdateCell({ item, state }: ItemProps): { label: string; tone?: string } {
  if (item.type !== ItemType.Application || !state.installed) return { label: '—' }
  if (state.updateAvailable) return { label: getItemStatus(state), tone: 'warning' }
  if (state.updateChecked) return { label: getItemStatus(state), tone: 'success' }
  return { label: 'Не удалось проверить', tone: 'neutral' }
}
