import assert from 'node:assert/strict'
import test from 'node:test'
import type { IJsApi } from '@minitwiks/js-api'
import { NsmpConnector } from '../src/services/nsmp.ts'

test('installs an application through the marketplace module with repository, code and title', async () => {
    const calls: unknown[][] = []
    const api = {
        restCallModule: async (...args: unknown[]) => {
            calls.push(args)
            // execmf возвращает JSON-текст результата внутри массива ответов.
            const response = [JSON.stringify({ code: 'app', fileUuid: 'file-uuid', on: true, created: true })]
            return response.map(value => JSON.parse(value))
        },
    } as unknown as IJsApi
    await new NsmpConnector(() => api).applications.install('https://github.com/owner/app', 'app', 'Приложение')
    assert.deepEqual(calls, [['marketplace', 'installEmbeddedApplication', 'https://github.com/owner/app', 'app', 'Приложение']])
})

test('checks application modules from the manifest', async () => {
    const api = {
        restCallModule: async (...args: unknown[]) => {
            assert.deepEqual(args, ['marketplace', 'checkModule', ['keysWork', 'SDKeysWork_keysWork']])
            return true
        },
    } as unknown as IJsApi
    assert.equal(await new NsmpConnector(() => api).modules.exists(['keysWork', 'SDKeysWork_keysWork']), true)
})

test('checks embedded applications by code and handles false in the execmf response array', async () => {
    for (const response of [true, false, [true], [false]]) {
        const api = {
            restCallModule: async (...args: unknown[]) => {
                assert.deepEqual(args, ['marketplace', 'checkEmbeddedApplication', 'app'])
                return response
            },
        } as unknown as IJsApi
        const expected = Array.isArray(response) ? response[0] : response
        assert.equal(await new NsmpConnector(() => api).applications.exists('app'), expected)
    }
})

test('propagates installation errors to the interface', async () => {
    const api = {
        restCallModule: async () => { throw { responseText: 'Нет прав на установку ВП' } },
    } as unknown as IJsApi
    await assert.rejects(
        new NsmpConnector(() => api).applications.install('https://github.com/owner/app', 'app', 'Приложение'),
        /Нет прав на установку ВП/,
    )
})
