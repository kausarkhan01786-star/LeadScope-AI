import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const manifest = JSON.parse(
  await readFile(new URL('../dist/manifest.json', import.meta.url), 'utf8'),
)

assert.equal(manifest.manifest_version, 3)
assert.deepEqual(
  [...manifest.permissions].sort(),
  ['activeTab', 'scripting', 'storage'].sort(),
)
assert.equal(Object.hasOwn(manifest, 'host_permissions'), false)
assert.equal(Object.hasOwn(manifest, 'optional_host_permissions'), false)
assert.equal(Object.hasOwn(manifest, 'content_scripts'), false)

console.log('PASS generated Manifest V3 has only the reviewed permissions.')
