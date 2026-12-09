import type { ItemState } from './types'

export function getItemStatus(state: ItemState): string {
    if (!state.installed) return 'Не установлено'
    if (state.updateAvailable) return 'Доступно обновление'
    return state.updateChecked ? 'Установлена свежая версия' : 'Установлено'
}
