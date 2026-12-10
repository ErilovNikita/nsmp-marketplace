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

/**
 * Проверяет наличие хотя бы одного из указанных серверных модулей.
 *
 * @param code список кодов модулей
 * @return true, если найден хотя бы один модуль
 */
Boolean checkModule(List<String> code) {
    MarketplaceController.checkModule(modules as Map, code)
}

/**
 * Проверяет наличие встроенного приложения без учёта регистра кода.
 *
 * @param code код встроенного приложения
 * @return true, если приложение найдено
 */
Boolean checkEmbeddedApplication(String code) {
    MarketplaceController.checkEmbeddedApplication(code)
}

/**
 * Возвращает описание последнего релиза приложения из GitHub для подтверждения установки.
 *
 * @param repository HTTPS-ссылка на репозиторий GitHub
 * @return JSON с token, version и notes либо ошибкой NO_PUBLISHED_RELEASE
 * @throws IllegalArgumentException URL или ZIP-asset релиза некорректен
 * @throws IOException не удалось получить релиз из GitHub
 */
String getLatestApplicationRelease(String repository) {
    MarketplaceController.getLatestApplicationRelease(repository)
}

/**
 * Скачивает и устанавливает приложение из ZIP-asset релиза GitHub.
 * При переданном токене использует ранее показанный релиз; без токена получает последний релиз.
 *
 * @param repository HTTPS-ссылка на репозиторий GitHub
 * @param code код устанавливаемого приложения
 * @param title название приложения
 * @param releaseToken токен подтверждённого релиза; null для последнего релиза
 * @return JSON с результатом установки и версией либо ошибкой NO_PUBLISHED_RELEASE
 * @throws IllegalArgumentException параметры, архив или токен релиза некорректны
 * @throws IOException не удалось получить релиз или скачать архив
 */
String installEmbeddedApplication(String repository, String code, String title, String releaseToken = null) {
    String response = MarketplaceController.installEmbeddedApplication(repository, code, title, releaseToken)
    def result = new JsonSlurper().parseText(response)
    if (!result.error) MarketplaceApplicationVersions.save(api.keyValue, result.code as String, result.version as String)
    response
}

/** Проверяет релизы с сервера NSMP, всегда с переданным токеном GitHub. */
String getApplicationReleaseTags(String repository, String githubToken) {
    MarketplaceGitHubReleases.getTags(repository, githubToken)
}

/** Отдельный транспорт проверки версий не использует анонимный кеш установщика. */
class MarketplaceGitHubReleases {
    static String getTags(String repository, String githubToken) {
        String token = githubToken?.trim()
        if (!token) throw new IllegalArgumentException('Для проверки обновлений необходим токен GitHub')
        def match = repository =~ /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/
        if (!match.matches()) throw new IllegalArgumentException('Некорректный репозиторий GitHub')
        String owner = match[0][1]
        String repo = match[0][2].replaceFirst(/\.git$/, '')
        def connection = new URL("https://api.github.com/repos/${owner}/${repo}/releases?per_page=100").openConnection()
        connection.setConnectTimeout(15000)
        connection.setReadTimeout(60000)
        connection.setInstanceFollowRedirects(false)
        connection.setRequestProperty('Accept', 'application/vnd.github+json')
        connection.setRequestProperty('X-GitHub-Api-Version', '2022-11-28')
        connection.setRequestProperty('User-Agent', 'NSMP-Marketplace')
        connection.setRequestProperty('Authorization', 'Bearer ' + token)
        try {
            int status = connection.responseCode
            if (status != 200) {
                String requestId = connection.getHeaderField('X-GitHub-Request-Id') ?: 'unknown'
                // Не возвращаем тело или исключения транспорта: они могут содержать токен.
                throw new IllegalStateException("GitHub server request failed: HTTP ${status}; request ID: ${requestId}")
            }
            def releases
            connection.inputStream.withCloseable { stream ->
                releases = new JsonSlurper().parse(stream, 'UTF-8')
            }
            if (!(releases instanceof List)) throw new IllegalStateException('Некорректный ответ списка релизов GitHub')
            return JsonOutput.toJson(releases.findAll {
                !it.draft && !it.prerelease && it.tag_name instanceof String
            }.collect { it.tag_name })
        } finally {
            connection.disconnect()
        }
    }
}

/** Возвращает известные версии приложений, установленных через Marketplace. */
String getInstalledApplicationVersions(List<String> codes) {
    JsonOutput.toJson(codes.collectEntries { code -> [(code): MarketplaceApplicationVersions.get(api.keyValue, code)] })
}

/** Отдельный ключ для каждого приложения исключает перезапись версий соседних пакетов. */
class MarketplaceApplicationVersions {
    private static String key(String code) {
        if (!code?.trim()) throw new IllegalArgumentException('Не указан код приложения')
        'application-version:' + code.trim().toLowerCase(java.util.Locale.ROOT)
    }

    static String get(def storage, String code) {
        String value = storage.get('nsmp-marketplace', key(code))
        if (value == null) return null
        def record = new JsonSlurper().parseText(value)
        if (!(record instanceof Map) || !(record.code instanceof String) || !(record.version instanceof String)) {
            throw new IllegalArgumentException('Некорректная сохранённая версия приложения')
        }
        record.version
    }

    static void save(def storage, String code, String version) {
        if (!version?.trim()) throw new IllegalArgumentException('Не указана версия приложения')
        if (!storage.put('nsmp-marketplace', key(code), JsonOutput.toJson([code: code, version: version]))) {
            throw new IllegalStateException('Приложение установлено, но не удалось сохранить его версию')
        }
    }
}

/**
 * Возвращает версию текущей инсталляции Naumen.
 *
 * @return версия инсталляции в виде JSON-строки
 */
String getInstallationVersion() {
    MarketplaceController.getInstallationVersion()
}

/**
 * Проверяет наличие темы в метахранилище.
 * При ошибке обращения к метахранилищу возвращает false.
 *
 * @param themeCode код темы
 * @return true при успешном чтении темы; false при ошибке
 */
Boolean checkTheme(String themeCode) {
    MarketplaceController.checkTheme(themeCode)
}

/**
 * Загружает общий список пользовательских репозиториев инсталляции из key-value хранилища.
 *
 * @return JSON-объект с массивом repositories; массив пуст, если запись отсутствует
 * @throws IllegalArgumentException сохранённые данные не соответствуют модели репозитория
 * @throws groovy.json.JsonException сохранённый JSON повреждён
 */
String getUserRepositories() {
    JsonOutput.toJson([repositories: MarketplaceRepositories.get(api.keyValue)])
}

/**
 * Заменяет общий список репозиториев в key-value хранилище.
 * Входной JSON преобразуется в DTO до передачи сервису хранения.
 *
 * @param repositoriesJson JSON-массив репозиториев с полями url и type
 * @return JSON-объект с сохранённым массивом repositories
 * @throws IllegalArgumentException данные некорректны или содержат дубликаты
 * @throws groovy.json.JsonException входная строка не является корректным JSON
 * @throws IllegalStateException хранилище не подтвердило запись
 */
String saveUserRepositories(String repositoriesJson) {
    List<UserRepositoryDto> repositories = UserRepositoryJson.read(repositoriesJson)
    JsonOutput.toJson([repositories: MarketplaceRepositories.save(api.keyValue, repositories)])
}

/** Читает корневой manifest.yaml из основной ветки GitHub или GitLab. */
String getRepositoryManifest(String repository, String githubToken) {
    JsonOutput.toJson([manifest: MarketplaceRepositoryManifest.read(repository, githubToken)])
}

/**
 * Читает манифесты всех сохранённых пользовательских репозиториев.
 * @return JSON с manifests (url, type, manifest) и notifications (url, type, code, message)
 * Ошибка отдельного репозитория не прерывает обработку остальных.
 */
String getUserRepositoryManifests(String githubToken) {
    JsonOutput.toJson(MarketplaceRepositoryManifest.readAll(MarketplaceRepositories.get(api.keyValue), githubToken))
}

class MarketplaceRepositoryManifest {
    static Map readAll(List<UserRepositoryDto> repositories, String githubToken) {
        if (!githubToken?.trim()) throw new IllegalArgumentException('Для получения manifest.yaml необходим токен GitHub')
        List manifests = []
        List notifications = []
        repositories.each { UserRepositoryDto repository ->
            try {
                manifests << [url: repository.url, type: repository.type, manifest: read(repository.url, githubToken)]
            } catch (Exception ignored) {
                // Транспортные исключения могут содержать секреты; возвращаем безопасное сообщение.
                notifications << [url: repository.url, type: 'error', code: 'REPOSITORY_MANIFEST_ERROR',
                    message: 'Не удалось прочитать manifest.yaml: репозиторий недоступен или файл отсутствует']
            }
        }
        [manifests: manifests, notifications: notifications]
    }

    static String read(String repository, String githubToken) {
        String token = githubToken?.trim()
        if (!token) throw new IllegalArgumentException('Для получения manifest.yaml необходим токен GitHub')
        // Повторно используем проверку URL, включая вложенные группы GitLab.
        String normalized = new UserRepositoryDto(repository, 'Модуль').url
        URI uri = new URI(normalized)
        String path = uri.path.substring(1)
        String endpoint = uri.host == 'github.com'
            ? "https://api.github.com/repos/${path}/contents/manifest.yaml"
            : "${uri.scheme}://${uri.rawAuthority}/api/v4/projects/${java.net.URLEncoder.encode(path, 'UTF-8')}/repository/files/manifest.yaml/raw?ref=HEAD"
        def connection = new URL(endpoint).openConnection()
        connection.setConnectTimeout(15000)
        connection.setReadTimeout(30000)
        connection.setInstanceFollowRedirects(false)
        connection.setRequestProperty('Accept', 'application/vnd.github.raw+json')
        connection.setRequestProperty('User-Agent', 'NSMP-Marketplace')
        connection.setRequestProperty(uri.host == 'github.com' ? 'Authorization' : 'PRIVATE-TOKEN',
            uri.host == 'github.com' ? 'Bearer ' + token : token)
        try {
            int status = connection.responseCode
            if (status == 404) throw new IllegalArgumentException('В корне репозитория не найден manifest.yaml (или репозиторий недоступен)')
            if (status != 200) throw new IllegalStateException("Не удалось получить manifest.yaml: HTTP ${status}")
            return connection.inputStream.withCloseable { it.getText('UTF-8') }
        } catch (IOException ignored) {
            throw new IllegalStateException('Не удалось получить manifest.yaml: ошибка соединения с Git')
        } finally {
            connection.disconnect()
        }
    }
}

/**
 * Неизменяемая модель пользовательского репозитория с проверенными URL и типом.
 * Поддерживает GitHub и GitLab на произвольных HTTP(S)-хостах, включая локальные инсталляции.
 */
class UserRepositoryDto {
    final String url
    final String type
    private static final List<String> TYPES = ['Встроенное приложение', 'Модуль', 'Скрипт кастомизации', 'Тема', 'Разработка']

    /**
     * Создаёт модель репозитория с проверенным типом и нормализованным URL.
     *
     * @param url HTTP(S)-ссылка на репозиторий; допускаются вложенные группы и произвольный хост
     * @param type тип пакета из списка поддерживаемых типов
     * @throws IllegalArgumentException тип или URL репозитория некорректен
     */
    UserRepositoryDto(String url, String type) {
        if (!TYPES.contains(type)) throw new IllegalArgumentException('Некорректный тип репозитория')
        this.url = normalizeUrl(url)
        this.type = type
    }

    /**
     * Проверяет и нормализует URL репозитория GitHub или GitLab.
     * Удаляет конечный слеш, суффикс .git и стандартный порт; приводит схему и хост к нижнему регистру.
     * Разрешает HTTP(S), произвольные хосты, порты и вложенные группы.
     *
     * @param value исходный URL без учётных данных, query-параметров и фрагмента
     * @return нормализованный ASCII URL с сохранением регистра пути
     * @throws IllegalArgumentException URL или путь репозитория некорректен
     */
    private static String normalizeUrl(String value) {
        URI uri
        try {
            uri = new URI(value?.trim() ?: '')
        } catch (Exception ignored) {
            throw new IllegalArgumentException('Некорректный URL репозитория')
        }
        if (!(uri.scheme?.toLowerCase(java.util.Locale.ROOT) in ['http', 'https']) || !uri.host ||
            uri.rawUserInfo != null || uri.rawQuery != null || uri.rawFragment != null || uri.port > 65535) {
            throw new IllegalArgumentException('Укажите HTTP(S) URL репозитория без логина, пароля и параметров')
        }
        String path = (uri.rawPath ?: '').replaceFirst(/\/$/, '').replaceFirst(/(?i)\.git$/, '')
        def segments = path.split('/', -1).toList().drop(1)
        if (segments.size() < 2 || segments.any { !it || it in ['.', '..'] || !(it ==~ /[a-zA-Z0-9_.-]+/) }) {
            throw new IllegalArgumentException('URL должен содержать группу и имя репозитория; вложенные группы поддерживаются')
        }
        String scheme = uri.scheme.toLowerCase(java.util.Locale.ROOT)
        int port = uri.port
        if ((scheme == 'http' && port == 80) || (scheme == 'https' && port == 443)) port = -1
        return new URI(scheme, null, uri.host.toLowerCase(java.util.Locale.ROOT), port, path, null, null).toASCIIString()
    }

    /**
     * Преобразует объект, прочитанный из JSON, в проверенный DTO.
     *
     * @param value объект Map с текстовыми полями url и type
     * @return модель репозитория с нормализованным URL
     * @throws IllegalArgumentException структура, тип или URL некорректны
     */
    static UserRepositoryDto fromValue(Object value) {
        if (!(value instanceof Map) || !(value.url instanceof String) || !(value.type instanceof String)) {
            throw new IllegalArgumentException('Некорректные URL или тип репозитория')
        }
        new UserRepositoryDto(value.url as String, value.type as String)
    }
}

/**
 * Преобразует списки моделей репозиториев в JSON и обратно.
 * Сохраняет формат JSON-массива для совместимости с ранее записанными данными.
 */
class UserRepositoryJson {
    /**
     * Десериализует JSON-массив в список DTO и проверяет уникальность URL без учёта регистра.
     *
     * @param json JSON-массив репозиториев в формате хранилища и API
     * @return список проверенных моделей репозиториев
     * @throws IllegalArgumentException структура или данные некорректны либо найдены дубликаты
     * @throws groovy.json.JsonException строка не является корректным JSON
     */
    static List<UserRepositoryDto> read(String json) {
        def values = new JsonSlurper().parseText(json)
        if (!(values instanceof List)) throw new IllegalArgumentException('Список репозиториев должен быть массивом')
        List<UserRepositoryDto> repositories = values.collect { UserRepositoryDto.fromValue(it) }
        def seen = new HashSet<String>()
        repositories.each { UserRepositoryDto repository ->
            if (!seen.add(repository.url.toLowerCase(java.util.Locale.ROOT))) {
                throw new IllegalArgumentException('Репозиторий уже добавлен')
            }
        }
        repositories
    }

    /**
     * Сериализует список DTO в JSON-массив для key-value хранилища.
     *
     * @param repositories список моделей репозиториев
     * @return JSON-массив объектов с полями url и type
     */
    static String write(List<UserRepositoryDto> repositories) {
        JsonOutput.toJson(repositories)
    }
}

/**
 * Хранит общий список пользовательских репозиториев инсталляции.
 * Работает с DTO; сериализация выполняется только на границе key-value хранилища.
 */
class MarketplaceRepositories {
    private static final String NAMESPACE = 'nsmp-marketplace'
    private static final String KEY = 'user-repositories'

    /**
     * Читает JSON из key-value хранилища и сразу преобразует его в модели.
     * Использует namespace nsmp-marketplace и ключ user-repositories.
     *
     * @param storage API key-value хранилища с методом get(namespace, key)
     * @return список DTO; пустой список, если запись отсутствует
     * @throws IllegalArgumentException сохранённые данные некорректны
     * @throws groovy.json.JsonException сохранённый JSON повреждён
     */
    static List<UserRepositoryDto> get(def storage) {
        String value = storage.get(NAMESPACE, KEY)
        value == null ? [] : UserRepositoryJson.read(value)
    }

    /**
     * Сериализует DTO и полностью заменяет список в key-value хранилище.
     * Пустой список удаляет все репозитории из сохраняемого списка.
     *
     * @param storage API key-value хранилища с методом put(namespace, key, value)
     * @param repositories список проверенных моделей репозиториев
     * @return сохранённый список DTO
     * @throws IllegalStateException хранилище не подтвердило запись
     */
    static List<UserRepositoryDto> save(def storage, List<UserRepositoryDto> repositories) {
        if (!storage.put(NAMESPACE, KEY, UserRepositoryJson.write(repositories))) {
            throw new IllegalStateException('Не удалось сохранить пользовательские репозитории')
        }
        repositories
    }
}

/**
 * Выполняет операции Marketplace с модулями, темами, встроенными приложениями и релизами GitHub.
 * Вспомогательные методы класса не публикуются модулем как REST-методы.
 * Кеш снимков релизов разделяется запросами в пределах JVM.
 */
class MarketplaceController {
    // Кеш разделяется запросами к модулю в пределах JVM; ZIP в памяти не храним.
    private static final long RELEASE_TTL_MS = 10 * 60 * 1000L
    private static final long CONFIRMATION_TTL_MS = 60 * 60 * 1000L
    private static final int MAX_RELEASES = 100
    private static final Map<String, Map> RELEASES = new LinkedHashMap<String, Map>()

    /**
     * Извлекает путь owner/repo из HTTPS-ссылки на GitHub.
     * Удаляет суффикс .git и приводит путь к нижнему регистру для кеша релизов.
     *
     * @param repository URL репозитория GitHub
     * @return путь owner/repo в нижнем регистре
     * @throws IllegalArgumentException URL не соответствует формату репозитория GitHub
     */
    private static String repositoryPath(String repository) {
        def match = repository =~ /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/?$/
        if (!match.matches()) {
            throw new IllegalArgumentException('Укажите репозиторий в формате https://github.com/owner/repo')
        }
        return "${match[0][1]}/${match[0][2].replaceFirst(/\.git$/, '')}".toLowerCase(java.util.Locale.ROOT)
    }

    /**
     * Возвращает описание последнего релиза приложения из GitHub для подтверждения установки.
     *
     * @param repository HTTPS-ссылка на репозиторий GitHub
     * @return JSON с token, version и notes либо ошибкой NO_PUBLISHED_RELEASE
     * @throws IllegalArgumentException URL или ZIP-asset релиза некорректен
     * @throws IOException не удалось получить релиз из GitHub
     */
    static String getLatestApplicationRelease(String repository) {
        def release = latestRelease(repositoryPath(repository))
        if (release.error) return JsonOutput.toJson(release)
        return JsonOutput.toJson([token: release.token, version: release.version, notes: release.notes])
    }

    // Синхронизация предотвращает одновременные одинаковые запросы при холодном кеше.
    /**
     * Получает последний релиз GitHub и кеширует его снимок в памяти JVM.
     * Повторно использует снимок в пределах RELEASE_TTL_MS; синхронизация предотвращает параллельные загрузки.
     * Снимки сохраняются до CONFIRMATION_TTL_MS с ограничением MAX_RELEASES.
     *
     * @param path путь GitHub-репозитория в формате owner/repo
     * @return снимок с токеном, версией, описанием и ZIP-ссылкой либо ошибка NO_PUBLISHED_RELEASE
     * @throws IllegalArgumentException релиз не содержит единственный ZIP-asset или ссылка на него некорректна
     * @throws IOException не удалось прочитать ответ GitHub
     */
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

    /**
     * Находит ранее показанный снимок релиза по токену и проверяет срок подтверждения.
     *
     * @param path путь GitHub-репозитория owner/repo
     * @param token токен снимка, полученный при предварительном просмотре
     * @return снимок релиза из кеша
     * @throws IllegalArgumentException токен отсутствует, истёк или принадлежит другому репозиторию
     */
    private static synchronized Map confirmedRelease(String path, String token) {
        def release = RELEASES[token]
        if (release == null || release.path != path ||
            System.currentTimeMillis() - (release.cachedAt as long) >= CONFIRMATION_TTL_MS) {
            throw new IllegalArgumentException('Данные релиза устарели. Закройте окно и откройте описание обновления заново.')
        }
        return release
    }

    /**
     * Проверяет наличие хотя бы одного из указанных серверных модулей.
     *
     * @param modules карта доступных серверных модулей по коду
     * @param code список кодов модулей
     * @return true, если найден хотя бы один модуль
     */
    static Boolean checkModule(Map modules, List<String> code) {
        code.any { modules.containsKey(it) }
    }

    /**
     * Проверяет наличие встроенного приложения без учёта регистра кода.
     *
     * @param code код встроенного приложения
     * @return true, если приложение найдено
     */
    static Boolean checkEmbeddedApplication(String code) {
        findEmbeddedApplication(SpringContext.getInstance().getBean(EmbeddedApplicationService.class), code) != null
    }

    /**
     * Ищет встроенное приложение сначала по точному коду, затем без учёта регистра.
     *
     * @param service сервис встроенных приложений платформы
     * @param code код приложения; пустое значение не выполняет поиск
     * @return найденное приложение либо null
     */
    private static EmbeddedApplication findEmbeddedApplication(EmbeddedApplicationService service, String code) {
        if (!code) return null
        def application = service.getApplication(code)
        if (application != null) return application
        return service.getApplications().find { it.code?.equalsIgnoreCase(code) }
    }

    /**
     * Скачивает и устанавливает приложение из ZIP-asset релиза GitHub.
     * При переданном токене использует ранее показанный релиз; без токена получает последний релиз.
     *
     * @param repository HTTPS-ссылка на репозиторий GitHub
     * @param code код устанавливаемого приложения
     * @param title название приложения
     * @param releaseToken токен подтверждённого релиза; null для последнего релиза
     * @return JSON с результатом установки и версией либо ошибкой NO_PUBLISHED_RELEASE
     * @throws IllegalArgumentException параметры, архив или токен релиза некорректны
     * @throws IOException не удалось получить релиз или скачать архив
     */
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

    /**
     * Возвращает версию текущей инсталляции Naumen.
     *
     * @return версия инсталляции в виде JSON-строки
     */
    static String getInstallationVersion() {
        JsonOutput.toJson(Version.getVersion())
    }

    /**
     * Проверяет наличие темы в метахранилище.
     * При ошибке обращения к метахранилищу возвращает false.
     *
     * @param themeCode код темы
     * @return true при успешном чтении темы; false при ошибке
     */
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
     * Создаёт или обновляет клиентское встроенное приложение из ZIP в обычном Base64.
     * Загружает файл, сохраняет приложение и переключает его состояние через сервисы платформы.
     * При обновлении сохраняет исходный регистр кода существующего приложения.
     * Ошибки сервисов передаются вызывающему коду; откат выполненных действий не производится.
     *
     * @param archiveBase64 ZIP-архив в Base64 без префикса data:
     * @param fileName имя ZIP-файла без пути
     * @param code код приложения
     * @param title отображаемое название на русском и английском языках
     * @param minHeight положительная минимальная высота приложения; по умолчанию 1000
     * @param turnOff true для выключенного приложения; по умолчанию false
     * @return результат с полями code, fileUuid, on и created
     * @throws IllegalArgumentException параметры или ZIP некорректны либо существующее приложение не является клиентским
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
