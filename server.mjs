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
import {PDFDocument,degrees,StandardFonts} from 'pdf-lib'
import {createCanvas} from '@napi-rs/canvas'

const folder=process.argv[2]
if(!folder||!path.isAbsolute(folder))throw Error('Specify an absolute path to a dedicated local folder')
const root=fs.realpathSync(folder)
if(!fs.statSync(root).isDirectory()||root===path.parse(root).root||root===os.homedir())throw Error('Use a dedicated subfolder')
const server=new McpServer({name:'pdfyuzu',version:'1.1.0'})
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
 const task=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useSystemFonts:true,standardFontDataUrl:assets+'standard_fonts/',cMapUrl:assets+'cmaps/',cMapPacked:true,wasmUrl:assets+'wasm/',stopAtErrors:true,maxImageSize:32000000})
 try{
  const doc=await task.promise
  for(const i of indices({getPageCount:()=>doc.numPages,getPageIndices:()=>Array.from({length:doc.numPages},(_,i)=>i)},list)){
   const p=await doc.getPage(i+1),v=p.getViewport({scale})
   if(v.width*v.height>16000000||Math.max(v.width,v.height)>12000)throw Error('Page too large')
   const canvas=createCanvas(Math.ceil(v.width),Math.ceil(v.height))
   await p.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise
   await consume(canvas,v,i+1)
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

const paper=z.enum(['A3','A4','A5','Letter','Legal']).default('A4')
function geometry(p){
 const {x,y,width:w,height:h}=p.getCropBox()
 const angle=(p.getRotation().angle%360+360)%360
 const matrix={0:[1,0,0,1,-x,-y],90:[0,-1,1,0,-y,x+w],180:[-1,0,0,-1,x+w,y+h],270:[0,1,-1,0,y+h,-x]}[angle]
 if(!matrix||!(w>0&&h>0))throw Error('Invalid page geometry')
 return {w:angle%180?h:w,h:angle%180?w:h,angle,matrix,box:{left:x,bottom:y,right:x+w,top:y+h}}
}
tool('number_pdf','Number pages from a 1-based physical startPage, starting at firstNumber. Skipped pages stay in the output',{
 file,startPage:z.number().int().min(1).max(200).default(1),firstNumber:z.number().int().min(0).max(999999).default(1),position:z.enum(['top','bottom']).default('bottom')
},async({file,startPage,firstNumber,position},save)=>{
 const d=await PDFDocument.load(read(file)),font=await d.embedFont(StandardFonts.Helvetica)
 if(startPage>d.getPageCount())throw Error()
 for(const i of indices(d).slice(startPage-1)){
  const page=d.getPage(i),{w,h,matrix:[a,b,c,e,tx,ty],angle}=geometry(page)
  const text=String(firstNumber+i-startPage+1),size=Math.min(13,w/14,h/18)
  const u=(w-font.widthOfTextAtSize(text,size))/2-tx,v=(position==='top'?h-2.25*size:1.5*size)-ty
  page.drawText(text,{font,size,x:a*u+b*v,y:c*u+e*v,rotate:degrees(angle)})
 }
 save(await d.save())
})
async function impose({file,paper,landscape,binding},save){
 const source=await PDFDocument.load(read(file)),out=await PDFDocument.create()
 const n=indices(source).length,total=Math.ceil(n/4)*4
 const size={A3:[841.89,1190.55],A4:[595.28,841.89],A5:[419.53,595.28],Letter:[612,792],Legal:[612,1008]}[paper]
 const [W,H]=binding||landscape?size.reverse():size,rows=[]
 if(binding){
  for(let k=0;k<total/4;k++)rows.push([total-2*k,1+2*k],[2+2*k,total-1-2*k])
 }else for(let i=1;i<=n;i++)rows.push([i])
 for(const row of rows){
  const dest=out.addPage([W,H]),slot=W/row.length
  if(binding==='right')row.reverse()
  for(const [j,num] of row.entries()){
   if(num>n)continue
   const p=source.getPage(num-1)
   if(!p.node.Contents())continue
   const {w,h,matrix,box}=geometry(p),scale=Math.min(slot/w,H/h)
   const art=await out.embedPage(p,box,matrix)
   dest.drawPage(art,{x:j*slot+(slot-w*scale)/2,y:(H-h*scale)/2,xScale:scale,yScale:scale})
  }
 }
 save(await out.save())
 return {paper,outputPages:rows.length,blankSlots:binding?total-n:0}
}
tool('booklet_pdf','Impose two pages per landscape sheet side for duplex short-edge printing. Paper is the unfolded sheet. Pads with blanks. Forms and comments are omitted',{file,paper,binding:z.enum(['left','right']).default('left')},impose)
tool('resize_pdf','Fit and center pages proportionally on uniform paper. Forms and comments are omitted',{file,paper,landscape:z.boolean().default(false)},impose)
const fraction=z.number().min(0).max(1)
const mask=z.object({page:z.number().int().min(1).max(200),x:fraction,y:fraction,width:fraction.positive(),height:fraction.positive()})
tool('redact_pdf','Rasterize every page and permanently black out only explicitly confirmed rectangles. Never guess regions. Each page is 1-based. x,y,width,height are fractions of the displayed page from its top-left. Remove text layer, forms and metadata. Visually verify before sharing',{
 file,regions:z.array(mask).min(1).max(500),confirmed:z.literal(true)
},async({file,regions},save)=>{
 const out=await PDFDocument.create({updateMetadata:false})
 if(regions.some(r=>r.x+r.width>1||r.y+r.height>1))throw Error()
 await render(read(file),undefined,2,async(c,v,page)=>{
  const ctx=c.getContext('2d')
  ctx.fillStyle='#000'
  for(const r of regions.filter(r=>r.page===page)){
   const x=Math.floor(r.x*v.width),y=Math.floor(r.y*v.height)
   ctx.fillRect(x,y,Math.ceil((r.x+r.width)*v.width)-x,Math.ceil((r.y+r.height)*v.height)-y)
  }
  const image=await out.embedPng(c.toBuffer('image/png'))
  const width=v.width/2,height=v.height/2
  out.addPage([width,height]).drawImage(image,{width,height})
 })
 if(regions.some(r=>r.page>out.getPageCount()))throw Error()
 save(await out.save())
 return {regions:regions.length,reviewRequired:true}
})
await server.connect(new StdioServerTransport())
