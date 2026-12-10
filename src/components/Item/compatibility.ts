import type { ItemProps } from './types'

export function getItemCompatibility({ item, state }: ItemProps) {
    if (!item.compatibility.supportedVersions?.length) {
        return { label: 'Поддержка не подтверждена', tone: 'neutral' } as const
    }
    return state.supported
        ? { label: 'Совместимо', tone: 'success' } as const
        : { label: 'Несовместимо', tone: 'error' } as const
}
