import assert from 'node:assert/strict'
import test from 'node:test'
import type { IJsApi } from '@minitwiks/js-api'
import { NsmpConnector, type UserRepository } from '../src/utils/nsmp'

const repositories = [
  { url: 'https://github.com/owner/repo', type: 'Модуль' },
  { url: 'https://gitlab.internal:8443/group/subgroup/project', type: 'Разработка' },
  { url: 'http://192.168.1.10:8080/team/project', type: 'Тема' },
] as UserRepository[]

test('loads repositories from direct, wrapped and JSON controller responses', async () => {
  for (const response of [{ repositories }, [{ repositories }], [JSON.stringify({ repositories })]]) {
    const api = { restCallModule: async (...args: unknown[]) => {
      assert.deepEqual(args, ['marketplace', 'getUserRepositories'])
      return response
    } } as unknown as IJsApi
    assert.deepEqual(await new NsmpConnector(() => api).repositories.list(), repositories)
  }
})

test('saves the complete edited list, including deletion of all repositories', async () => {
  for (const rows of [repositories, []]) {
    const api = { restCallModule: async (...args: unknown[]) => {
      if (args[1] === 'getRepositoryManifest') {
        assert.equal(args[3], 'github_test_token')
        const type = { 'Модуль': 'module', 'Разработка': 'development', 'Тема': 'theme' }[rows.find(row => row.url === args[2])!.type as 'Модуль' | 'Разработка' | 'Тема']
        return [{ manifest: `type: ${type}\n` }]
      }
      assert.deepEqual(args, ['marketplace', 'saveUserRepositories', JSON.stringify(rows)])
      return [{ repositories: rows }]
    } } as unknown as IJsApi
    assert.deepEqual(await new NsmpConnector(() => api).repositories.save(rows, ' github_test_token '), rows)
  }
})

test('rejects malformed responses and propagates backend storage errors', async () => {
  for (const response of [null, [], {}, { repositories: [null] }, { repositories: [{ url: 1 }] }]) {
    const api = { restCallModule: async () => response } as unknown as IJsApi
    await assert.rejects(new NsmpConnector(() => api).repositories.list(), /Некорректный ответ/)
  }
  const api = { restCallModule: async () => { throw { responseText: 'Ошибка хранилища' } } } as unknown as IJsApi
  await assert.rejects(new NsmpConnector(() => api).repositories.save(repositories, 'github_test_token'), /Ошибка хранилища/)
})


test('derives types from YAML and ignores manually supplied types', async () => {
  const api = { restCallModule: async (...args: unknown[]) => {
    if (args[1] === 'getRepositoryManifest') return [JSON.stringify({ manifest: 'type: theme # package type\nname: Example\n' })]
    const saved = JSON.parse(args[2] as string)
    assert.equal(saved[0].type, 'Тема')
    return { repositories: saved }
  } } as unknown as IJsApi
  const saved = await new NsmpConnector(() => api).repositories.save([repositories[0]!], 'github_test_token')
  assert.equal(saved[0]!.type, 'Тема')
})

test('does not save any rows if a manifest is missing, malformed or has an invalid type', async () => {
  for (const manifest of [null, 'type: [', 'name: Example', 'type: unknown', 'type: module\ntype: theme', 'type: constructor']) {
    let saves = 0
    const api = { restCallModule: async (...args: unknown[]) => {
      if (args[1] === 'saveUserRepositories') { saves++; return { repositories } }
      if (args[2] === repositories[0]!.url) return { manifest: 'type: module' }
      if (manifest === null) throw new Error('В корне репозитория не найден manifest.yaml')
      return { manifest }
    } } as unknown as IJsApi
    await assert.rejects(new NsmpConnector(() => api).repositories.save(repositories, 'github_test_token'), /gitlab.internal/)
    assert.equal(saves, 0)
  }
})


test('requires a token before making any manifest request', async () => {
  let requests = 0
  const api = { restCallModule: async () => { requests++; return {} } } as unknown as IJsApi
  const service = new NsmpConnector(() => api).repositories
  for (const token of ['', '   ']) {
    await assert.rejects(service.manifestType(repositories[0]!.url, token), /необходим токен/)
    await assert.rejects(service.save(repositories, token), /необходим токен/)
  }
  assert.equal(requests, 0)
})

test('does not retry anonymously or expose tokens on authentication errors', async () => {
  let requests = 0
  const api = { restCallModule: async (...args: unknown[]) => {
    requests++
    assert.deepEqual(args, ['marketplace', 'getRepositoryManifest', repositories[0]!.url, 'secret_token'])
    throw new Error('HTTP 401 secret_token')
  } } as unknown as IJsApi
  await assert.rejects(new NsmpConnector(() => api).repositories.save(repositories, 'secret_token'), error => {
    assert.match((error as Error).message, /HTTP 401/)
    assert.ok(!(error as Error).message.includes('secret_token'))
    return true
  })
  assert.equal(requests, 1)
})

test('loads manifests and individual repository errors in one request', async () => {
  const result = {
    manifests: [{ ...repositories[0], manifest: 'type: module\n' }],
    notifications: [{ url: repositories[1]!.url, type: 'error', code: 'REPOSITORY_MANIFEST_ERROR', message: 'Репозиторий недоступен' }],
  }
  for (const response of [result, [result], [JSON.stringify(result)]]) {
    const api = { restCallModule: async (...args: unknown[]) => {
      assert.deepEqual(args, ['marketplace', 'getUserRepositoryManifests', 'test_token'])
      return response
    } } as unknown as IJsApi
    assert.deepEqual(await new NsmpConnector(() => api).repositories.manifests(' test_token '), result)
  }
})

test('rejects malformed manifest batches and empty tokens', async () => {
  for (const response of [null, {}, { manifests: [null], notifications: [] }, { manifests: [], notifications: [{}] }]) {
    const api = { restCallModule: async () => response } as unknown as IJsApi
    await assert.rejects(new NsmpConnector(() => api).repositories.manifests('token'), /Некорректный ответ/)
  }
  const api = { restCallModule: async () => { throw new Error('Unexpected request') } } as unknown as IJsApi
  await assert.rejects(new NsmpConnector(() => api).repositories.manifests('  '), /необходим токен/)
})
