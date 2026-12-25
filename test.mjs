import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {PDFDocument} from 'pdf-lib'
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
 assert.equal((await client.listTools()).tools.length,8)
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
 fs.symlinkSync(p(file),p('link.pdf'))
 fs.writeFileSync(p('bad.pdf'),'bad')
 for(const f of ['bad.pdf','link.pdf','../a.pdf',p(file),'missing.pdf'])await call('split_pdf',{file:f},true)
 await call('extract_pages',{file,pages:[5]},true)
 assert(fs.readFileSync(p(file)).equals(original))
 console.log('8 tools + 6 failures PASS')
}finally{await client.close();fs.rmSync(root,{recursive:true,force:true})}
