import assert from 'node:assert/strict'
import test from 'node:test'
import type { IJsApi } from '@minitwiks/js-api'
import { NsmpConnector } from '../src/services/nsmp.ts'

test('reads stored application versions including applications without a saved version', async () => {
    const versions = { app: 'v1.2.3', legacy: null }
    for (const response of [versions, [versions], JSON.stringify(versions), [JSON.stringify(versions)]]) {
        const api = {
            restCallModule: async (...args: unknown[]) => {
                assert.deepEqual(args, ['marketplace', 'getInstalledApplicationVersions', ['app', 'legacy']])
                return response
            },
        } as unknown as IJsApi
        assert.deepEqual(await new NsmpConnector(() => api).applications.installedVersions(['app', 'legacy']), versions)
    }
})

test('previews release notes and confirms installation with the same cached release token', async () => {
    const calls: unknown[][] = []
    const release = { token: 'release-snapshot', version: 'v3.0.0', notes: '## Изменения\nИсправлены ошибки.' }
    const api = {
        restCallModule: async (...args: unknown[]) => {
            calls.push(args)
            return args[1] === 'getLatestApplicationRelease' ? [release] : [{ version: release.version }]
        },
    } as unknown as IJsApi
    const applications = new NsmpConnector(() => api).applications
    const preview = await applications.latestRelease('https://github.com/owner/app')
    assert.deepEqual(preview, release)
    assert.equal(calls.length, 1)
    const installed = await applications.install('https://github.com/owner/app', 'app', 'Приложение', preview.token)
    assert.equal(installed.version, preview.version)
    assert.deepEqual(calls, [
        ['marketplace', 'getLatestApplicationRelease', 'https://github.com/owner/app'],
        ['marketplace', 'installEmbeddedApplication', 'https://github.com/owner/app', 'app', 'Приложение', 'release-snapshot'],
    ])
})

test('rejects invalid release previews before confirmation', async () => {
    for (const response of [null, {}, [{ version: 'v1', notes: '' }], { token: '', version: 'v1', notes: '' }]) {
        const api = { restCallModule: async () => response } as unknown as IJsApi
        await assert.rejects(new NsmpConnector(() => api).applications.latestRelease('https://github.com/owner/app'), /Некорректный ответ/)
    }
})

test('installs an application through the marketplace module with repository, code and title', async () => {
    const calls: unknown[][] = []
    const api = {
        restCallModule: async (...args: unknown[]) => {
            calls.push(args)
            // execmf возвращает JSON-текст результата внутри массива ответов.
            const response = [JSON.stringify({ code: 'app', fileUuid: 'file-uuid', on: true, created: true, version: 'v2.3.4' })]
            return response.map(value => JSON.parse(value))
        },
    } as unknown as IJsApi
    const result = await new NsmpConnector(() => api).applications.install('https://github.com/owner/app', 'app', 'Приложение')
    assert.equal(result.version, 'v2.3.4')
    assert.deepEqual(calls, [['marketplace', 'installEmbeddedApplication', 'https://github.com/owner/app', 'app', 'Приложение']])
})

test('reads release versions from direct responses and tolerates older controllers', async () => {
    for (const [response, version] of [
        [{ version: 'v1.2.3' }, 'v1.2.3'],
        [{ created: true }, undefined],
        [[{ created: true }], undefined],
        [{ version: null }, undefined],
    ] as const) {
        const api = { restCallModule: async () => response } as unknown as IJsApi
        const result = await new NsmpConnector(() => api).applications.install('https://github.com/owner/app', 'app', 'Приложение')
        assert.equal(result.version, version)
    }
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

test('reports missing releases for both preview and installation', async () => {
    const error = { error: { code: 'NO_PUBLISHED_RELEASE', message: 'Опубликованные релизы приложения не обнаружены.' } }
    for (const response of [error, [error]]) {
        const api = { restCallModule: async () => response } as unknown as IJsApi
        const applications = new NsmpConnector(() => api).applications
        await assert.rejects(applications.latestRelease('https://github.com/owner/app'), {
            message: error.error.message,
        })
        await assert.rejects(applications.install('https://github.com/owner/app', 'app', 'App'), {
            message: error.error.message,
        })
    }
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

test('checks release tags through the NSMP server with the supplied token', async () => {
    for (const response of ['["v5.1.3"]', ['["v5.1.3"]'], [['v5.1.3']], ['v5.1.3']]) {
        const api = {
            restCallModule: async (...args: unknown[]) => {
                assert.deepEqual(args, ['marketplace', 'getApplicationReleaseTags', 'https://github.com/owner/app', 'github_pat_test'])
                return response
            },
        } as unknown as IJsApi
        const applications = new NsmpConnector(() => api).applications
        assert.deepEqual(await applications.releaseTags('https://github.com/owner/app', ' github_pat_test '), ['v5.1.3'])
    }
})

test('does not call the server release checker without a token', async () => {
    const api = { restCallModule: async () => { assert.fail('Unexpected server request') } } as unknown as IJsApi
    await assert.rejects(new NsmpConnector(() => api).applications.releaseTags('https://github.com/owner/app', ' '), /необходим токен/)
})


test('reads empty and multiple release tags without treating a tag as JSON', async () => {
    for (const tags of [[], ['v5.1.2', 'v5.1.3']]) {
        for (const response of [tags, [tags], JSON.stringify(tags), [JSON.stringify(tags)]]) {
            const api = { restCallModule: async () => response } as unknown as IJsApi
            assert.deepEqual(await new NsmpConnector(() => api).applications.releaseTags('https://github.com/owner/app', 'github_pat_test'), tags)
        }
    }
})

test('rejects malformed release responses with a useful error', async () => {
    for (const response of [null, {}, [42], '[invalid', [{ tags: [] }]]) {
        const api = { restCallModule: async () => response } as unknown as IJsApi
        await assert.rejects(new NsmpConnector(() => api).applications.releaseTags('https://github.com/owner/app', 'github_pat_test'), /Некорректный/)
    }
})


test('decodes the NSMP wrapped alpha tag response without a JSON parse error', async () => {
    const api = { restCallModule: async () => ['["v0.1.0-alpha"]'] } as unknown as IJsApi
    assert.deepEqual(
        await new NsmpConnector(() => api).applications.releaseTags('https://github.com/owner/app', 'github_pat_test'),
        ['v0.1.0-alpha'],
    )
})
