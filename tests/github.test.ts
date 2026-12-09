import assert from 'node:assert/strict'
import test from 'node:test'
import { getGitHubReleaseTags } from '../src/utils/version/github.ts'

test('authenticates GitHub requests and excludes draft and prerelease releases', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(new URL(String(input)).host, 'api.github.com')
      assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-token')
      return Response.json([
        { tag_name: 'v1.0.0' },
        { tag_name: 'v2.0.0', draft: true },
        { tag_name: 'v3.0.0', prerelease: true },
      ])
    }
    assert.deepEqual(await getGitHubReleaseTags({ owner: 'owner', repo: 'repo', token: ' test-token ' }), ['v1.0.0'])
  } finally {
    globalThis.fetch = originalFetch
  }
})


test('preserves GitHub error details and request ID without exposing the token', async () => {
  const originalFetch = globalThis.fetch
  const originalWarn = console.warn
  const warnings: unknown[][] = []
  try {
    console.warn = (...args) => { warnings.push(args) }
    globalThis.fetch = async () => Response.json(
      { message: 'Bad credentials: secret-test-token' },
      { status: 401, headers: { 'x-github-request-id': 'request-123' } },
    )
    await assert.rejects(
      getGitHubReleaseTags({ owner: 'owner', repo: 'repo', token: 'secret-test-token' }),
      { message: 'Failed to get GitHub releases: 401: Bad credentials: [REDACTED]' },
    )
    assert.equal(JSON.stringify(warnings).includes('secret-test-token'), false)
    assert.equal((warnings[0]?.[2] as { requestId: string }).requestId, 'request-123')
  } finally {
    globalThis.fetch = originalFetch
    console.warn = originalWarn
  }
})


test('does not send GitHub requests without a token', async () => {
  const originalFetch = globalThis.fetch
  let calls = 0
  try {
    globalThis.fetch = async () => {
      calls++
      throw new Error('Unexpected request')
    }
    for (const token of [undefined, '', '   ']) {
      await assert.rejects(getGitHubReleaseTags({ owner: 'owner', repo: 'repo', token }), /необходим токен GitHub/)
    }
    assert.equal(calls, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('does not bypass permission or rate limit errors', async () => {
  const originalFetch = globalThis.fetch
  try {
    for (const status of [401, 403, 404, 429]) {
      let calls = 0
      globalThis.fetch = async (_input, init) => {
        assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer test-token')
        calls++
        return Response.json({ message: 'Request rejected' }, { status })
      }
      await assert.rejects(getGitHubReleaseTags({ owner: 'owner', repo: 'repo', token: 'test-token' }), new RegExp(String(status)))
      assert.equal(calls, 1)
    }
  } finally {
    globalThis.fetch = originalFetch
  }
})
