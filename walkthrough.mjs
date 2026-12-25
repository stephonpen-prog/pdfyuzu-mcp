import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {PDFDocument,rgb,StandardFonts} from 'pdf-lib'
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
const home=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'review-')))
const client=new Client({name:'review',version:'1.1.0'})
const dir=path.join(home,'PDFYuzu-Inbox'),file='sample.pdf'
const logo=await loadImage('logo.png')
await client.connect(new StdioClientTransport({command:process.execPath,args:['launch.mjs'],env:{HOME:home,PATH:process.env.PATH}}))
try{
 const tools=(await client.listTools()).tools
 assert.equal(tools.length,12)
 const d=await PDFDocument.create(),font=await d.embedFont(StandardFonts.HelveticaBold)
 for(let i=1;i<=5;i++){
  const page=d.addPage([300,400])
  const green=rgb(.04,.28,.21)
  page.drawRectangle({x:0,y:280,width:300,height:120,color:green})
  page.drawText('ORCHARD   /   0'+i,{font,size:24,x:30,y:328,color:rgb(1,.87,.3)})
  page.drawText('Review copy',{size:20,font,x:30,y:235,color:green})
  page.drawText('ID: 000'+i,{size:17,font,x:42,y:190,color:green})
  page.drawText('Synthetic data',{size:14,x:30,y:100,color:green})
 }
 const bytes=await d.save()
 for(const f of [file,'copy.pdf'])fs.writeFileSync(path.join(dir,f),bytes)
 const regions=[{page:1,x:.1,y:.45,width:.45,height:.1}]
 const cases=[
 ['Merge two files','merge_pdf',{files:[file,'copy.pdf']},10,6],
 ['Start numbering on page 3','number_pdf',{file,startPage:3,firstNumber:1},5,3],
 ['Fold A4 sheets to A5','booklet_pdf',{file,paper:'A4',binding:'left'},4,4],
 ['Center on landscape Letter','resize_pdf',{file,paper:'Letter',landscape:true},5,1],
 ['Redact the confirmed ID area','redact_pdf',{file,regions,confirmed:true},5,1],
 ['Reject an out-of-folder path','split_pdf',{file:'../sample.pdf'},0],
 ['Reject an invalid page','number_pdf',{file,startPage:6},0],
 ['Require mask confirmation','redact_pdf',{file,regions,confirmed:false},0]
 ]
 for(const [i,[title,name,args,count,index]] of cases.entries()){
  const before=fs.readdirSync(dir)
  const result=await client.callTool({name,arguments:args})
  assert.equal(!!result.isError,!count)
  const c=createCanvas(1440,810),ctx=c.getContext('2d')
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  const text=(s,x,y,size,color='#183b32',bold='')=>{ctx.fillStyle=color;ctx.font=bold+' '+size+'px Arial';ctx.fillText(s,x,y,790)}
  rect(0,0,1440,810,'#fafaf4');rect(880,0,560,810,'#e2eee6')
  ctx.drawImage(logo,60,48,65,65)
  text('PDFYuzu    /    MCP 1.1.0',145,92,30,'#184335','bold')
  text('0'+(i+1)+'   /   08      •      LOCAL STDIO     /     SDK TEST',64,185,23)
  text(title,60,265,46,'#103e30','bold')
  text(name,64,345,34,'#116b4a','bold')
  const lines=JSON.stringify(args).split(/,(?=")/)
  lines.forEach((l,j)=>text(l+(j===lines.length-1?'':','),65,395+j*32,23))
  if(count){
   const output=JSON.parse(result.content[0].text).outputs[0]
   const task=getDocument({data:new Uint8Array(fs.readFileSync(path.join(dir,output.filename))),useSystemFonts:true})
   const doc=await task.promise
   assert.equal(doc.numPages,count)
   const page=await doc.getPage(index),v=page.getViewport({scale:1}),view=page.getViewport({scale:Math.min(460/v.width,610/v.height)})
   const preview=createCanvas(Math.ceil(view.width),Math.ceil(view.height))
   await page.render({canvasContext:preview.getContext('2d'),viewport:view}).promise
   ctx.drawImage(preview,1160-preview.width/2,395-preview.height/2)
   text('OUTPUT    /    PAGE '+index+' OF '+count,985,754,22)
   text(output.filename+'   •   '+output.bytes+' bytes',64,674,23)
   await task.destroy()
  }else{
   assert.deepEqual(fs.readdirSync(dir),before)
   text('Request rejected',951,372,40,'#184335','bold')
   text('isError = true',952,430,30)
   text('No file created',952,479,30)
  }
  text('PASS    /    '+(count?count+' output pages verified':'No output written'),64,743,29,'#116b4a','bold')
  fs.writeFileSync(path.join(home,'case'+i+'.png'),c.toBuffer('image/png'))
  console.log('PASS',name,count)
 }
 const ff=spawnSync('ffmpeg',['-loglevel','error','-y','-framerate','1/6','-start_number','0','-i',home+'/case%d.png','-vf','fps=24','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','walkthrough.mp4'],{stdio:'inherit'})
 assert.equal(ff.status,0)
}finally{await client.close();fs.rmSync(home,{recursive:true,force:true})}
