import ru.naumen.core.server.Version
import groovy.json.JsonOutput

Boolean checkModule(List<String> code) {
    code.any { (modules as Map).containsKey(it) }
}

String getInstallationVersion() {
    JsonOutput.toJson(Version.getVersion())
}
