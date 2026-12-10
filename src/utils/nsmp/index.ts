import type { ApiProvider } from './types.ts'
import { NsmpTransport } from './transport.ts'
import { NsmpRepositories } from './repositories.ts'
import { NsmpModules } from './modules.ts'
import { NsmpThemes } from './themes.ts'
import { NsmpApplications } from './applications.ts'
import { NsmpInstallation } from './installation.ts'
import { NsmpVersions } from './versions.ts'

export type { UserRepository, ApplicationRelease, ApplicationParameters } from './types.ts'

/** Коннектор с отдельными сервисами для каждой области NSMP. */
export class NsmpConnector {
  readonly repositories: NsmpRepositories
  readonly modules: NsmpModules
  readonly themes: NsmpThemes
  readonly applications: NsmpApplications
  readonly installation: NsmpInstallation
  readonly versions: NsmpVersions

  // API разрешается при обращении, после инициализации окружения приложения.
  constructor(getApi: ApiProvider = () => jsApi) {
    const transport = new NsmpTransport(getApi)
    this.repositories = new NsmpRepositories(transport)
    this.modules = new NsmpModules(transport)
    this.themes = new NsmpThemes(transport)
    this.applications = new NsmpApplications(transport)
    this.installation = new NsmpInstallation(transport, getApi)
    this.versions = new NsmpVersions()
  }
}

export const nsmp = new NsmpConnector()
