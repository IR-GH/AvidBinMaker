// Locks the bin rules: the embedded template is verified-empty, every bin
// gets a UNIQUE internal uid (Media Composer refuses two open bins sharing
// one uid), names sanitize + dedupe.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { template, planBins, binNameFor, sanitizeBinName, makeBins, VERSION, MIN_MC_VERSION } from '../src/avidBin.js'
import { AVB_TEMPLATE_LENGTH, AVB_BIN_UID_OFFSET, AVB_TEMPLATE_UID_HEX } from '../src/avbTemplate.js'

const hex = (b) => [...b].map(x => x.toString(16).padStart(2, '0')).join('')

test('version: library, package.json, README and page agree', () => {
  const root = new URL('../', import.meta.url)
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  assert.equal(VERSION, pkg.version)
  assert.ok(readFileSync(new URL('README.md', root), 'utf8').includes(`**Version ${VERSION}**`))
  const page = readFileSync(new URL('index.html', root), 'utf8')
  assert.ok(page.includes('id="version"'), 'page shows the version at the top')
  assert.ok(page.includes(`id="minMc">${MIN_MC_VERSION}<`), 'page states the minimum MC version')
})

test('embedded template: integrity, verified-empty, uid offset guard', () => {
  const t = template()
  assert.equal(t.length, AVB_TEMPLATE_LENGTH)
  assert.equal(String.fromCharCode(...t.subarray(2, 8)), 'Domain', 'AVB Domain header')
  const text = Buffer.from(t).toString('latin1')
  assert.equal(text.includes('4645430'), false, 'no clip references')
  assert.equal(text.includes('PHYS'), false, 'no physical source mobs')
  assert.equal(hex(t.subarray(AVB_BIN_UID_OFFSET, AVB_BIN_UID_OFFSET + 8)), AVB_TEMPLATE_UID_HEX)
})

test('names sanitize illegal characters and whitespace', () => {
  assert.equal(sanitizeBinName('A001: "day/1"'), 'A001_ _day_1_')
  assert.equal(binNameFor('A001', { prefix: 'DAY01_', suffix: '_EDIT' }), 'DAY01_A001_EDIT')
  assert.equal(binNameFor('A001', {}), 'A001')
})

test('planBins: rolls × sets, duplicates collapse case-insensitively', () => {
  const plan = planBins(['A001', 'B002'], [
    { prefix: '', suffix: '' },
    { prefix: '', suffix: '_EDIT' },
    { prefix: '', suffix: '' },
  ])
  assert.deepEqual(plan.map(p => p.file), ['A001.avb', 'B002.avb', 'A001_EDIT.avb', 'B002_EDIT.avb'])
  assert.equal(planBins(['a001', 'A001'], [{}]).length, 1)
})

test('made bins match the template EXCEPT a fresh unique uid', () => {
  const [a, b] = makeBins(['A001', 'B002'], [{}])
  const t = template()
  assert.equal(a.bytes.length, t.length)

  const uid = (bin) => hex(bin.bytes.subarray(AVB_BIN_UID_OFFSET, AVB_BIN_UID_OFFSET + 8))
  assert.notEqual(uid(a), AVB_TEMPLATE_UID_HEX, 'uid replaced')
  assert.notEqual(uid(a), uid(b), 'each bin unique')
  assert.notEqual(uid(a), '0000000000000000')

  for (const bin of [a, b]) {
    const patched = Uint8Array.from(bin.bytes)
    patched.set(Buffer.from(AVB_TEMPLATE_UID_HEX, 'hex'), AVB_BIN_UID_OFFSET)
    assert.deepEqual(patched, t, 'differs from template only at the uid')
  }
})
