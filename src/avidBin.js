import { AVB_TEMPLATE_BASE64, AVB_TEMPLATE_LENGTH, AVB_BIN_UID_OFFSET, AVB_TEMPLATE_UID_HEX } from './avbTemplate.js'

/** Release version — shown at the top of the page; must match package.json (test-locked). */
export const VERSION = '1.1.0'

/** Minimum Media Composer version this release targets. */
export const MIN_MC_VERSION = '2025.12.2'

/**
 * avidBin — core logic for creating Avid Media Composer bins (.avb).
 * Pure ES module, runs in both browsers and Node.
 *
 * Mechanism (validated against the AVB format via pyavb and adversarially
 * fact-checked research):
 *   - MC derives a bin's DISPLAYED name from the file name — the Bin object
 *     has no display-name property — so naming the file names the bin.
 *   - MC refuses to open two bins that share one internal uid ('Unable to
 *     open bin'), so every copy gets a fresh crypto-random uid patched at a
 *     fixed offset in the template.
 *   - Bin locking (.lck) and the Attic key off the file name, not the uid.
 *
 * MC 2025.12.2 check (v1.1.0): bins saved by 25.12.2 use the same on-disk
 * object versions as the 23.12.3 template (Bin 0x0e, BinViewSetting 0x06,
 * Attributes 0x01) and the same Bin property layout, so the template and
 * the uid patch are unchanged. 25.12 only adds content MC fills in on save
 * (e.g. the NEXIS Cache column, unified 'Avid DNx' resolution names).
 */

function decodeBase64(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'))
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const hex = (bytes) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')

let _template = null
export function template() {
  if (_template) return _template
  const buf = decodeBase64(AVB_TEMPLATE_BASE64)
  // Integrity checks — a corrupted embed or a regenerated template with a
  // stale uid offset must fail loudly, never produce broken bins.
  if (buf.length !== AVB_TEMPLATE_LENGTH) throw new Error('AVB template failed its length check')
  if (String.fromCharCode(...buf.subarray(2, 8)) !== 'Domain') throw new Error('AVB template header is not an Avid bin')
  if (hex(buf.subarray(AVB_BIN_UID_OFFSET, AVB_BIN_UID_OFFSET + 8)) !== AVB_TEMPLATE_UID_HEX) {
    throw new Error('AVB template uid offset is stale — regenerate avbTemplate.js')
  }
  _template = buf
  return _template
}

/** Strip characters that are illegal in file names on either platform. */
export function sanitizeBinName(name) {
  return String(name).replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim()
}

/** roll + pattern → final bin name (no extension). */
export function binNameFor(rollName, { prefix = '', suffix = '' } = {}) {
  return sanitizeBinName(`${prefix}${rollName}${suffix}`)
}

/**
 * Expand rolls × naming sets into the list of bins that WOULD be created —
 * the GUI preview and makeBins share this so the preview can never differ
 * from the result. Duplicate names collapse (case-insensitive: APFS/NTFS).
 */
export function planBins(rollNames, patterns) {
  const seen = new Set()
  const plan = []
  for (const pattern of (patterns?.length ? patterns : [{}])) {
    for (const roll of rollNames) {
      const name = binNameFor(roll, pattern)
      if (!name) continue
      if (seen.has(name.toLowerCase())) continue
      seen.add(name.toLowerCase())
      plan.push({ roll, name, file: `${name}.avb` })
    }
  }
  return plan
}

/** A fresh template copy with a unique, non-zero internal bin uid. */
export function makeBinBytes() {
  const buf = new Uint8Array(template())        // copy — never mutate the cache
  const uid = new Uint8Array(8)
  do { crypto.getRandomValues(uid) } while (uid.every(b => b === 0))
  buf.set(uid, AVB_BIN_UID_OFFSET)
  return buf
}

/** rolls × naming sets → [{ roll, name, file, bytes }], each with a unique uid. */
export function makeBins(rollNames, patterns) {
  return planBins(rollNames, patterns).map(p => ({ ...p, bytes: makeBinBytes() }))
}
