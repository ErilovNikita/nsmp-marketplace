import ru.naumen.core.server.Version
import groovy.json.JsonOutput
import groovy.json.JsonSlurper
import ru.naumen.core.server.SpringContext
import ru.naumen.core.server.metastorage.impl.metainfo.MetaStorageService
import net.customware.gwt.dispatch.server.Dispatch
import ru.naumen.core.server.embeddedapplication.EmbeddedApplicationService
import ru.naumen.core.server.upload.NestedFileItem
import ru.naumen.core.server.upload.UploadService
import ru.naumen.core.shared.dto.SimpleDtObject
import ru.naumen.metainfo.shared.ClassFqn
import ru.naumen.metainfo.shared.dispatch2.embeddedapplication.SaveEmbeddedApplicationAction
import ru.naumen.metainfo.shared.dispatch2.embeddedapplication.SwitchEmbeddedApplicationAction
import ru.naumen.metainfo.shared.embeddedapplication.ClientSideApplication
import ru.naumen.metainfo.shared.embeddedapplication.EmbeddedApplication
import ru.naumen.metainfo.shared.embeddedapplication.EmbeddedApplicationType
import ru.naumen.metainfo.shared.ui.LocalizedString
import java.util.Base64

Boolean checkModule(List<String> code) {
    MarketplaceController.checkModule(modules as Map, code)
}

Boolean checkEmbeddedApplication(String code) {
    MarketplaceController.checkEmbeddedApplication(code)
}

String installEmbeddedApplication(String repository, String code, String title) {
    MarketplaceController.installEmbeddedApplication(repository, code, title)
}

String getInstallationVersion() {
    MarketplaceController.getInstallationVersion()
}

Boolean checkTheme(String themeCode) {
    MarketplaceController.checkTheme(themeCode)
}

/** Логика контроллера; вспомогательные методы не публикуются модулем как REST. */
class MarketplaceController {
    static Boolean checkModule(Map modules, List<String> code) {
        code.any { modules.containsKey(it) }
    }

    static Boolean checkEmbeddedApplication(String code) {
        findEmbeddedApplication(SpringContext.getInstance().getBean(EmbeddedApplicationService.class), code) != null
    }

    /** Коды ВП уникальны без учёта регистра, в отличие от getApplication(code). */
    private static EmbeddedApplication findEmbeddedApplication(EmbeddedApplicationService service, String code) {
        if (!code) return null
        def application = service.getApplication(code)
        if (application != null) return application
        return service.getApplications().find { it.code?.equalsIgnoreCase(code) }
    }

    /** Скачивает единственный ZIP-asset последнего опубликованного релиза GitHub. */
    static String installEmbeddedApplication(String repository, String code, String title) {
        def match = repository =~ /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/
        if (!match.matches()) {
            throw new IllegalArgumentException('Укажите репозиторий в формате https://github.com/owner/repo')
        }
        String owner = match[0][1]
        String repo = match[0][2].replaceFirst(/\.git$/, '')
        def connection = new URL("https://api.github.com/repos/${owner}/${repo}/releases/latest").openConnection()
        connection.setConnectTimeout(15000)
        connection.setReadTimeout(60000)
        connection.setRequestProperty('Accept', 'application/vnd.github+json')
        connection.setRequestProperty('User-Agent', 'NSMP-Marketplace')
        def release
        try {
            connection.inputStream.withCloseable { stream ->
                release = new JsonSlurper().parse(stream, 'UTF-8')
            }
        } finally {
            connection.disconnect()
        }
        def archives = release.assets.findAll { it.name?.toLowerCase(java.util.Locale.ROOT)?.endsWith('.zip') }
        if (archives.size() != 1) {
            throw new IllegalArgumentException('Последний релиз должен содержать один ZIP-asset сборки ВП')
        }
        def asset = archives[0]
        URL downloadUrl = new URL(asset.browser_download_url as String)
        if (downloadUrl.protocol != 'https' || downloadUrl.host != 'github.com') {
            throw new IllegalArgumentException('Некорректная ссылка на ZIP релиза GitHub')
        }
        def download = downloadUrl.openConnection()
        download.setConnectTimeout(15000)
        download.setReadTimeout(60000)
        download.setRequestProperty('User-Agent', 'NSMP-Marketplace')
        byte[] archive
        try {
            download.inputStream.withCloseable { stream -> archive = stream.bytes }
        } finally {
            download.disconnect()
        }
        return uploadEmbeddedApplication(Base64.getEncoder().encodeToString(archive), asset.name as String, code, title)
    }

    static String getInstallationVersion() {
        JsonOutput.toJson(Version.getVersion())
    }

    static Boolean checkTheme(String themeCode) {
      SpringContext context = SpringContext.getInstance()
      MetaStorageService storage = context.getBean(MetaStorageService.class)

      try {
        storage.get('theme', themeCode)
        return true
      } catch (e) {
        return false
      }
    }

    /**
     * Устанавливает или обновляет клиентское ВП из ZIP в обычном Base64 (без data:).
     * Использует внутренние сервисы платформы, как SmpSyncUtils.uploadEa.
     * Ошибки передаются вызывающему коду; успех возвращается после обоих действий.
     */
    private static String uploadEmbeddedApplication(String archiveBase64, String fileName, String code,
                                  String title, Integer minHeight = 1000, Boolean turnOff = false) {
        if (!archiveBase64?.trim()) {
            throw new IllegalArgumentException('Не передан ZIP приложения в Base64')
        }
        if (!fileName?.trim() || !fileName.toLowerCase(java.util.Locale.ROOT).endsWith('.zip') ||
            fileName.contains('/') || fileName.contains('\\')) {
            throw new IllegalArgumentException('fileName должен быть именем ZIP без пути')
        }
        if (!code?.trim() || !title?.trim()) {
            throw new IllegalArgumentException('Необходимо указать code и title приложения')
        }
        if (minHeight == null || minHeight <= 0 || turnOff == null) {
            throw new IllegalArgumentException('minHeight должен быть положительным, turnOff — true или false')
        }

        byte[] archive = Base64.getDecoder().decode(archiveBase64)
        if (archive.length < 4 || archive[0] != 0x50 || archive[1] != 0x4b ||
            archive[2] != 0x03 || archive[3] != 0x04) {
            throw new IllegalArgumentException('Переданные данные не содержат непустой ZIP приложения')
        }

        SpringContext context = SpringContext.getInstance()
        UploadService uploadService = context.getBean(UploadService.class)
        EmbeddedApplicationService applicationService = context.getBean(EmbeddedApplicationService.class)
        Dispatch dispatch = context.getBean(Dispatch.class)

        def oldApplication = findEmbeddedApplication(applicationService, code)
        if (oldApplication != null && !(oldApplication instanceof ClientSideApplication)) {
            throw new IllegalArgumentException("Приложение '${code}' существует и не является клиентским ВП")
        }
        // При обновлении используем исходный код существующего ВП во всех действиях.
        if (oldApplication != null) code = oldApplication.code

        String fileUuid = uploadService.add(new NestedFileItem(archive, fileName, 'application/zip'), true)
        boolean isOn = !turnOff
        ClientSideApplication application = new ClientSideApplication()
        application.setApplicationType(EmbeddedApplicationType.ClientSideApplication)
        application.setClientApplicationFile(new SimpleDtObject(fileUuid, fileName, ClassFqn.parse('file')))
        application.setFileUuid(fileUuid)
        application.setCode(code)
        application.setInitialHeight(minHeight)
        application.setOn(isOn)
        application.setTitle([new LocalizedString('ru', title), new LocalizedString('en', title)])

        dispatch.execute(new SaveEmbeddedApplicationAction(application, oldApplication == null))
        dispatch.execute(new SwitchEmbeddedApplicationAction(code, isOn))
        // execmf/jsApi ожидает JSON-текст результата, а не объект Map.
        return JsonOutput.toJson([code: code, fileUuid: fileUuid, on: isOn, created: oldApplication == null])
    }
}
