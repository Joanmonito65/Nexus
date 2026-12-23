# NEXUS File Converter

Open **Tools → File Converter**. Add files with the picker or drag them into the drop area. Select one or more compatible outputs per file, then convert. Download results individually or as a ZIP. Files and results stay in the open tab and are not added to the workspace.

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

Document conversions extract plain text and create basic documents. Formatting, images and layout are not preserved. Text-to-PDF pages are raster images, so the text is not selectable. Spreadsheet conversions can lose formatting, macros, formulas or features unsupported by the destination. CSV, TSV and JSON use the first sheet. HTML and XML conversion extracts text. SVG output embeds a raster image. GIF output is a single quantized frame. TIFF input supports uncompressed 8-bit RGB or grayscale only.

Media support varies by browser and codec. Media recording runs in real time, and video audio capture depends on the browser. Browser decoding may resample audio. Higher bit depth cannot restore detail missing from the source. Image conversion keeps the original dimensions by default and can resize to a selected maximum side. Limits include 20 files, 30 MB per file, 40 megapixels per image and 16 megapixels for GIF output. PDF input and arbitrary file formats are unsupported.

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
