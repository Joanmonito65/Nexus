# NEXUS File Converter

Open **Tools → File Converter**. Add files with the picker or drag them into the drop area. Select one or more compatible outputs per file, then convert. Download results individually or as a ZIP. Files and results stay in the open tab and are not added to the workspace.

## Advanced options

Open **Conversion options** to configure a batch.

- **Images** — quality, maximum side, explicit width and height, contain/cover/stretch, rotation, flips, background transparency or color, and smooth/nearest-neighbor resizing. Explicit dimensions can upscale. JPEG, BMP and PDF require a solid background.
- **Audio** — sample rate, mono mixing, gain and start/end trimming. Processing uses linear interpolation and clips samples to the PCM range. Browser codecs still determine which compressed outputs are available.
- **Spreadsheets and text** — select a worksheet by number, optionally export only that sheet to a workbook, set CSV delimiters, choose line endings, compact JSON and add a UTF-8 BOM.
- **Text to PDF** — A4, A5 or US Letter, orientation, font size and margins. Pages remain rasterized.
- **Output names** — add a prefix or suffix to every result.

Built-in presets populate these controls. Save up to 12 named custom presets locally in the browser's storage for the current origin. Presets contain options only, and remain separate between file and localhost origins. If browser storage is unavailable, custom presets cannot be saved. Options apply to the whole batch and affect relevant formats.

## Supported conversions

| Input | Outputs |
| --- | --- |
| TXT, Markdown, HTML, XML, JSON, LOG, YAML, CSS | Text, Markdown, HTML, XML, JSON, DOCX, ODT, PDF |
| DOCX, ODT | Text, Markdown, HTML, XML, JSON, DOCX, ODT, PDF |
| CSV, TSV, XLSX, XLS, XLSB, ODS, FODS, DIF, SYLK, DBF, WK1, WK3 | Other listed spreadsheet formats and JSON |
| JSON arrays of rows or objects | CSV, TSV, XLSX, ODS |
| PNG, JPEG, WebP, BMP, GIF, AVIF, ICO, uncompressed TIFF | PNG, JPEG, WebP, BMP, still GIF, RGB TIFF, embedded-image SVG, PDF, and AVIF when the browser encodes it |
| Browser-decodable audio or video, 16-bit PCM AIFF or AU | 16-bit or 24-bit WAV, 16-bit AIFF or AU, and available MediaRecorder audio formats |
| Browser-decodable video | Available WebM or MP4 video capture formats |
| Minecraft Bedrock MCpack, MCaddon, MCworld, ZIP | ZIP and supported Bedrock containers, when the required manifest or world files are present |
| Java NBT, Bedrock MCstructure | Typed NBT JSON, preserving tag types and byte order |
| NEXUS typed NBT JSON | Gzip or raw Java NBT for big-endian data, or MCstructure for compatible little-endian structure data |
| JavaScript, TypeScript, JSX, TSX, Python, Java, C, C++, C#, Go, Rust, Ruby, PHP, Swift, Kotlin, SQL, shell, PowerShell, Lua, Dart, R, Scala, Perl, Elixir, Clojure, Haskell, Julia, Groovy, Vue, TOML, INI, SCSS, Less | Plain text, Markdown and NEXUS source JSON. Plain text can be saved with a selected source extension. Matching NEXUS source JSON can be restored to its original extension. This preserves source text and does not translate programming languages. |
| SRT, WebVTT | SRT, WebVTT and NEXUS subtitle cue JSON; cue JSON can be converted back to either subtitle format |
| Minecraft LANG, MCMETA, function text | LANG entry JSON, metadata JSON and plain text as applicable. Matching NEXUS language JSON, metadata JSON and text can be exported to the corresponding Minecraft formats |
| OBJ, ASCII PLY, ASCII or binary STL | OBJ, ASCII PLY and binary STL geometry |

Minecraft container conversion checks required files and basic manifest or world headers. It does not guarantee compatibility with a particular game version. An add-on can be extracted as an MCpack only when it contains one pack. Java and Bedrock NBT are not automatically translated between game editions. Typed NBT is limited to 32 MB and one million items. Gzip and compressed ZIP entries require browser compression-stream support.

Mesh conversion triangulates faces and retains positions and connectivity. Materials, textures, normals, colors and other attributes are not retained. PLY input must be ASCII 1.0. Meshes are limited to 200,000 triangles. Subtitle conversion can discard WebVTT styling, regions and notes.

Document conversions extract plain text and create basic documents. Formatting, images and layout are not preserved. Text-to-PDF pages are raster images, so the text is not selectable. Spreadsheet conversions can lose formatting, macros, formulas or features unsupported by the destination. CSV, TSV and JSON use the selected sheet, which defaults to the first. HTML and XML conversion extracts text. SVG output embeds a raster image. GIF output is a single quantized frame. TIFF input supports uncompressed 8-bit RGB or grayscale only.

Media support varies by browser and codec. Media recording runs in real time, and video audio capture depends on the browser. Browser decoding may resample audio. Higher bit depth cannot restore detail missing from the source. Image conversion keeps the original dimensions by default and can resize to explicit dimensions or a selected maximum side. Output dimensions are limited to 8192 pixels per side and 40 megapixels. Limits include 20 files, 30 MB per file, 40 megapixels per image and 16 megapixels for GIF output. PDF input and arbitrary file formats are unsupported.

## External services

The optional CloudConvert and Convertio links open their websites. NEXUS does not upload files or send filenames to either service. A manual upload on the provider website shares the file with that provider. Review its current terms before uploading private content.

CloudConvert documents API authentication and states that files are deleted after processing. Convertio states that input and temporary files are deleted after conversion, output files are deleted within 24 hours unless removed earlier, and some request metadata is logged. These are provider statements and cannot guarantee suitability for every file.

- [CloudConvert API documentation](https://cloudconvert.com/docs/getting-started/introduction)
- [CloudConvert processing and retention statements](https://cloudconvert.com/security/)
- [Convertio retention policy](https://support.convertio.co/hc/en-us/articles/360004419173-File-retention-policy-and-privacy-concerns)

## Local dependencies

SheetJS Community Edition 0.20.3 is bundled in `vendor/xlsx.full.min.js`. Its license is in `vendor/sheetjs-LICENSE.txt`. The bundle is loaded from the project folder. No runtime CDN is required.

- [SheetJS standalone distribution](https://docs.sheetjs.com/docs/installation/standalone/)
- [SheetJS supported formats](https://docs.sheetjs.com/docs/miscellany/formats/)

## Code and subtitle editing

Open **Workspace → Code Studio** or **Subtitle Studio**, or choose **New file** in NEXUS Drive or My Files. Supported uploaded source files can also be opened from Drive or My Files. Edits retain the original workspace item ID. Files must be UTF-8 and at most 2 MB; BOMs and the predominant line ending are retained. Download the file from the editor to use it outside NEXUS.

JavaScript diagnostics use the bundled Acorn 8.15.0 parser. JSON is checked with the browser JSON parser. Other languages receive basic lexical checks, which do not replace a language compiler. Checks are paused above 250,000 characters. HTML preview is a sandboxed rendering with scripts and external resources disabled. Subtitle Studio edits SRT and WebVTT cue times and text, supports shifting and duplication, and offers a raw view for files that cannot be parsed. Acorn is bundled locally with its license in vendor/acorn-LICENSE.txt.

## Code Studio workbench

HTML opens in a live split view. Use Code, Split or Preview to change views, drag the divider to resize, or focus it and use the arrow keys. Markdown, JSON, XML and text also offer local previews. HTML scripts do not run in the preview.

Settings include preview delay, split direction, font and spacing, editor colors, wrapping, line numbers, code overview, diagnostics, suggestions, indentation, guides and column rulers. Preferences and pane size are saved locally. Use Ctrl+F or Ctrl+H to find and replace, Ctrl+Space for suggestions, Ctrl+/ to toggle supported line comments and Ctrl+S to save. Suggestions are based on local text and language keywords.

Subtitle Studio supports cue selection, bulk deletion and duplication, merging, splitting, sorting, importing cues, timing shifts, undo/redo and a playable, scrubbable caption preview. Imported cues are appended to the current file.
