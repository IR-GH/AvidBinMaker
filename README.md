# Avid Bin Maker

Create empty **Avid Media Composer bins (.avb)** from roll names — in the browser.

Drop roll folders (only their **names** are read — no media is touched or uploaded) or type
roll names, define one or more **naming sets** (`prefix + ROLL + suffix`), preview every
resulting bin name, then either write the bins straight into a folder (Chrome/Edge) or
download them as a ZIP (any browser). Everything runs locally in the page — nothing leaves
your machine.

## Compatibility

- Bins open in **Media Composer 23.12.3 and newer**, on **macOS and Windows** (bins are
  cross-platform by design).
- Each bin carries a **unique internal ID**. Media Composer refuses to open two bins that
  share one internal ID — naive template copies collide; these don't.
- Existing `.avb` files are never overwritten.

## How it works

Bins are generated from an embedded, verified-empty bin saved by Media Composer 23.12.3
(contents stripped and validated with [pyavb](https://github.com/markreidvfx/pyavb):
0 items, no media references, stock bin view settings intact). Media Composer derives a
bin's displayed name from the **file name** — the internal Bin object has no name property —
so naming the file names the bin. Per copy, a fresh crypto-random `uint64` is patched at
the Bin object's internal `uid` offset; the loader integrity-checks the template header,
length and uid bytes before every use.

## Run it

Host the repo with any static server (GitHub Pages works as-is), or locally:

```sh
npm run serve      # then open http://localhost:8123
```

(Opening `index.html` directly from disk won't work in most browsers — ES modules require http.)

## Library

`src/avidBin.js` is a dependency-free ES module usable in browsers and Node:

```js
import { makeBins } from './src/avidBin.js'

// one bin per roll per naming set, each with a unique internal uid
const bins = makeBins(['A001', 'B002'], [
  { prefix: '', suffix: '' },
  { prefix: 'DAY01_', suffix: '_EDIT' },
])
// → [{ roll, name, file: 'A001.avb', bytes: Uint8Array }, …]
```

## Tests

```sh
npm test
```

Locks: template integrity + verified-empty, unique-uid patching, name
sanitisation/dedupe rules, and ZIP output (validated against `unzip`).
