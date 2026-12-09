import ru.naumen.core.server.Version
import groovy.json.JsonOutput
import ru.naumen.core.server.SpringContext
import ru.naumen.core.server.metastorage.impl.metainfo.MetaStorageService
import ru.naumen.metainfo.server.MetainfoService

Boolean checkModule(List<String> code) {
    code.any { (modules as Map).containsKey(it) }
}

String getInstallationVersion() {
    JsonOutput.toJson(Version.getVersion())
}

Boolean checkTheme(String themeCode) {
  SpringContext context = SpringContext.getInstance()
  MetaStorageService storage = context.getBean(MetaStorageService.class)
  MetainfoService metainfo = context.getBean(MetainfoService.class)

  try {
    storage.get('theme', themeCode)
    return true
  } catch (e) {
    return false
  }
}