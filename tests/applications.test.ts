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

test('decodes JSON error messages and preserves plain text responses', async () => {
    const cases = [
        { response: String.raw`["Приложение с кодом \u0027SDKeysWork\u0027 уже существует."]`, expected: "Приложение с кодом 'SDKeysWork' уже существует." },
        { response: JSON.stringify(['Первая ошибка', 'Вторая ошибка']), expected: 'Первая ошибка\nВторая ошибка' },
        { response: JSON.stringify('Ошибка установки'), expected: 'Ошибка установки' },
        { response: 'Нет прав на установку ВП', expected: 'Нет прав на установку ВП' },
        { response: '<html>Ошибка сервера</html>', expected: '<html>Ошибка сервера</html>' },
    ]
    for (const { response, expected } of cases) {
        for (const error of [{ responseText: response }, new Error(response), response]) {
            const api = {
                restCallModule: async () => { throw error },
            } as unknown as IJsApi
            await assert.rejects(
                new NsmpConnector(() => api).applications.install('https://github.com/owner/app', 'app', 'Приложение'),
                { message: expected },
            )
        }
    }
})
