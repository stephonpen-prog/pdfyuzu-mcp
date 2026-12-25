# PDFYuzu MCP 1.0.0

Local stdio MCP server for Node.js 24+. Install in a new folder using
`npm install --prefix . https://pdfyuzu.com/downloads/pdfyuzu-mcp-1.0.0.tgz`.
Configure the client to run Node with two absolute arguments: the installed
node_modules/pdfyuzu-mcp/server.mjs and an existing dedicated input/output
folder. See https://pdfyuzu.com/mcp/install/ for a configuration generator.

Only put trusted working copies in that folder. Do not share the folder with
untrusted writers. Inputs are plain filenames, never paths. New files are
created in the same folder. There is no HTTP listener or document upload;
your client may send prompts, filenames and tool results to its provider.
Keep tool confirmations enabled. Verify output before use, especially signatures,
annotations and forms. Up to 64 MiB per input and 200 processed PDF pages.
Use installed fonts for non-Latin watermark text.

- merge_pdf {files:["a.pdf","b.pdf"]}
- split_pdf {file:"a.pdf"}
- extract_pages {file:"a.pdf",pages:[2,1]}
- rotate_pdf {file:"a.pdf",angle:90,pages:[1]}
- watermark_pdf {file:"a.pdf",text:"DRAFT"}
- images_to_pdf {files:["a.jpg","b.png"]}
- pdf_to_images {file:"a.pdf",format:"jpg",pages:[1]}
- compress_pdf {file:"a.pdf"} repacks and only writes smaller results.
  Optional raster:true for scans flattens content and loses selectable text.

Free to install and use locally. Copyright PDFYuzu. No warranty.
