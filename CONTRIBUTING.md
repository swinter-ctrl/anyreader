# Contributing

Bug reports, new formats, fixes and translations of error messages into plainer English are all welcome. For a large change, open an issue first so nobody does the work twice.

## Set up

```sh
npm install
npm run dev        # http://localhost:5173
npm test
npm run typecheck
npm run build      # what CI runs
```

## Add a viewer

```sh
npm run new-viewer -- midi mid,midi "MIDI"
```

This creates `src/viewers/midi/` with two files:

- `manifest.ts` is small and loads with the page. It holds the name, the extensions and the group.
- `viewer.ts` loads only when someone opens such a file. It exports `mount(ctx)`.

There is no list to edit. The app finds every `manifest.ts` by itself, and the format shows up on the home page.

`mount` receives a `ViewerContext` (see [`src/core/types.ts`](src/core/types.ts)):

| Field | Use |
| --- | --- |
| `file`, `ext` | The file, and its detected type |
| `root` | The empty element to fill |
| `toolbar` | Add buttons, selects, text and inputs |
| `onKey(fn)` | Keyboard shortcuts. Return `true` when you handled the key |
| `url(blob)` | An object URL that is cleaned up for you |
| `onClose(fn)`, `signal` | Stop timers, workers and listeners |
| `open(file)` | Open another file on top, for example an attachment |
| `askPassword(wrong)` | Show the password prompt |

[`src/viewers/font`](src/viewers/font) is a good small example.

If the format has a signature in its first bytes, add it to `sniff` in [`src/core/detect.ts`](src/core/detect.ts) with a test, so files with a wrong name still open.

## Add a converter

```sh
npm run new-converter -- midi mid,midi wav "MIDI"
```

This creates `src/converters/midi/`, again with two files and no list to edit:

- `manifest.ts` says which types go in, which come out, and which options to show. The app draws the form from `options`.
- `convert.ts` exports `run(job)` and returns the new files.

| Field of `job` | Use |
| --- | --- |
| `files`, `exts` | The files and their detected types. One file per run, unless the user joins them |
| `to`, `values` | The chosen output type and option values |
| `progress(n)` | 0 to 1 |
| `warn(text)` | Say what was lost or could not be met |
| `signal` | Check it in loops, so Cancel works |
| `askPassword(name, wrong)` | Show the password prompt |

Name results with `result()` from `src/convert/files.ts`. [`src/converters/subtitle`](src/converters/subtitle) is a good small example. When two converters offer the same output for a type, the one with the higher `priority` wins.

## Rules for viewers and converters

1. **Nothing leaves the browser.** No analytics, no CDN, no remote decoding. Bundle what you need.
2. **Treat every file as hostile.** Never put file content into `innerHTML` without `DOMPurify`. Show HTML with `lockedFrame` from `src/core/html.ts`. Test against `npm run build && npm run preview`, because the security policy is only active there.
3. **Load libraries on demand.** Import them in `viewer.ts` or `convert.ts`, never in `manifest.ts`.
4. **Explain failures.** Throw `ReaderError(message, hint)` with words a non-programmer understands. Other errors show a general message and the option to open the file another way.
5. **Clean up.** Closing the view must stop everything the viewer started.
6. **Check the licence** of a new dependency and add it to `THIRD_PARTY_NOTICES.md`.

## Tests

Put tests in `tests/`. Pure parsing code should have one. Test files must be small and free to share: make them yourself or name their source and licence. Please do not attach copyrighted comics or books, in issues either.

## Pull requests

Keep one topic per pull request, say what you tested with, and add a screenshot for visible changes. CI must pass. By contributing you agree that your work is released under the project's MIT licence.
