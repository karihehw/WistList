import {registry} from './registry.mjs';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('./public/', import.meta.url);
const {name,gifts} = JSON.parse(readFileSync(new URL('wishlist.json',root)));
const ids = new Set(gifts.map(g=>g.id));
if (!name?.trim() || !ids.size || ids.size !== gifts.length ||
    gifts.some(g=>!(/^[a-z0-9-]+$/.test(g.id) && typeof g.id === 'string' && g.name?.trim() &&
      (g.object===undefined || Number.isInteger(g.object) && g.object>=0 && g.object<20) &&
      (g.image ? /^[a-z0-9_-]+\.(png|webp)$/i.test(g.image) : Number.isInteger(g.sprite) && g.sprite>=0 && g.sprite<=13))))
  throw Error('Check the name, unique gift IDs, and illustrations in public/wishlist.json');
const dir = process.env.DATA_DIR || './data';
mkdirSync(dir,{recursive:true,mode:0o700});
const db = new DatabaseSync(join(dir,'tree.sqlite'));
db.exec("CREATE TABLE IF NOT EXISTS claims (id TEXT PRIMARY KEY, holder TEXT NOT NULL, note TEXT DEFAULT '')");

const lists=registry(db);
const host=process.env.HOST||'127.0.0.1';
const allowCreation=process.env.ALLOW_REGISTRIES==='1'||(host==='127.0.0.1'&&process.env.ALLOW_REGISTRIES!=='0');
const types = {'.woff2':'font/woff2','.jpg':'image/jpeg','.mjs':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml','.ttf':'font/ttf','.webp':'image/webp'};
async function handle(req,res) {
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  const send = (status,body)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(body))};
  if(req.url==='/api/lists')return allowCreation?lists(req,send):send(403,{disabled:true});
  if (req.url === '/api/claims' && req.method === 'POST') {
    if (req.headers['content-type'] !== 'application/json') return send(415,{});
    let body='';
    req.setEncoding('utf8');
    for await (const part of req) {
      body+=part;
      if(body.length>8192) return send(413,{});
    }
    let input;
    try {input=JSON.parse(body)} catch {return send(400,{})}
    const {key,id,action,note}=input||{};
    if(typeof key!=='string'||!/^([a-f0-9]{64})$/.test(key)|| (action!=='list'&&!ids.has(id))) return send(400,{});
    const holder=createHash('sha256').update(key).digest('hex');
    let result;
    switch(action) {
      case 'claim':
        result=db.prepare('INSERT OR IGNORE INTO claims(id,holder) VALUES (?,?)').run(id,holder);
        break;
      case 'undo':
        result=db.prepare('DELETE FROM claims WHERE id=? AND holder=?').run(id,holder);
        break;
      case 'share':
        if(typeof note!=='string'||note.length>600) return send(400,{});
        result=db.prepare('UPDATE claims SET note=? WHERE id=? AND holder=?').run(note,id,holder);
        break;
      case 'list': break;
      default: return send(400,{});
    }
    const claims=db.prepare('SELECT id,holder FROM claims').all().filter(row=>ids.has(row.id))
      .map(row=>({id:row.id,mine:row.holder===holder}));
    return send(result && !result.changes ? 409 : 200,claims);
  }
  const path=req.url.split("?")[0];
  const file=path==="/"?"index.html":path.slice(1);
  if(req.method!=='GET'||! /^(index\.html|wishlist\.json|style\.css|app\.mjs|assets\/[\w-]+\.\w+)$/.test(file)||!types[extname(file)]) return send(404,{});
  const bytes=await readFile(new URL(file,root));
  res.writeHead(200,{'Content-Type':types[extname(file)]});
  res.end(bytes);
}
if(process.argv.includes('--notes')){
  console.log(JSON.stringify(db.prepare("SELECT id,note FROM claims WHERE note<>''").all(),null,2));
} else {
  const server=createServer((req,res)=>handle(req,res).catch(err=>{res.writeHead(err.code==='ENOENT'?404:500);res.end()}));
  server.listen(Number(process.env.PORT||4174),host,()=>console.log('Listening on '+server.address().port));
}
