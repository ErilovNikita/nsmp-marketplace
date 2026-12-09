import groovy.json.JsonOutput
import groovy.json.JsonSlurper

def source = new File('modules/marketplace.groovy').text
def body = source.substring(source.indexOf('class MarketplaceGitHubReleases {'), source.indexOf('/** Возвращает известные версии'))
def controller = new GroovyClassLoader().parseClass('import groovy.json.JsonOutput\nimport groovy.json.JsonSlurper\n' + body)
int requests = 0
int status = 200
boolean disconnected = false
URL.setURLStreamHandlerFactory({ protocol ->
    protocol == 'https' ? new URLStreamHandler() {
        protected URLConnection openConnection(URL url) {
            assert url.host == 'api.github.com'
            assert url.path == '/repos/Owner/App/releases'
            new HttpURLConnection(url) {
                void connect() {}
                void disconnect() { disconnected = true }
                boolean usingProxy() { false }
                int getResponseCode() {
                    requests++
                    assert getRequestProperty('Authorization') == 'Bearer github_pat_test'
                    assert !instanceFollowRedirects
                    status
                }
                String getHeaderField(String name) { name == 'X-GitHub-Request-Id' ? 'test-request' : null }
                InputStream getInputStream() {
                    assert status == 200
                    new ByteArrayInputStream(JsonOutput.toJson([
                        [tag_name: 'v5.1.3'],
                        [tag_name: 'v6.0.0', prerelease: true],
                        [tag_name: 'v7.0.0', draft: true],
                    ]).getBytes('UTF-8'))
                }
            }
        }
    } : null
} as URLStreamHandlerFactory)
assert new JsonSlurper().parseText(controller.getTags('https://github.com/Owner/App.git', ' github_pat_test ')) == ['v5.1.3']
assert requests == 1
assert disconnected
for (int errorStatus : [401, 403, 302]) {
    status = errorStatus
    disconnected = false
    int before = requests
    try {
        controller.getTags('https://github.com/Owner/App', 'github_pat_test')
        assert false: 'HTTP failure must be propagated'
    } catch (IllegalStateException expected) {
        assert expected.message.contains("HTTP ${errorStatus}")
        assert !expected.message.contains('github_pat_test')
    }
    assert requests == before + 1: 'No anonymous retry'
    assert disconnected
}
int before = requests
for (def args : [['https://github.com/Owner/App', ' '], ['https://other.example/Owner/App', 'github_pat_test']]) {
    try {
        controller.getTags(*args)
        assert false: 'Invalid input must fail before network access'
    } catch (IllegalArgumentException expected) {}
}
assert requests == before
println 'Authenticated server release checks: filtering, errors, no fallback, redirect prevention passed'
