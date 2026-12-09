import groovy.json.JsonOutput
import groovy.json.JsonSlurper

// Проверяем настоящий код кеша и установки без сервисов Naumen и сети.
def source = new File('modules/marketplace.groovy').text
def cache = source.substring(source.indexOf('class MarketplaceController {'), source.indexOf('    static Boolean checkModule(Map'))
def installation = source.substring(source.indexOf('    static String installEmbeddedApplication('), source.indexOf('    static String getInstallationVersion()', source.indexOf('class MarketplaceController {')))
def controller = new GroovyClassLoader().parseClass('''
import groovy.json.JsonOutput
import groovy.json.JsonSlurper
import java.util.Base64
''' + cache + installation + '''
    private static Map uploadEmbeddedApplication(String archive, String name, String code, String title) {
        return [code: code, fileName: name]
    }
}
''')
int apiRequests = 0
int downloads = 0
String tag = 'v1.0.0'
def downloaded = []
URL.setURLStreamHandlerFactory({ protocol ->
    protocol == 'https' ? new URLStreamHandler() {
        protected URLConnection openConnection(URL url) {
            new HttpURLConnection(url) {
                void connect() {}
                void disconnect() {}
                boolean usingProxy() { false }
                int getResponseCode() { url.path.contains('/no-releases/') ? 404 : 200 }
                InputStream getInputStream() {
                    assert !url.path.contains('/no-releases/'): '404 must be handled before reading the response body'
                    if (url.host == 'api.github.com') {
                        apiRequests++
                        return new ByteArrayInputStream(JsonOutput.toJson([
                            tag_name: tag, body: "Notes for ${tag}",
                            assets: [[name: 'app.zip', browser_download_url: "https://github.com/owner/app/releases/download/${tag}/app.zip"]]
                        ]).getBytes('UTF-8'))
                    }
                    downloads++
                    downloaded << url.toString()
                    return new ByteArrayInputStream([0x50, 0x4b, 0x03, 0x04] as byte[])
                }
            }
        }
    } : null
} as URLStreamHandlerFactory)
def json = new JsonSlurper()
def preview = { json.parseText(controller.getLatestApplicationRelease('https://github.com/Owner/App.git')) }
def first = preview()
assert first.version == 'v1.0.0'
assert first.notes == 'Notes for v1.0.0'
assert preview().token == first.token
assert apiRequests == 1
assert downloads == 0

def field = controller.getDeclaredField('RELEASES')
field.accessible = true
def entries = field.get(null)
entries[first.token].cachedAt -= 11 * 60 * 1000L
tag = 'v2.0.0'
def second = preview()
assert second.version == 'v2.0.0'
assert apiRequests == 2
// Подтверждение старого окна устанавливает старый показанный релиз.
def result = json.parseText(controller.installEmbeddedApplication('https://github.com/owner/app', 'app', 'App', first.token))
assert result.version == 'v1.0.0'
assert downloaded.last().contains('/v1.0.0/')
assert apiRequests == 2
assert downloads == 1

entries[first.token].cachedAt -= 60 * 60 * 1000L
try {
    controller.installEmbeddedApplication('https://github.com/owner/app', 'app', 'App', first.token)
    assert false: 'Expired confirmation must fail'
} catch (IllegalArgumentException expected) {
    assert expected.message.contains('устарели')
}
try {
    controller.installEmbeddedApplication('https://github.com/other/app', 'app', 'App', second.token)
    assert false: 'Confirmation must belong to repository'
} catch (IllegalArgumentException expected) {
    assert expected.message.contains('устарели')
}
assert apiRequests == 2
assert downloads == 1
println 'Release cache: reuse, expiry, version pinning and repository binding passed'

def executor = java.util.concurrent.Executors.newFixedThreadPool(8)
try {
    def futures = (1..8).collect {
        executor.submit({ controller.getLatestApplicationRelease('https://github.com/owner/concurrent') } as java.util.concurrent.Callable)
    }
    def tokens = futures.collect { json.parseText(it.get()).token }
    assert tokens.unique().size() == 1
    assert apiRequests == 3
} finally {
    executor.shutdownNow()
}
(1..101).each { controller.getLatestApplicationRelease("https://github.com/owner/app${it}") }
assert entries.size() == 100
println 'Release cache: concurrent requests and size limit passed'

def missingPreview = json.parseText(controller.getLatestApplicationRelease('https://github.com/owner/no-releases'))
assert missingPreview.error.code == 'NO_PUBLISHED_RELEASE'
assert missingPreview.error.message == 'Опубликованные релизы приложения не обнаружены.'
int downloadsBefore = downloads
def missingInstall = json.parseText(controller.installEmbeddedApplication('https://github.com/owner/no-releases', 'app', 'App'))
assert missingInstall == missingPreview
assert downloads == downloadsBefore
assert !entries.values().any { it.path == 'owner/no-releases' }
println 'Missing releases: preview and installation return a readable error without downloading or caching'
