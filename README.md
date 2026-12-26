<div align="center">
  <a href="https://pdfyuzu.com/mcp/"><img src="./logo.png" alt="PDFYuzu" width="94"></a>
  <h1>PDFYuzu MCP · Local PDF MCP Server</h1>
  <p><strong>Twelve PDF tools for AI assistants, running on your computer.</strong></p>
  <p>Node.js 24+ · Local stdio · No API key · Free for local use</p>
  <p><a href="https://pdfyuzu.com/mcp/install/">Setup in 15 languages</a> · <a href="https://pdfyuzu.com/zh-hans/mcp/install/">中文安装教程</a> · <a href="https://pdfyuzu.com/">Browser tools</a></p>
</div>

Give an MCP client a dedicated folder of working copies. PDFYuzu reads filenames from that folder and saves fresh outputs alongside the inputs. It runs without an HTTP server and does not upload documents.

## Codex installation · v1.1.0

[Download the Apple silicon Mac package](./pdfyuzu-codex-1.1.0-mac-arm64.zip) · [SHA-256](./pdfyuzu-codex-1.1.0-mac-arm64.zip.sha256)

Requires Node.js 24+ and Codex CLI. Download both files into the same folder, open a terminal there and run:

```sh
shasum -a 256 -c pdfyuzu-codex-1.1.0-mac-arm64.zip.sha256
unzip pdfyuzu-codex-1.1.0-mac-arm64.zip -d pdfyuzu-1.1.0
cd pdfyuzu-1.1.0
npm test
codex mcp add pdfyuzu -- "$(node -p process.execPath)" "$PWD/launch.mjs"
codex mcp get pdfyuzu
```

Stop if verification fails. Keep the extracted directory in place. Open a fresh Codex session. The launcher creates ~/PDFYuzu-Inbox on first use. To remove the connection run `codex mcp remove pdfyuzu`. The command registers the MCP server only. The plugin ZIP also includes the desktop manifest and skill for compatible hosts. It is independently distributed, with no directory approval claimed.

For other systems use the Git checkout below and run the same Codex registration command from its root after npm ci. Native dependencies must support your system. Rebuild the Mac ZIP with Python 3 and `python3 build-plugin.py` after a clean npm ci on Apple silicon.

## Claude PDF tools

Follow the [Claude Desktop guide](https://pdfyuzu.com/mcp/claude/) for macOS and Windows. Back up the existing configuration and merge only the new server entry. After restarting Claude, check for twelve tools. Put two disposable copies in `inbox` and ask:

> Merge a.pdf and b.pdf in that order.

Confirm that the proposed call is `merge_pdf` with `{"files":["a.pdf","b.pdf"]}`. Check the new PDF in the same folder. Your AI provider may receive the prompt, filenames and tool responses. For a client-independent check, run `npm test`.

## PDF automation for developers

[Read the workflow guide in 15 languages](https://pdfyuzu.com/mcp/developers/). The [Node.js example](./demo.mjs) connects over stdio and passes the returned filename from each step to the next. Check `response.isError` before parsing the output. Generated names change on each run.

> Merge brief.pdf followed by budget.pdf. Stamp both pages with DRAFT, then export each watermarked page as a PNG.

![Two sample PDFs merged, stamped DRAFT and exported by PDFYuzu MCP](./demo.png)

Run `node demo.mjs` after setup to reproduce the preview. The [demo](./demo.mjs) creates synthetic PDFs in a new temporary folder, calls three tools over stdio, verifies the page and image counts, then prints the output location. No AI account required.

## Install from GitHub

With Node.js 24+ and Git installed, run these commands in a terminal.

```sh
git clone https://github.com/stephonpen-prog/pdfyuzu-mcp.git
cd pdfyuzu-mcp
npm ci
mkdir inbox
npm test
node demo.mjs
```

The separate website installer may supply the earlier eight-tool build. Use this repository or the attached v1.1.0 ZIP for all twelve tools.

## Connect a local MCP client

In clients using the `mcpServers` format, replace both example paths with absolute paths on your machine. On Windows, use forward slashes such as `C:/Tools/pdfyuzu-mcp/inbox`. If your settings already have `mcpServers`, merge only the `pdfyuzu` entry.

```json
{
  "mcpServers": {
    "pdfyuzu": {
      "command": "node",
      "args": [
        "/absolute/path/pdfyuzu-mcp/server.mjs",
        "/absolute/path/pdfyuzu-mcp/inbox"
      ]
    }
  }
}
```

Restart the client and check that twelve tools appear. If Node is missing from the client’s PATH, replace `node` with the absolute path printed by `node -p "process.execPath"`.

## Tool reference

Use plain filenames. Page numbers start at 1. Each result includes new filenames and byte counts. Pass the returned filename to the next step.

| Tool | Example input | Result |
| --- | --- | --- |
| `merge_pdf` | `{"files":["a.pdf","b.pdf"]}` | One PDF in input order |
| `split_pdf` | `{"file":"a.pdf"}` | One PDF per page |
| `extract_pages` | `{"file":"a.pdf","pages":[2,1]}` | Selected pages in the requested order |
| `rotate_pdf` | `{"file":"a.pdf","angle":90,"pages":[1]}` | Clockwise rotation by 90, 180 or 270 degrees |
| `watermark_pdf` | `{"file":"a.pdf","text":"DRAFT"}` | Translucent text on every page |
| `images_to_pdf` | `{"files":["a.jpg","b.png"]}` | One page per image |
| `pdf_to_images` | `{"file":"a.pdf","format":"jpg","pages":[1]}` | JPG or PNG files |
| `compress_pdf` | `{"file":"a.pdf"}` | A new file only if smaller |
| `number_pdf` | `{"file":"a.pdf","startPage":3,"firstNumber":1,"position":"bottom"}` | Keep first two pages unnumbered |
| `booklet_pdf` | `{"file":"a.pdf","paper":"A4","binding":"left"}` | A4 landscape sheets for folding to A5 |
| `resize_pdf` | `{"file":"a.pdf","paper":"Letter","landscape":true}` | Center, scale and preserve proportions |
| `redact_pdf` | `{"file":"a.pdf","confirmed":true,"regions":[{"page":1,"x":0.1,"y":0.2,"width":0.3,"height":0.1}]}` | Black out user-confirmed rectangles in a new image-only PDF |

Use A3, A4, A5, Letter or Legal. Booklets pad to a multiple of four. Print double-sided, flip on short edge. Layout tools omit interactive forms and comments. Redaction coordinates are fractions of the visible page measured from the top left after rotation. Never copy example masks onto sensitive files. Review each rectangle first and inspect every exported page. Unmarked information remains visible. All text layers and interactive fields are discarded. The original remains unchanged.

## Privacy and limits

- Only use trusted working copies. Keep the folder private and tool confirmations enabled. Your AI client may share prompts, filenames and results with its provider.
- Each input is limited to 64 MiB. Process up to 200 PDF pages per operation. Encrypted PDFs are unsupported.
- Compression defaults to repacking. Use `"raster":true` only for scans when you accept losing selectable text, links and forms. Check signatures and annotations after editing.
- Watermarks depend on installed fonts. Use a font that supports your language.

[Report an issue](https://github.com/stephonpen-prog/pdfyuzu-mcp/issues) · [Contact support](mailto:support@pdfyuzu.com). Please omit private documents and credentials.

Free to install and use locally. Copyright PDFYuzu. No warranty.


## Print layout checks

- Before running `booklet_pdf`, [preview sheet order for left or right binding](https://pdfyuzu.com/guides/a5-booklet-on-a4/). Ten pages need three duplex sheets and two blank positions. Print one PDF page per side with short-edge flipping and disable booklet mode on the printer.
- For `resize_pdf`, [check how Letter pages fit A4 without cropping](https://pdfyuzu.com/guides/resize-to-a4-without-cropping/). Keep the original if you need forms or comments.

Both guides are available in 15 languages.


For a single-sided printer, [test manual duplex printing on four pages](https://pdfyuzu.com/guides/manual-duplex/) before printing the entire file. To keep slides in reading order without folding, use the [browser handout layout](https://pdfyuzu.com/guides/four-slides-handout/). Both workflows run in the browser and do not require installing the MCP server.

## Browser or local MCP?

For a one-off merge, try the browser with two sample pages. For repeat jobs, give the local server a folder of copies. The 45 browser tools and the 12 MCP tools cover different tasks. Your AI client may send prompts or tool results to its provider.

[English](https://pdfyuzu.com/choose-pdf-tools/) · [Bahasa Indonesia](https://pdfyuzu.com/id/choose-pdf-tools/) · [हिन्दी](https://pdfyuzu.com/hi/choose-pdf-tools/) · [Português](https://pdfyuzu.com/pt/choose-pdf-tools/) · [简体中文](https://pdfyuzu.com/zh-hans/choose-pdf-tools/) · [繁體中文](https://pdfyuzu.com/zh-hant/choose-pdf-tools/) · [Español](https://pdfyuzu.com/es/choose-pdf-tools/) · [Français](https://pdfyuzu.com/fr/choose-pdf-tools/) · [Deutsch](https://pdfyuzu.com/de/choose-pdf-tools/) · [Italiano](https://pdfyuzu.com/it/choose-pdf-tools/) · [日本語](https://pdfyuzu.com/ja/choose-pdf-tools/) · [한국어](https://pdfyuzu.com/ko/choose-pdf-tools/) · [Türkçe](https://pdfyuzu.com/tr/choose-pdf-tools/) · [Русский](https://pdfyuzu.com/ru/choose-pdf-tools/) · [العربية](https://pdfyuzu.com/ar/choose-pdf-tools/)
