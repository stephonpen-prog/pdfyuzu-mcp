import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const inbox=path.join(os.homedir(),'PDFYuzu-Inbox')
fs.mkdirSync(inbox,{recursive:true,mode:0o700})
if(fs.lstatSync(inbox).isSymbolicLink() || fs.realpathSync(inbox)!==inbox)throw Error('Use a regular PDFYuzu-Inbox folder')
process.argv[2]=inbox
await import('./server.mjs')
