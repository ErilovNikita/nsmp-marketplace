import { ItemType, ItemTag, ItemInstallType } from './enums'
export { ItemType, ItemTag, ItemInstallType } from './enums'
import type { Component } from 'vue';
import { LockIcon, CodeIcon, CopyTemplateIcon, EditIcon, PrivacyIcon } from 'nsmp-icons/vue';

export interface Item {
    id: string;
    name: string;
    isStore: boolean;
    type?: ItemType;
    modules?: string[];
    metadata: ItemMetadata;
    compatibility: ItemCompatibility;
    installation: ItemInstallation;
}

export interface ItemMetadata {
    logo?: string;
    summary?: string;
    description?: string;
    author?: string;
    license?: string;
    version?: string;
    tags?: ItemTag[];
    features?: string[];
    links?: ItemLinks;
}

export interface ItemLinks {
    repository?: string;
    docs?: string;
    website?: string;
}

export interface ItemCompatibility {
    supportedVersions?: string[];
}

export interface ItemInstallation {
    type?: ItemInstallType;
    manual?: string;
    url?: string;
}

/** Состояние пакета в текущей инсталляции. */
export interface ItemState {
    supported: boolean;
    installed: boolean;
    updateAvailable: boolean;
    /** Версия успешно проверена через GitHub. */
    updateChecked?: boolean;
    updateError?: string;
}

export interface ItemProps {
    item: Item;
    state: ItemState;
}

export const iconsByType = {
    [ItemType.Application]: PrivacyIcon,
    [ItemType.Module]: LockIcon,
    [ItemType.ScriptCustomization]: EditIcon,
    [ItemType.Theme]: CopyTemplateIcon,
    [ItemType.Development]: CodeIcon,
} as const satisfies Record<ItemType, Component>;
