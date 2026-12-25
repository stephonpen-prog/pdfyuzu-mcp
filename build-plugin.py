"""Build the local macOS arm64 package from a clean npm ci working tree."""
import hashlib, json, pathlib, subprocess, zipfile
from pathlib import Path
assert subprocess.check_output(['node','-p','process.platform+"-"+process.arch'],text=True).strip()=='darwin-arm64'
version=json.loads(Path('package.json').read_text())['version']
name='pdfyuzu-codex-'+version+'-mac-arm64.zip'
manifest={'$schema':'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json','name':'pdfyuzu','version':version,'description':'Twelve local PDF tools for macOS on Apple silicon. Requires Node.js 24+.','extensions':{'com.openai':{'requires_local_executor':True}}}
launch={'$schema':'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json','mcpServers':{'pdfyuzu':{'type':'stdio','command':'node','args':['${PLUGIN_ROOT}/launch.mjs'],'cwd':'${PLUGIN_ROOT}'}}}
with zipfile.ZipFile(name,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
 for f in ['server.mjs','package.json','package-lock.json','test.mjs','logo.png','README.md','launch.mjs','demo.mjs','demo.png']:
  z.write(f)
 z.writestr('plugin.json',json.dumps(manifest,indent=2))
 z.writestr('mcp.json',json.dumps(launch,indent=2))
 z.write('SKILL.md','skills/pdfyuzu/SKILL.md')
 for p in sorted(Path('node_modules').rglob('*')):
  if not p.is_file() or p.is_symlink() or any(t.startswith('.') for t in p.parts):continue
  if p.name.endswith(('.map','.d.ts','.d.cts','.d.mts')):continue
  if p.parts[1]=='pdfjs-dist' and p.parts[2] not in ('standard_fonts','cmaps','wasm','package.json','LICENSE','README.md') and str(p) not in ('node_modules/pdfjs-dist/legacy/build/pdf.mjs','node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'):continue
  if p.parts[1]=='pdf-lib' and p.parts[2] in ('src','ts3.4','dist','es'):continue
  z.write(p)
digest=hashlib.sha256(Path(name).read_bytes()).hexdigest()
Path(name+'.sha256').write_text(digest+'  '+name+'\n')
print(name,Path(name).stat().st_size,digest)
