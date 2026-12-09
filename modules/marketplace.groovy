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

String getLatestApplicationRelease(String repository) {
    MarketplaceController.getLatestApplicationRelease(repository)
}

String installEmbeddedApplication(String repository, String code, String title, String releaseToken = null) {
    MarketplaceController.installEmbeddedApplication(repository, code, title, releaseToken)
}

String getInstallationVersion() {
    MarketplaceController.getInstallationVersion()
}

Boolean checkTheme(String themeCode) {
    MarketplaceController.checkTheme(themeCode)
}

/** Логика контроллера; вспомогательные методы не публикуются модулем как REST. */
class MarketplaceController {
    // Кеш разделяется запросами к модулю в пределах JVM; ZIP в памяти не храним.
    private static final long RELEASE_TTL_MS = 10 * 60 * 1000L
    private static final long CONFIRMATION_TTL_MS = 60 * 60 * 1000L
    private static final int MAX_RELEASES = 100
    private static final Map<String, Map> RELEASES = new LinkedHashMap<String, Map>()

    private static String repositoryPath(String repository) {
        def match = repository =~ /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/
        if (!match.matches()) {
            throw new IllegalArgumentException('Укажите репозиторий в формате https://github.com/owner/repo')
        }
        return "${match[0][1]}/${match[0][2].replaceFirst(/\.git$/, '')}".toLowerCase(java.util.Locale.ROOT)
    }

    static String getLatestApplicationRelease(String repository) {
        def release = latestRelease(repositoryPath(repository))
        if (release.error) return JsonOutput.toJson(release)
        return JsonOutput.toJson([token: release.token, version: release.version, notes: release.notes])
    }

    // Синхронизация предотвращает одновременные одинаковые запросы при холодном кеше.
    private static synchronized Map latestRelease(String path) {
        long now = System.currentTimeMillis()
        RELEASES.values().removeAll { now - (it.cachedAt as long) >= CONFIRMATION_TTL_MS }
        def cached = RELEASES.values().findAll { it.path == path && now - (it.cachedAt as long) < RELEASE_TTL_MS }
            .max { it.cachedAt }
        if (cached != null) return cached

        def connection = new URL("https://api.github.com/repos/${path}/releases/latest").openConnection()
        connection.setConnectTimeout(15000)
        connection.setReadTimeout(60000)
        connection.setRequestProperty('Accept', 'application/vnd.github+json')
        connection.setRequestProperty('User-Agent', 'NSMP-Marketplace')
        def release
        try {
            if (connection.responseCode == 404) {
                return [error: [code: 'NO_PUBLISHED_RELEASE', message: 'Опубликованные релизы приложения не обнаружены.']]
            }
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
        URL downloadUrl = new URL(archives[0].browser_download_url as String)
        if (downloadUrl.protocol != 'https' || downloadUrl.host != 'github.com') {
            throw new IllegalArgumentException('Некорректная ссылка на ZIP релиза GitHub')
        }
        String token = UUID.randomUUID().toString()
        Map snapshot = [token: token, path: path, cachedAt: System.currentTimeMillis(),
                        version: release.tag_name, notes: release.body ?: '',
                        downloadUrl: downloadUrl.toString(), fileName: archives[0].name]
        while (RELEASES.size() >= MAX_RELEASES) RELEASES.remove(RELEASES.keySet().iterator().next())
        RELEASES[token] = snapshot
        return snapshot
    }

    private static synchronized Map confirmedRelease(String path, String token) {
        def release = RELEASES[token]
        if (release == null || release.path != path ||
            System.currentTimeMillis() - (release.cachedAt as long) >= CONFIRMATION_TTL_MS) {
            throw new IllegalArgumentException('Данные релиза устарели. Закройте окно и откройте описание обновления заново.')
        }
        return release
    }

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

    /** Скачивает ZIP показанного релиза без повторного обращения к GitHub API. */
    static String installEmbeddedApplication(String repository, String code, String title, String releaseToken = null) {
        String path = repositoryPath(repository)
        def release = releaseToken == null ? latestRelease(path) : confirmedRelease(path, releaseToken)
        if (release.error) return JsonOutput.toJson(release)
        URL downloadUrl = new URL(release.downloadUrl as String)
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
        def result = uploadEmbeddedApplication(Base64.getEncoder().encodeToString(archive), release.fileName as String, code, title)
        // Версия относится к тому же релизу, из которого выбран скачанный ZIP.
        result.version = release.version
        // execmf/jsApi ожидает JSON-текст результата, а не объект Map.
        return JsonOutput.toJson(result)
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
    private static Map uploadEmbeddedApplication(String archiveBase64, String fileName, String code,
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
        return [code: code, fileUuid: fileUuid, on: isOn, created: oldApplication == null]
    }
}
