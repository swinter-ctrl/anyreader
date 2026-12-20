# Third-party software

AnyReader's own code is under the MIT licence. The built app also contains the software below. Full licence texts are in each package inside `node_modules` after `npm install`, or on its project page.

## Special conditions

**UnRAR** (inside `node-unrar-js`). The package is MIT, but it contains Alexander Roshal's UnRAR code compiled to WebAssembly. The UnRAR licence allows free use to handle RAR archives, and **forbids using the code to recreate the RAR compression algorithm or to build a RAR-compatible archiver**. It is not an OSI-approved open-source licence. The full text is in the [UnRAR source from RARLAB](https://www.rarlab.com/rar_add.htm). Keep this notice if you redistribute AnyReader. `scripts/stored-rar.mjs` does not use any UnRAR code and does not compress.

**heic-to** (contains `libheif` and `libde265`), LGPL-3.0. It is built as a separate file that loads only for HEIC images, and can be replaced by rebuilding with another version of the package. Source: <https://github.com/hoppergee/heic-to>.

## Libraries

| Package | Used for | Licence |
| --- | --- | --- |
| @fontsource-variable/schibsted-grotesk | Interface font | OFL-1.1 |
| @jsquash/jxl | JPEG XL | Apache-2.0 |
| @zip.js/zip.js | ZIP | BSD-3-Clause |
| ag-psd | Photoshop files | MIT |
| bz2, fzstd, xz-decompress | Single compressed files | MIT |
| docx-preview, jszip | Word | Apache-2.0, MIT |
| dompurify | Cleaning HTML | Apache-2.0 or MPL-2.0 |
| foliate-js | E-books | MIT |
| highlight.js | Code colours | BSD-3-Clause |
| hyparquet, hyparquet-compressors | Parquet | MIT |
| libarchive.js (contains libarchive, BSD) | 7z, TAR, ISO and others | MIT |
| lucide-static | Icons | ISC |
| marked | Markdown | MIT |
| papaparse | CSV | MIT |
| pdfjs-dist | PDF | Apache-2.0 |
| postal-mime | Email | MIT-0 |
| sql.js (contains SQLite, public domain) | SQLite | MIT |
| three | 3D models | MIT |
| utif2 | TIFF | MIT |
| xlsx (SheetJS Community Edition) | Spreadsheets | Apache-2.0 |

`xlsx` is installed from SheetJS's own server because the copy on npm is outdated and has known vulnerabilities.

## Test files

`tests/fixtures/*.rar` come from the Python `rarfile` project, ISC licence. See `tests/fixtures/LICENSE-rarfile`.
