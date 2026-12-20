# Architecture

AnyReader is a static site in plain TypeScript, with no UI framework and no server.

```
src/
  main.ts        start-up, service worker
  home.ts        home page and format list
  drop.ts        drag and drop, paste, "Open with"
  app.ts         opens files, the stack of views, Back and Esc
  sw.js          offline cache (the build fills in the file list)
  core/
    types.ts     ViewerManifest, ViewerContext, ReaderError
    registry.ts  finds src/viewers/*/manifest.ts
    detect.ts    file type from the first bytes, then from the name
    archive/     one interface over several unpackers
    images/      decoders for formats that browsers lack
  ui/            toolbar, dialogs, virtual table, icons
  viewers/<id>/  one folder per viewer
  convert/       the convert screen and what converters share
    types.ts     ConverterManifest, Option, Job
    registry.ts  finds src/converters/*/manifest.ts
    view.ts      file list, options form, progress, results
  converters/<id>/  one folder per converter
```

## From file to view

1. A file arrives through the picker, a drop, a paste, or the system's "Open with". Several files become a folder view.
2. `detect.ts` reads the first 4 KB. The content wins over the name. The name decides only where the bytes cannot, for example whether a ZIP is a comic or a plain archive.
3. `registry.ts` returns the matching viewers, best first, plus text and hex, which open anything. The user can switch between them.
4. `app.ts` creates a view, loads the viewer's code and calls `mount`. Opening a file from inside an archive puts a second view on top. Each view is a browser history entry, so Back closes it.

## Archives

`openArchive` tries openers in order and returns an `ArchiveReader`: a list of entries, and `read(entry)`.

| Content | Unpacker |
| --- | --- |
| RAR | UnRAR compiled to WebAssembly, in a worker |
| ZIP | zip.js, which reads entries straight from disk. Rare compression methods go to libarchive |
| 7z, TAR, ISO, CAB and others | libarchive compiled to WebAssembly, in a worker |
| A single `.gz`, `.bz2`, `.xz`, `.zst` | Small dedicated decompressors |

For a locked archive, the password is tested on the smallest locked file before the view opens.

## Converting

1. `view.ts` detects the type of each added file and groups files that belong to the same converter.
2. `routesFor(ext)` collects every output that any converter offers for the type. Each output keeps the converter with the highest priority.
3. The form is drawn from the `options` of the converters in use.
4. On Convert, the converter's code loads and `run(job)` runs once per file, or once for all files when they are joined. An error stops one file, not the others.

How the heavy parts work:

| Output | Made by |
| --- | --- |
| JPG, PNG | The browser's canvas |
| WebP, AVIF, JPEG XL | WebAssembly encoders from jSquash |
| Video and sound | mediabunny with the browser's WebCodecs. MP3 and FLAC encoders are bundled |
| PDF from pictures, changed PDF | pdf-lib. Text and drawings are not touched |
| PDF from documents and slides | A sandboxed frame and the browser's print dialog, which handles every script and font |
| Word | `docx`, from the same cleaned HTML that the other document outputs use |
| 7z | 7-Zip compiled to WebAssembly, in a worker |

A size limit in KB or MB is reached by trying: first lower quality, then fewer pixels. If it cannot be met, the smallest try is kept and the user is told.

## Security

Opened files are untrusted. There are three layers:

1. `DOMPurify` cleans HTML made from Markdown, RTF and ODT, and every document before it is converted or printed.
2. Web pages and emails are shown in a sandboxed iframe that cannot run scripts.
3. The build adds a content security policy that forbids connections to other origins and inline scripts. It is defined in `vite.config.ts` and is not active in `npm run dev`. One library needs `eval`, so the build swaps that call for a plain function (`noEval` in the same file).

## Offline

The service worker stores the page shell on install and all other files shortly after the first load. Pages are fetched from the network first, so a new release shows up on the next visit. Other files come from the cache first, because their names change with their content.
