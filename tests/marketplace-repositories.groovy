import groovy.json.JsonOutput
import groovy.json.JsonSlurper

// groovy tests/marketplace-repositories.groovy — реальные DTO/кодек без среды Naumen.
def source = new File('modules/marketplace.groovy').text
def loader = new GroovyClassLoader()
loader.parseClass('import groovy.json.JsonOutput\nimport groovy.json.JsonSlurper\n' +
    source.substring(source.indexOf('class UserRepositoryDto {'), source.indexOf('/** Логика контроллера')))
def dto = loader.loadClass('UserRepositoryDto')
def codec = loader.loadClass('UserRepositoryJson')
def service = loader.loadClass('MarketplaceRepositories')
def values = [
    [url: 'https://github.com/owner/repo', type: 'Модуль'],
    [url: 'https://gitlab.internal:8443/group/subgroup/project', type: 'Разработка'],
    [url: 'http://192.168.1.10:8080/team/project', type: 'Тема']
]
def repositories = codec.read(JsonOutput.toJson(values))
assert repositories.every { dto.isInstance(it) }
assert new JsonSlurper().parseText(codec.write(repositories)) == values
assert codec.read('[{"url":"https://GitLab.internal:443/team/project.git/","type":"Модуль"}]')[0].url == 'https://gitlab.internal/team/project'

def data = [:]
def storage = new Expando(
    get: { String ns, String key -> data["${ns}:${key}".toString()] },
    put: { String ns, String key, String value -> data["${ns}:${key}".toString()] = value; true }
)
assert service.get(storage) == []
service.save(storage, repositories)
assert data['nsmp-marketplace:user-repositories'] instanceof String
assert service.get(storage).every { dto.isInstance(it) }
assert codec.write(service.get(storage)) == codec.write(repositories)
service.save(storage, [])
assert service.get(storage) == []

def reject = { Closure action ->
    boolean failed = false
    try { action() } catch (IllegalArgumentException ignored) { failed = true }
    assert failed
}
['ftp://gitlab.local/group/project', 'https://gitlab.local/project',
 'https://user:secret@gitlab.local/team/project', 'https://gitlab.local/group/project?token=x',
 'https://gitlab.local/team/../repo', 'https://gitlab.local/team/.git'].each { url ->
    reject { codec.read(JsonOutput.toJson([[url: url, type: 'Модуль']])) }
}
reject { codec.read(JsonOutput.toJson([values[0], values[0]])) }
reject { codec.read('[{"url":"https://gitlab.local/team/project","type":"unknown"}]') }
reject { codec.read('{}') }
boolean failed = false
try {
    service.save(new Expando(put: { ns, key, value -> false }), repositories)
} catch (IllegalStateException ignored) { failed = true }
assert failed
println 'Marketplace repository DTO/storage checks passed'
