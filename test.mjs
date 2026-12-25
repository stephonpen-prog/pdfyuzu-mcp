import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {PDFDocument,degrees} from 'pdf-lib'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'pdfyuzu-')))
const p=n=>path.join(root,n),file='a.pdf'
const client=new Client({name:'test',version:'1'})
const command=process.argv[2]||process.execPath
await client.connect(new StdioClientTransport({command,args:[...(process.argv[2]?[]:['server.mjs']),root],stderr:'inherit'}))
try{
 const d=await PDFDocument.create()
 for(let i=0;i<4;i++)d.addPage([300+i*20,400]).drawText('Test '+i)
 const original=Buffer.from(await d.save({useObjectStreams:false}))
 fs.writeFileSync(p(file),original)
 fs.copyFileSync(p(file),p('二.pdf'))
 const canvas=createCanvas(500,500),ctx=canvas.getContext('2d')
 ctx.fillStyle='blue';ctx.fillRect(0,0,500,500)
 for(let i=0;i<5000;i++){ctx.fillStyle='red';ctx.fillRect(i%500,i*i%499,1,1)}
 fs.writeFileSync(p('x.png'),canvas.toBuffer('image/png'))
 fs.writeFileSync(p('y.jpg'),canvas.toBuffer('image/jpeg',99))
 assert.equal((await client.listTools()).tools.length,12)
 async function call(name,args,fail=false){
  const r=await client.callTool({name,arguments:args})
  assert.equal(!!r.isError,fail,r.content[0].text)
  if(fail)return
  const {outputs}=JSON.parse(r.content[0].text)
  console.log(name,outputs.length)
  return outputs.map(x=>x.filename)
 }
 const pdf=async f=>PDFDocument.load(fs.readFileSync(p(f)))
 const first=async(...args)=>pdf((await call(...args))[0])
 assert.equal((await first('merge_pdf',{files:[file,'二.pdf']})).getPageCount(),8)
 const split=await call('split_pdf',{file})
 assert.equal(split.length,4)
 for(const f of split)assert.equal((await pdf(f)).getPageCount(),1)
 assert.deepEqual((await first('extract_pages',{file,pages:[4,1]})).getPages().map(x=>x.getWidth()),[360,300])
 assert.deepEqual((await first('rotate_pdf',{file,angle:90,pages:[2]})).getPages().map(x=>x.getRotation().angle),[0,90,0,0])
 const [small]=await call('compress_pdf',{file})
 assert(fs.statSync(p(small)).size<original.length)
 assert.equal((await pdf(small)).getPageCount(),4)
 const [images]=await call('images_to_pdf',{files:['x.png','y.jpg']})
 assert.equal((await pdf(images)).getPageCount(),2)
 await call('compress_pdf',{file:images,raster:true})
 const [mark]=await call('watermark_pdf',{file,text:'DRAFT'})
 async function image(f,format='png'){
  const [name]=await call('pdf_to_images',{file:f,format,pages:[1]})
  return loadImage(p(name))
 }
 const a=await image(file),b=await image(mark)
 assert.equal(a.width,450)
 ctx.drawImage(a,0,0)
 const region=()=>Buffer.from(ctx.getImageData(0,250,450,100).data)
 const before=region()
 ctx.drawImage(b,0,0)
 assert(!before.equals(region()))
 assert.equal((await image(images,'jpg')).width,750)
 const src=await PDFDocument.create()
 src.setTitle('SECRET')
 for(let i=1;i<=5;i++){
  const page=src.addPage([300,400]);page.drawText('SECRET'+i,{x:95,y:190,size:16})
  if(i===5)page.setRotation(degrees(90))
 }
 const sample='layout.pdf'
 fs.writeFileSync(p(sample),await src.save())
 async function inspect(name,args){
  const [f]=await call(name,args)
  const {getDocument}=await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task=getDocument({data:new Uint8Array(fs.readFileSync(p(f))),useSystemFonts:true})
  try{
   const doc=await task.promise,rows=[]
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i)
    const text=(await page.getTextContent()).items.map(x=>x.str.trim()).filter(Boolean)
    rows.push(text)
   }
   return {rows,f}
  }finally{await task.destroy()}
 }
 const numbered=await inspect('number_pdf',{file:sample,startPage:3,firstNumber:9,position:'top'})
 assert.deepEqual(numbered.rows,[['SECRET1'],['SECRET2'],['SECRET3','9'],['SECRET4','10'],['SECRET5','11']])
 for(const binding of ['left','right']){
  const {rows,f}=await inspect('booklet_pdf',{file:sample,binding})
  assert.deepEqual(rows.map(row=>row.join('')),['SECRET1','SECRET2','SECRET3',binding==='left'?'SECRET4SECRET5':'SECRET5SECRET4'])
  assert.equal((await pdf(f)).getPage(0).getWidth(),841.89)
 }
 const scaled=await inspect('resize_pdf',{file:sample,paper:'Letter',landscape:true})
 assert.deepEqual(scaled.rows,Array.from({length:5},(_,i)=>['SECRET'+(i+1)]))
 for(const page of (await pdf(scaled.f)).getPages())assert.deepEqual(page.getSize(),{width:792,height:612})
 const area={page:1,x:.2,y:.35,width:.6,height:.3}
 const args={file:sample,regions:[area,{...area,page:5}],confirmed:true}
 const red=await inspect('redact_pdf',args)
 assert.deepEqual(red.rows,[[],[],[],[],[]])
 assert.equal((await pdf(red.f)).getTitle(),undefined)
 const pics=await call('pdf_to_images',{file:red.f,pages:[1,2,5]})
 for(const [i,f] of pics.entries()){
  const pic=await loadImage(p(f)),cx=createCanvas(pic.width,pic.height).getContext('2d')
  cx.drawImage(pic,0,0)
  assert.equal(cx.getImageData(3,3,1,1).data[0],255)
  const rgb=cx.getImageData(pic.width*.25,pic.height*.4,1,1).data
  assert.equal(rgb[0],i===1?255:0)
 }
 await call('redact_pdf',{...args,confirmed:false},true)
 await call('redact_pdf',{...args,regions:[{...area,page:6}]},true)
 await call('redact_pdf',{...args,regions:[{...area,x:.8}]},true)
 await call('number_pdf',{file,startPage:5},true)
 await call('booklet_pdf',{file,binding:'unknown'},true)
 await call('resize_pdf',{file,paper:'invalid'},true)
 fs.symlinkSync(p(file),p('link.pdf'))
 fs.writeFileSync(p('bad.pdf'),'bad')
 for(const f of ['bad.pdf','link.pdf','../a.pdf',p(file),'missing.pdf'])await call('split_pdf',{file:f},true)
 await call('extract_pages',{file,pages:[5]},true)
 assert(fs.readFileSync(p(file)).equals(original))
 console.log('12 tools + 12 failures PASS')
}finally{await client.close();fs.rmSync(root,{recursive:true,force:true})}
