#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import {PDFDocument,degrees} from 'pdf-lib'
import {createCanvas} from '@napi-rs/canvas'

const folder=process.argv[2]
if(!folder||!path.isAbsolute(folder))throw Error('Specify an absolute path to a dedicated local folder')
const root=fs.realpathSync(folder)
if(!fs.statSync(root).isDirectory()||root===path.parse(root).root||root===os.homedir())throw Error('Use a dedicated subfolder')
const server=new McpServer({name:'pdfyuzu',version:'1.0.0'})
const file=z.string().max(200).regex(/^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]*\.pdf$/i)
const picture=z.string().max(200).regex(/^[^./\\:\x00-\x1f][^/\\:\x00-\x1f]*\.(png|jpe?g)$/i)
const pages=z.array(z.number().int().positive()).min(1).max(200)
const pdf={file}
function read(name){
 const p=path.join(root,name)
 if(fs.realpathSync(root)!==root||fs.realpathSync(p)!==p||!fs.lstatSync(p).isFile())throw Error('Use regular files in the selected folder')
 const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0))
 try{
  const st=fs.fstatSync(fd)
  if(st.nlink!==1||!st.isFile()||st.size>64*1024**2)throw Error('Use a single regular file up to 64 MiB')
  return fs.readFileSync(fd)
 }finally{fs.closeSync(fd)}
}
function indices(doc,list){
 const count=doc.getPageCount()
 if(!count||(!list&&count>200)||list?.some(i=>i>count))throw Error('Check page numbers (1-based, up to 200 pages per operation)')
 return list?list.map(i=>i-1):doc.getPageIndices()
}
async function append(out,src,list){
 const ids=indices(src,list)
 if(ids.length+out.getPageCount()>200)throw Error('Maximum 200 pages')
 for(const p of await out.copyPages(src,ids))out.addPage(p)
}
let queue=Promise.resolve()
function tool(name,description,inputSchema,run){
 server.registerTool(name,{description:description+'. Use filenames only in the configured directory. Saves new files.',inputSchema},args=>{
  const job=queue.then(async()=>{
   const outputs=[],id=randomUUID().slice(0,12)
   let size=0
   const save=(bytes,ext='pdf')=>{
    size+=bytes.length
    if(size>192*1024**2||fs.realpathSync(root)!==root)throw Error('Output limit or folder changed')
    const filename=name+'-'+id+'-'+(outputs.length+1)+'.'+ext
    fs.writeFileSync(path.join(root,filename),bytes,{flag:'wx',mode:0o600})
    outputs.push({filename,bytes:bytes.length})
   }
   try{
    const info=await run(args,save)
    return {content:[{type:'text',text:JSON.stringify({outputs,info})}]}
   }catch(e){
    return {isError:true,content:[{type:'text',text:JSON.stringify({error:e.code||'Check input format, page numbers, folder permissions and limits. Encrypted PDFs are unsupported.',outputs})}]}
   }
  })
  queue=job.catch(()=>{})
  return job
 })
}
tool('merge_pdf','Merge PDFs in order',{files:z.array(file).min(2).max(30)},async({files},save)=>{
 const out=await PDFDocument.create()
 for(const f of files)await append(out,await PDFDocument.load(read(f)))
 save(await out.save())
})
tool('split_pdf','One PDF per page',pdf,async({file},save)=>{
 const src=await PDFDocument.load(read(file))
 for(const i of indices(src)){
  const out=await PDFDocument.create()
  await append(out,src,[i+1])
  save(await out.save())
 }
})
tool('extract_pages','Extract 1-based pages in supplied order',{file,pages},async({file,pages},save)=>{
 const out=await PDFDocument.create()
 await append(out,await PDFDocument.load(read(file)),pages)
 save(await out.save())
})
tool('rotate_pdf','Rotate clockwise by 90, 180 or 270 degrees, all or selected 1-based pages',{file,pages:pages.optional(),angle:z.union([z.literal(90),z.literal(180),z.literal(270)])},async({file,pages,angle},save)=>{
 const doc=await PDFDocument.load(read(file))
 for(const i of new Set(indices(doc,pages))){
  const p=doc.getPage(i)
  p.setRotation(degrees((p.getRotation().angle+angle)%360))
 }
 save(await doc.save())
})
tool('watermark_pdf','Add translucent centered text using local fonts to every page',{file,text:z.string().trim().min(1).max(100)},async({file,text},save)=>{
 const doc=await PDFDocument.load(read(file))
 const canvas=createCanvas(1600,220),ctx=canvas.getContext('2d')
 ctx.font='bold 142px sans-serif'
 ctx.textAlign='center'
 ctx.textBaseline='middle'
 ctx.fillStyle='#45566a'
 ctx.fillText(text,800,110,1540)
 const mark=await doc.embedPng(canvas.toBuffer('image/png'))
 for(const i of indices(doc)){
  const p=doc.getPage(i),{x,y,width:w,height:h}=p.getCropBox(),width=Math.min(w*.8,h*4),height=width*220/1600
  p.drawImage(mark,{x:x+(w-width)/2,y:y+(h-height)/2,width,height,opacity:.35})
 }
 save(await doc.save())
})
tool('images_to_pdf','One JPG or PNG per page in order',{files:z.array(picture).min(1).max(50)},async({files},save)=>{
 const out=await PDFDocument.create()
 for(const f of files){
  const b=read(f)
  if(/\.png$/i.test(f)&&(b.length<24||b.readUInt32BE(16)*b.readUInt32BE(20)>24000000))throw Error('Image too large')
  const img=await (/\.png$/i.test(f)?out.embedPng(b):out.embedJpg(b))
  const {width,height}=img.scaleToFit(Math.min(img.width,1440),Math.min(img.height,1440))
  out.addPage([width,height]).drawImage(img,{width,height})
 }
 save(await out.save())
})
const assets=pathToFileURL(path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))+'/').href
async function render(bytes,list,scale,consume){
 const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs')
 const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true,standardFontDataUrl:assets+'standard_fonts/',cMapUrl:assets+'cmaps/',cMapPacked:true,wasmUrl:assets+'wasm/',maxImageSize:32000000})
 try{
  const doc=await task.promise
  for(const i of indices({getPageCount:()=>doc.numPages,getPageIndices:()=>Array.from({length:doc.numPages},(_,i)=>i)},list)){
   const p=await doc.getPage(i+1),v=p.getViewport({scale})
   if(v.width*v.height>16000000||Math.max(v.width,v.height)>12000)throw Error('Page too large')
   const canvas=createCanvas(Math.ceil(v.width),Math.ceil(v.height))
   await p.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise
   await consume(canvas,v)
   p.cleanup()
   canvas.width=canvas.height=1
  }
 }finally{await task.destroy()}
}
tool('pdf_to_images','Export pages as PNG or JPG, optional 1-based selection',{file,pages:pages.optional(),format:z.enum(['png','jpg']).default('png')},async({file,pages,format},save)=>{
 await render(read(file),pages,1.5,c=>save(c.toBuffer(format==='png'?'image/png':'image/jpeg'),format))
})
tool('compress_pdf','Repack PDF. Only with explicit user consent use raster=true for lossy scan compression that removes text, links and forms', {file,raster:z.boolean().default(false)},async({file,raster},save)=>{
 const bytes=read(file)
 let doc
 if(raster){
  doc=await PDFDocument.create()
  await render(bytes,undefined,1,async(c,{width,height})=>{
   const img=await doc.embedJpg(c.toBuffer('image/jpeg',65))
   doc.addPage([width,height]).drawImage(img,{width,height})
  })
 }else{
  doc=await PDFDocument.load(bytes,{updateMetadata:false})
  indices(doc)
 }
 const result=await doc.save({useObjectStreams:true})
 if(result.length>=bytes.length)return 'No smaller version, original retained.'
 save(result)
 return {originalBytes:bytes.length,raster}
})
await server.connect(new StdioServerTransport())
