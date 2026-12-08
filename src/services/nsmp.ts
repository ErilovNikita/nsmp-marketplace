export const checkBuildinLocation = (): boolean => {
    try {
        return jsApi.extractSubjectUuid() !== undefined && jsApi.extractSubjectUuid() !== null
    } catch (error) {
        return false
    }
}