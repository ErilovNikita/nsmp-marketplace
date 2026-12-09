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
