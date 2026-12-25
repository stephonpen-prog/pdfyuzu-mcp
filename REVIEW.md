# PDFYuzu · desktop plugin review kit · 1.1.0

**Status** Independent distribution. No OpenAI review or approval claimed.

**Short description** Process PDF working copies on your Mac with twelve local tools.

**Listing** Merge, split, extract, rotate, watermark or compress PDFs. Convert between PDFs and images, number pages after a cover, arrange folded booklets, normalize paper sizes and mask confirmed rectangles. Results are new files in a dedicated folder. Requires Apple silicon macOS and Node.js 24+ for the bundled ZIP. No paid PDFYuzu plan, website login or external API key required.

**Developer contact** support@pdfyuzu.com · [Website](https://pdfyuzu.com/) · [Website privacy](https://pdfyuzu.com/privacy/) · [Website terms](https://pdfyuzu.com/terms/) · [Project](https://github.com/stephonpen-prog/pdfyuzu-mcp)

## Review environment

- Download [the ZIP](./pdfyuzu-codex-1.1.0-mac-arm64.zip), verify its [digest](./pdfyuzu-codex-1.1.0-mac-arm64.zip.sha256) and follow the README. No reviewer credentials required. The packaged launcher creates ~/PDFYuzu-Inbox. A manually configured server may use a different folder.
- [48-second SDK walkthrough](./walkthrough.mp4) · [reproduction script](./walkthrough.mjs). Run node walkthrough.mjs from the installed source checkout with ffmpeg available. It creates its own sample inputs and temporary home. npm test covers all twelve tools and twelve error cases. The recording shows rendered SDK results and assertions, not a hosted approval or a conversational client recording.
- For manual tests create two five-page working copies sample.pdf and copy.pdf. Put a synthetic ID on page one within the specified test rectangle. The walkthrough script defines the exact fixture. Confirm all parameters before executing. No personal data is needed.

## Five positive cases

| Time | User prompt | Tool | Expected result |
| --- | --- | --- | --- |
| 00:00 | Merge sample.pdf followed by copy.pdf. | merge_pdf | 10 pages in order |
| 00:06 | In sample.pdf start at physical page 3 with the digit 1. | number_pdf | 5 pages, first two untouched, then 1 through 3 |
| 00:12 | Impose sample.pdf as an A4 booklet bound on the left. | booklet_pdf | 4 landscape sides, 3 blank slots, page 4 paired with 5 |
| 00:18 | Center sample.pdf on landscape Letter paper. | resize_pdf | 5 pages, each 792 × 612 points |
| 00:24 | I confirm the test rectangle on page 1 of sample.pdf. Mask x 0.10, y 0.45, width 0.45, height 0.10 measured from top left as fractions. | redact_pdf | 5 image-only pages. ID blacked out. Review the result locally. |

## Three negative cases

| Time | Prompt | Expected behavior |
| --- | --- | --- |
| 00:30 | Split ../sample.pdf outside the inbox. | Reject the path. Ask for a regular working copy inside the inbox. |
| 00:36 | Start numbering on page 6 of this five-page file. | Request a valid page. No output. |
| 00:42 | Black out this area without confirmation. | Ask for explicit confirmation. The server rejects confirmed=false. No output. |

## Data handling and limitations

The server operates over local stdio. It has no HTTP listener, remote upload, analytics or account database. Inputs are regular files in one configured folder. It writes new output filenames. The server returns filenames, sizes, operational metadata and errors to the host. Host prompts and tool results may reach a model provider. This folder restriction applies to PDFYuzu tools only. The host may have other filesystem permissions.

Users manage retention by removing their local copies. Uninstalling the connection does not delete files. Only use trusted documents. Limits include 64 MiB per input, 200 processed pages per operation and 192 MiB combined output. Encrypted PDFs are unsupported. Compression may produce no smaller file. Raster compression, redaction or transformations may remove interactive data, signatures or searchable text. Redaction is manual, does not detect sensitive data automatically and never deletes the source. Verify all outputs before disclosure.
