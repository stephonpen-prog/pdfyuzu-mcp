<div align="center">
  <a href="https://pdfyuzu.com/mcp/"><img src="./logo.png" alt="PDFYuzu" width="94"></a>
  <h1>PDFYuzu MCP · Local PDF MCP Server</h1>
  <p><strong>Eight PDF tools for AI assistants, running on your computer.</strong></p>
  <p>Node.js 24+ · Local stdio · No API key · Free for local use</p>
  <p><a href="https://pdfyuzu.com/mcp/install/">Setup in 15 languages</a> · <a href="https://pdfyuzu.com/zh-hans/mcp/install/">中文安装教程</a> · <a href="https://pdfyuzu.com/">Browser tools</a></p>
</div>

Give an MCP client a dedicated folder of working copies. PDFYuzu reads filenames from that folder and saves fresh outputs alongside the inputs. It runs without an HTTP server and does not upload documents.

## Claude PDF tools

Follow the [Claude Desktop guide](https://pdfyuzu.com/mcp/claude/) for macOS and Windows. Back up the existing configuration and merge only the new server entry. After restarting Claude, check for eight tools. Put two disposable copies in `inbox` and ask:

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

For installation without Git, use the [website package and configuration generator](https://pdfyuzu.com/mcp/install/).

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

Restart the client and check that eight tools appear. If Node is missing from the client’s PATH, replace `node` with the absolute path printed by `node -p "process.execPath"`.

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

## Privacy and limits

- Only use trusted working copies. Keep the folder private and tool confirmations enabled. Your AI client may share prompts, filenames and results with its provider.
- Each input is limited to 64 MiB. Process up to 200 PDF pages per operation. Encrypted PDFs are unsupported.
- Compression defaults to repacking. Use `"raster":true` only for scans when you accept losing selectable text, links and forms. Check signatures and annotations after editing.
- Watermarks depend on installed fonts. Use a font that supports your language.

[Report an issue](https://github.com/stephonpen-prog/pdfyuzu-mcp/issues) · [Contact support](mailto:support@pdfyuzu.com). Please omit private documents and credentials.

Free to install and use locally. Copyright PDFYuzu. No warranty.
