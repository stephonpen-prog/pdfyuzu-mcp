import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const folder = mkdtempSync(join(tmpdir(), 'yuzu-demo-'))
const path = name => join(folder, name)
const client = new Client({ name: 'yuzu-demo', version: '1' })
await client.connect(new StdioClientTransport({ command: process.execPath, args: ['server.mjs', folder] }))
async function call(name, args) {
  const response = await client.callTool({ name, arguments: args })
  assert(!response.isError, response.content[0].text)
  const files = JSON.parse(response.content[0].text).outputs.map(o => o.filename)
  console.log(name, args, '→', files)
  return files
}
try {
  const files = ['brief.pdf', 'budget.pdf']
  for (const [i, file] of files.entries()) {
    const doc = await PDFDocument.create()
    const page = doc.addPage([300, 356])
    const font = await doc.embedFont(StandardFonts.HelveticaBold)
    const green = rgb(.06,.26,.19)
    const label = (text,x,y,size) => page.drawText(text,{font,x,y,size,color:green})
    page.drawRectangle({x:0,y:253,width:300,height:103,color:i?rgb(.69,.9,.74):rgb(1,.81,.21)})
    label('ORCHARD   /   0'+(i+1),22,320,12)
    label(i?'Budget':'Project brief',22,273,30)
    if(i) {
      for(const [j,h] of [34,93,67,143,124,201].entries())
        page.drawRectangle({x:25+43*j,y:30,width:30,height:h,color:j===5?green:rgb(.55,.78,.61)})
    } else {
      label('Spring harvest',22,211,18)
      for(const [j,w] of [252,238,167,0,247,219,132].entries())
        if(w) page.drawRectangle({x:22,y:177-j*21,width:w,height:7,color:rgb(.83,.87,.83)})
    }
    writeFileSync(path(file),await doc.save())
  }
  const [merged] = await call('merge_pdf',{files})
  const [marked] = await call('watermark_pdf',{file:merged,text:'DRAFT'})
  assert.equal((await PDFDocument.load(readFileSync(path(marked)))).getPageCount(),2)
  const pictures = await call('pdf_to_images',{file:marked,format:'png'})
  assert.equal(pictures.length,2)
  const canvas = createCanvas(1400,660), c = canvas.getContext('2d')
  c.fillStyle='#103e30';c.fillRect(0,0,1400,660)
  const type = (s,x,y,size,color='#fff')=>{
    c.fillStyle=color;c.font='bold '+size+'px sans-serif';c.fillText(s,x,y)
  }
  c.drawImage(await loadImage('logo.png'),60,58,76,76)
  type('PDFYuzu MCP',152,111,42)
  type('01   Merge',65,228,34,'#ffda59')
  type('brief.pdf  +  budget.pdf',66,270,26)
  type('02   Watermark',65,359,34,'#ffda59')
  type('Stamp both pages with DRAFT',66,401,26)
  type('03   Export',65,490,34,'#ffda59')
  type('One PNG per page',66,532,26)
  for (const [i,name] of pictures.entries())
    c.drawImage(await loadImage(path(name)),565+395*i,108,370,439)
  type('LOCAL OUTPUT     /     2 PAGES',565,602,21,'#b8e7c4')
  writeFileSync(path('demo.png'),canvas.toBuffer('image/png'))
  console.log('Demo and output files:',folder)
} finally { await client.close() }
