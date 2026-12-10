import assert from 'node:assert/strict'
import test from 'node:test'
import { getItemCompatibility } from '../src/components/Item/compatibility.ts'
import type { ItemProps } from '../src/components/Item/types.ts'
import { NsmpConnector } from '../src/services/nsmp.ts'

const versions = new NsmpConnector().versions

for (const { supportedVersions, label, tone } of [
    { supportedVersions: ['4.20', '4.21'], label: 'Совместимо', tone: 'success' },
    { supportedVersions: [], label: 'Поддержка не подтверждена', tone: 'neutral' },
    { supportedVersions: undefined, label: 'Поддержка не подтверждена', tone: 'neutral' },
    { supportedVersions: ['4.19', '4.20'], label: 'Несовместимо', tone: 'error' },
]) {
    test(`compatibility for ${JSON.stringify(supportedVersions)}: ${label}`, () => {
        const props = {
            item: { compatibility: { supportedVersions } },
            state: { supported: versions.isSupported('4.21.7', supportedVersions) },
        } as ItemProps
        assert.deepEqual(getItemCompatibility(props), { label, tone })
    })
}
