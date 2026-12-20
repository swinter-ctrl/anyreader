# Notes on opening files

A file name is a hint. The first few bytes say what a file **really** is, and AnyReader trusts those.

| First bytes | Format |
| --- | --- |
| `50 4B 03 04` | ZIP, and everything built on it: EPUB, DOCX, CBZ |
| `52 61 72 21` | RAR, and so CBR |
| `25 50 44 46` | PDF |

That is why a comic named `.cbr` that is secretly a ZIP still opens.

```ts
import { sniff } from './core/detect'

const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
console.log(sniff(head)) // "rar"
```

- [x] Read in the browser
- [x] Nothing uploaded
- [ ] Your favourite format, if it is missing
