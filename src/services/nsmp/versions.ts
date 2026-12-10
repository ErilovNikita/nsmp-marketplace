export class NsmpVersions {
  isSupported(version: string, supportedVersions: string[] = []): boolean {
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
}
