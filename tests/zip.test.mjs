import { test } from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, buildZip } from '../src/zip.js'
import { makeBins } from '../src/avidBin.js'

const run = promisify(execFile)

test('crc32 matches the standard test vector', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926)
})

test('zip of generated bins passes unzip -t and extracts byte-exact', async (t) => {
  try { await run('unzip', ['-v']) } catch { return t.skip('unzip not available') }

  const bins = makeBins(['A001', 'B002'], [{}])
  const zip = buildZip(bins.map(b => ({ name: b.file, data: b.bytes })))

  const dir = await fsp.mkdtemp(join(tmpdir(), 'avbzip-'))
  const zp = join(dir, 'bins.zip')
  try {
    await fsp.writeFile(zp, zip)
    await run('unzip', ['-t', zp])                       // integrity check
    await run('unzip', ['-q', zp, '-d', dir])            // extract
    for (const b of bins) {
      const out = await fsp.readFile(join(dir, b.file))
      assert.deepEqual(new Uint8Array(out), b.bytes, `${b.file} byte-exact`)
    }
  } finally {
    await fsp.rm(dir, { recursive: true, force: true })
  }
})
