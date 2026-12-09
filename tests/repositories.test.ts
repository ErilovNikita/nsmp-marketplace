import assert from 'node:assert/strict'
import test from 'node:test'
import type { IJsApi } from '@minitwiks/js-api'
import { NsmpConnector, type UserRepository } from '../src/services/nsmp.ts'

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
      assert.deepEqual(args, ['marketplace', 'saveUserRepositories', JSON.stringify(rows)])
      return [{ repositories: rows }]
    } } as unknown as IJsApi
    assert.deepEqual(await new NsmpConnector(() => api).repositories.save(rows), rows)
  }
})

test('rejects malformed responses and propagates backend storage errors', async () => {
  for (const response of [null, [], {}, { repositories: [null] }, { repositories: [{ url: 1 }] }]) {
    const api = { restCallModule: async () => response } as unknown as IJsApi
    await assert.rejects(new NsmpConnector(() => api).repositories.list(), /Некорректный ответ/)
  }
  const api = { restCallModule: async () => { throw { responseText: 'Ошибка хранилища' } } } as unknown as IJsApi
  await assert.rejects(new NsmpConnector(() => api).repositories.save(repositories), /Ошибка хранилища/)
})
