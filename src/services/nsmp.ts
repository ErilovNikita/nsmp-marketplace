const CONTROLLER_MODULE_CODE = "marketplace"

export const checkBuildinLocation = (): boolean => {
    try {
        return jsApi.extractSubjectUuid() !== undefined && jsApi.extractSubjectUuid() !== null
    } catch (error) {
        return false
    }
}

export const getInstallationVersion = async (): Promise<string> => {
    try {
        const response = await jsApi.restCallModule(
            CONTROLLER_MODULE_CODE,
            "getInstallationVersion"
        )

        const version = Array.isArray(response) ? response[0] : response
        if (typeof version !== 'string') {
            throw new Error('Некорректная версия инсталляции')
        }
        return version
    } catch (error: any) {
        throw new Error(error.responseText || error.message)
    }
}

export const checkSupportedVersion = (version: string, supportedVersions: string[] = []): boolean => {
    if (supportedVersions.length === 0) return false

    const baseVersion = version.trim().match(/^(\d+)\.(\d+)(?:\.\d+)*$/)
    if (!baseVersion) return false

    return supportedVersions.some(supported => {
        const match = supported.trim().match(/^(\d+)\.(\d+)$/)
        return match !== null
            && Number(match[1]) === Number(baseVersion[1])
            && Number(match[2]) === Number(baseVersion[2])
    })
}

export const checkModule = async (code: string[]): Promise<boolean> => {
    try {
        const response = await jsApi.restCallModule(
            CONTROLLER_MODULE_CODE,
            "checkModule",
            code
        )

        return response as boolean
    } catch (error: any) {
        throw new Error(error.responseText || error.message)
    }
}

export const checkTheme = async (themeCode: string): Promise<boolean> => {
    try {
        const response = await jsApi.restCallModule(
            CONTROLLER_MODULE_CODE,
            "checkTheme",
            themeCode
        )

        return response as boolean
    } catch (error: any) {
        throw new Error(error.responseText || error.message)
    }
}
