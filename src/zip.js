/**
 * zip — minimal, dependency-free ZIP writer (STORE only, no compression).
 * Bins are ~92 KB of already-dense binary; compression is not worth a
 * dependency. Produces a standard ZIP readable by Finder/Explorer/unzip.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const enc = new TextEncoder()

function dosDateTime(d) {
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  return { date, time }
}

/** entries: [{ name, data: Uint8Array }] → Uint8Array of a valid ZIP file. */
export function buildZip(entries, when = new Date()) {
  const { date, time } = dosDateTime(when)
  const chunks = []
  const central = []
  let offset = 0

  for (const e of entries) {
    const name = enc.encode(e.name)
    const crc = crc32(e.data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)     // local file header signature
    local.setUint16(4, 20, true)             // version needed
    local.setUint16(6, 0x0800, true)         // flags: UTF-8 names
    local.setUint16(8, 0, true)              // method: store
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, e.data.length, true) // compressed size (= size, store)
    local.setUint32(22, e.data.length, true) // uncompressed size
    local.setUint16(26, name.length, true)
    local.setUint16(28, 0, true)             // extra length
    chunks.push(new Uint8Array(local.buffer), name, e.data)

    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true)        // central directory signature
    cd.setUint16(4, 20, true)                // version made by
    cd.setUint16(6, 20, true)                // version needed
    cd.setUint16(8, 0x0800, true)
    cd.setUint16(10, 0, true)
    cd.setUint16(12, time, true)
    cd.setUint16(14, date, true)
    cd.setUint32(16, crc, true)
    cd.setUint32(20, e.data.length, true)
    cd.setUint32(24, e.data.length, true)
    cd.setUint16(28, name.length, true)
    cd.setUint32(42, offset, true)           // local header offset
    central.push(new Uint8Array(cd.buffer), name)

    offset += 30 + name.length + e.data.length
  }

  const cdStart = offset
  let cdSize = 0
  for (const c of central) cdSize += c.length

  const eocd = new DataView(new ArrayBuffer(22))
  eocd.setUint32(0, 0x06054b50, true)        // end of central directory
  eocd.setUint16(8, entries.length, true)
  eocd.setUint16(10, entries.length, true)
  eocd.setUint32(12, cdSize, true)
  eocd.setUint32(16, cdStart, true)

  const total = offset + cdSize + 22
  const out = new Uint8Array(total)
  let pos = 0
  for (const c of [...chunks, ...central, new Uint8Array(eocd.buffer)]) { out.set(c, pos); pos += c.length }
  return out
}
