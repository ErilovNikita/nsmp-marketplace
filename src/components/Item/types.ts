export interface ItemProps {
    name: string;
    logo?: string;
    id: string;
    summary?: string;
    description?: string;
    modules?: string[];
    author?: string;
    repository?: string;
    license?: string;
    version?: string;
    supportedVersions?: string[];
    supported: boolean;
    type?: ItemType;
    tags?: ItemTag[];
    features?: string[];
    url?: string;
    installType?: ItemInstallType;
    installManual?: string;
    installed?: boolean;
    update?: boolean;
}

export enum ItemType {
    Application = "Встроенное приложение",
    Module = "Модуль",
    ScriptCustomization = "Скрипт кастомизации",
    Theme = "Тема",
    Development = "Разработка"
}

export enum ItemTag {
    Integration = "Интеграция",
    Analytics = "Аналитика",
    Automation = "Автоматизация",
    Security = "Безопасность",
    Infrastructure = "Инфраструктура",
    Interface = "Интерфейс",
    Development = "Разработка",
}

export enum ItemInstallType {
    Manual = "Ручная установка",
    Auto = "Автоматическая установка"
}
