import type { ApiProvider } from './nsmp/types.ts'
import { NsmpTransport } from './nsmp/transport.ts'
import { NsmpRepositories } from './nsmp/repositories.ts'
import { NsmpModules } from './nsmp/modules.ts'
import { NsmpThemes } from './nsmp/themes.ts'
import { NsmpApplications } from './nsmp/applications.ts'
import { NsmpInstallation } from './nsmp/installation.ts'
import { NsmpVersions } from './nsmp/versions.ts'

export type { UserRepository, ApplicationRelease, ApplicationParameters } from './nsmp/types.ts'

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
