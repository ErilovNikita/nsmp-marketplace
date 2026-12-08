const CONTROLLER_MODULE_CODE = "marketplace"

export const checkBuildinLocation = (): boolean => {
    try {
        return jsApi.extractSubjectUuid() !== undefined && jsApi.extractSubjectUuid() !== null
    } catch (error) {
        return false
    }
}

export const checkModule = async (code: string[]): Promise<boolean> => {
    const initUrl = "/exec?params=&func=modules." + CONTROLLER_MODULE_CODE + ".checkModule&uuid=" + code.join(",")
        try {
            const response = await jsApi.restCallAsJson(initUrl, {method: "GET"})
            return response as boolean
        } catch (error: any) {
            throw new Error(error.responseText || error.message)
        }
}