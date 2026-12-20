# AnyReader

Open any file in your browser. Comics, documents, images, archives, spreadsheets, 3D models and more, in one app that works on every system.

Files are read inside the browser tab. **Nothing is uploaded**: there is no server, and the published page has a content security policy that blocks connections to other sites.

## What it opens

295 file types. The main ones:

| Group | Formats |
| --- | --- |
| Comics | CBR, CBZ, CB7, CBT |
| Books and documents | PDF, EPUB, MOBI, AZW3, FB2, DOCX, PPTX, RTF, ODT, Markdown, HTML |
| Images | PNG, JPEG, GIF, WebP, AVIF, HEIC, JPEG XL, TIFF, PSD, TGA, SVG, ICO, camera RAW previews |
| Archives | ZIP, RAR (including RAR 5), 7z, TAR, GZ, BZ2, XZ, ZST, ISO, CAB |
| Sheets and data | XLSX, XLS, ODS, CSV, SQLite, Parquet |
| Audio and video | Everything your browser can play: MP4, WebM, MKV, MP3, FLAC, Opus |
| 3D models | STL, OBJ, PLY, GLB, 3MF, FBX and more |
| Everything else | Email (EML), fonts, source code, and a hex view for any file |

The first bytes of a file decide how it opens, not its name. A `.cbr` that is really a ZIP still works.

### The comic reader

Single page, two pages, or one long strip. Right-to-left for manga (read from `ComicInfo.xml` when it is there). Wide pages stand alone in two-page mode. It remembers your page in each comic.

| Key | Action |
| --- | --- |
| Arrow keys, Space | Turn the page |
| `1` `2` `3` | One page, two pages, strip |
| `M` | Right to left |
| `T` | Thumbnails |
| `F` | Full screen |
| `+` `-` `0` | Zoom in, zoom out, reset |
| `I` | Details |
| `Esc` | Close |

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`. Any web host can serve it, from any folder. It needs `https://` (or `localhost`) to install as an app and work offline.

### Publish on GitHub Pages

1. Push the repository to GitHub.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. Run the **Deploy** workflow from the Actions tab, or push to `main`.

### Install it as an app

In Chrome or Edge, use the install button in the address bar. On a phone, use "Add to Home Screen". After the first visit it works offline. In Chrome and Edge on a computer, the installed app is also offered under "Open with" for many file types.

## Known limits

- E-books and comics with DRM do not open.
- Password-protected 7z files do not open. Locked ZIP, RAR and PDF files do.
- RAR sets split into several parts (`.part1.rar`) are not joined.
- Old binary `.doc` and `.ppt` files open only in the hex view.
- PowerPoint charts, SmartArt and animations are not drawn.
- Camera RAW files show the preview stored in the file, not a developed picture.
- Video and audio depend on your browser's codecs. Most AVI files do not play.
- 7z, TAR, ISO and similar archives are limited to 1 GB unpacked, because they are unpacked in memory.

Want to remove one of these limits? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Contribute

Adding a format means adding one folder. `npm run new-viewer -- midi mid,midi "MIDI"` creates a working start. [CONTRIBUTING.md](CONTRIBUTING.md) explains the rest, and [docs/architecture.md](docs/architecture.md) shows how the parts fit together.

## Licence

[MIT](LICENSE). Some bundled libraries have other licences, and the RAR decoder has a special condition. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
