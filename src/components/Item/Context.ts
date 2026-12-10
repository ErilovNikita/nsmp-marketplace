import { computed, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { openNotification } from '@minitwiks/nsmp-vue-components/utils'
import type { ItemProps } from './types'
import { getItemCompatibility } from './compatibility'
import { getItemStatus } from './status'
import { ItemType, ItemInstallType, iconsByType } from './types'
import { nsmp } from '../../services/nsmp'
import type { ApplicationRelease } from '../../services/nsmp'

export function useItemDetailsContext(props: Readonly<ItemProps>, open: Ref<boolean>) {
    const detailsElement = ref<HTMLElement>()
    const showInstallationState = !import.meta.env.DEV && nsmp.installation.isEmbedded()

    watch([open, detailsElement], ([isOpen, element], _, onCleanup) => {
        if (!isOpen || !element) return
        const dialog = element.closest<HTMLElement>('.ant-modal')
        const app = document.getElementById('app')
        if (!dialog || !app) return

        const previousMinHeight = app.style.minHeight
        const updateHeight = () => {
            const top = parseFloat(getComputedStyle(dialog).top) || 0
            app.style.minHeight = `${Math.ceil(top + dialog.offsetHeight)}px`
        }
        const observer = new ResizeObserver(updateHeight)
        observer.observe(dialog)
        updateHeight()

        onCleanup(() => {
            observer.disconnect()
            app.style.minHeight = previousMinHeight
        })
    }, { flush: 'post' })

    const compatibility = computed(() => getItemCompatibility(props))
    const metadata = computed(() => {
        const { item, state } = props
        return {
            id: item.id,
            type: item.type,
            author: item.metadata.author,
            version: item.metadata.version,
            license: item.metadata.license,
            supportedVersions: item.compatibility.supportedVersions?.join(', '),
            compatibility: !showInstallationState || item.type === ItemType.Development
                ? undefined
                : compatibility.value.label,
            status: showInstallationState && state.installed ? getItemStatus(state) : undefined,
            tags: item.metadata.tags?.join(', '),
            installType: item.type === ItemType.Development ? undefined : item.installation.type,
        }
    })
    const itemIcon = computed(() => iconsByType[props.item.type ?? ItemType.Development])
    const fields: [string, keyof typeof metadata.value][] = [
        ['Идентификатор', 'id'],
        ['Тип', 'type'],
        ['Автор', 'author'],
        ['Версия', 'version'],
        ['Лицензия', 'license'],
        ['Поддерживаемые версии NSMP', 'supportedVersions'],
        ['Совместимость', 'compatibility'],
        ['Состояние', 'status'],
        ['Категории', 'tags'],
        ['Способ установки', 'installType'],
    ]
    const primaryKeys = new Set(['id', 'author', 'version', 'license', 'compatibility', 'status', 'supportedVersions', 'installType'])
    const visibleFields = computed(() => fields.filter(([, key]) => metadata.value[key]))
    const primaryFields = computed(() => visibleFields.value.filter(([, key]) => primaryKeys.has(key)))

    function externalUrl(value?: string) {
        if (!value) return undefined
        try {
            const url = new URL(value)
            return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
        } catch {
            return undefined
        }
    }
    const repositoryUrl = computed(() => externalUrl(props.item.metadata.links?.repository))
    const docsUrl = computed(() => externalUrl(props.item.metadata.links?.docs))
    const packageUrl = computed(() => externalUrl(props.item.metadata.links?.website))
    const installationUrl = computed(() => externalUrl(props.item.installation.url))
    const isScriptInstallation = computed(() => props.item.type === ItemType.ScriptCustomization)
    const installing = ref(false)
    const releaseOpen = ref(false)
    const releaseLoading = ref(false)
    const release = ref<ApplicationRelease>()
    const releaseError = ref('')
    const installError = ref('')
    const hasAutoInstallation = computed(() => (props.item.type === ItemType.Application || isScriptInstallation.value) && props.item.installation.type === ItemInstallType.Auto)
    const canInstall = computed(() => hasAutoInstallation.value && (isScriptInstallation.value
        ? !!installationUrl.value
        : !import.meta.env.DEV && nsmp.installation.isEmbedded() && !!repositoryUrl.value))
    watch(() => props.item.id, () => {
        installError.value = ''
        releaseOpen.value = false
        release.value = undefined
    })
    watch(open, value => { if (!value) releaseOpen.value = false })

    async function requestInstallation() {
        if (isScriptInstallation.value) {
            if (canInstall.value && installationUrl.value) window.open(installationUrl.value, '_blank', 'noopener,noreferrer')
            return
        }
        if (!props.state.installed) return installApplication()
        if (installing.value || releaseLoading.value || !canInstall.value || !repositoryUrl.value) return
        const item = props.item
        releaseOpen.value = true
        releaseLoading.value = true
        release.value = undefined
        releaseError.value = ''
        try {
            const result = await nsmp.applications.latestRelease(repositoryUrl.value)
            if (props.item === item) release.value = result
        } catch (cause) {
            if (props.item === item) releaseError.value = cause instanceof Error ? cause.message : String(cause)
        } finally {
            releaseLoading.value = false
        }
    }

    async function confirmUpdate() {
        if (!releaseOpen.value || !release.value || releaseLoading.value) return
        await installApplication(release.value.token)
    }

    async function installApplication(releaseToken?: string) {
        if (installing.value || !canInstall.value || !repositoryUrl.value) return
        installing.value = true
        installError.value = ''
        // Сохраняем ссылку на состояние: пользователь может открыть другую запись во время запроса.
        const { item, state } = props
        const wasInstalled = state.installed
        try {
            const { version } = await nsmp.applications.install(repositoryUrl.value, item.id, item.name, releaseToken)
            state.installed = true
            state.updateAvailable = false
            if (props.item === item) releaseOpen.value = false
            openNotification({
                title: wasInstalled ? 'Приложение обновлено' : 'Приложение установлено',
                description: wasInstalled
                    ? `Приложение «${item.name}» успешно обновлено${version ? ` до версии ${version}` : ''}.`
                    : `Приложение «${item.name}»${version ? ` версии ${version}` : ''} успешно установлено.`,
                type: 'success',
            })
        } catch (cause) {
            const message = cause instanceof Error ? cause.message : String(cause)
            if (props.item.id === item.id) installError.value = message
            if (props.item === item && releaseToken) releaseError.value = message
            openNotification({ title: 'Не удалось установить приложение', description: message, type: 'error' })
        } finally {
            installing.value = false
        }
    }

    return {
        detailsElement,
        metadata,
        compatibility,
        itemIcon,
        primaryFields,
        repositoryUrl,
        docsUrl,
        packageUrl,
        installing,
        hasAutoInstallation,
        isScriptInstallation,
        canInstall,
        releaseOpen,
        releaseLoading,
        release,
        releaseError,
        requestInstallation,
        confirmUpdate,
    }
}
