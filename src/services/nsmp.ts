const CONTROLLER_MODULE_CODE = "marketplace"

export const checkBuildinLocation = (): boolean => {
    try {
        return jsApi.extractSubjectUuid() !== undefined && jsApi.extractSubjectUuid() !== null
    } catch (error) {
        return false
    }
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