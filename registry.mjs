import {createHash,randomUUID} from 'node:crypto';
const hash=k=>createHash('sha256').update(k).digest('hex');
const secret=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
const text=(s,n)=>typeof s==='string'&&s.length<=n;
function clean(d){
  if(!d||!text(d.name,35)||!d.name.trim()||!['christmas','deck','snow','somewhere','archive','sunday','still','wedding'].includes(d.theme)
    ||!text(d.date??'',10)||!text(d.message??'',180)||!Array.isArray(d.gifts)||!d.gifts.length||d.gifts.length>200)return;
  if(!text(d.thanks??'',180)||!text(d.photo??'',52000)||
    (d.photo&&!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(d.photo)))return;
  const ids=new Set(),gifts=[];
  for(const g of d.gifts){
    if(!g||!text(g.id,80)||!/^[a-z0-9-]+$/.test(g.id)||ids.has(g.id)||!text(g.name,80)||!g.name.trim()
      ||!text(g.description??'',240)||!text(g.url??'',4096)||!text(g.category??'',35)
      ||!Number.isInteger(g.sprite)||g.sprite<0||g.sprite>13
      ||g.object!=null&&(!Number.isInteger(g.object)||g.object<0||g.object>19))return;
    if(g.url&&(!URL.canParse(g.url)||!/^https?:\/\//i.test(g.url)))return;
    ids.add(g.id);
    const {id,name,description,url,category,sprite,object}=g;
    gifts.push({id,name,description,url,category,sprite,object});
  }
  return {name:d.name,theme:d.theme,...(d.theme==="wedding"&&{...(d.thanks&&{thanks:d.thanks}),...(d.photo&&{photo:d.photo})}),...(['floral','lace','cake','stairs'].includes(d.entrance)&&{entrance:d.entrance}),date:d.date||'',message:d.message||'',gifts};
}
export function registry(db){
  db.exec(`CREATE TABLE IF NOT EXISTS lists(id TEXT PRIMARY KEY, owner TEXT, version INTEGER, content TEXT);
    CREATE TABLE IF NOT EXISTS reservations(list TEXT,id TEXT,holder TEXT,note TEXT DEFAULT '',PRIMARY KEY(list,id))`);
  const limits=new Map();
  return async(req,send)=>{
    if(req.method!=='POST'||req.headers['content-type']!=='application/json')return send(415,{});
    let raw='';
    req.setEncoding('utf8');
    for await(const chunk of req){raw+=chunk;if(raw.length>250000)return send(413,{})}
    let input;
    try{input=JSON.parse(raw)}catch{return send(400,{})}
    const {action,list,key,owner,id,note,version}=input||{};
    if(!secret(key)||!text(list??'',36))return send(400,{});
    const holder=hash(key);
    if(action!=='list'){
      const now=Date.now(),ip=req.socket.remoteAddress;
      for(const [k,v] of limits)if(v.until<now)limits.delete(k);
      const v=limits.get(ip)||{until:now+60000,count:0};
      limits.set(ip,v);
      if(++v.count>90)return send(429,{});
    }
    if(action==='create'){
      const data=clean(input.data);
      if(!secret(owner)||!data)return send(400,{});
      const uid=randomUUID();
      db.prepare('INSERT INTO lists VALUES(?,?,1,?)').run(uid,hash(owner),JSON.stringify(data));
      return send(201,{list:uid,version:1});
    }
    const row=db.prepare('SELECT * FROM lists WHERE id=?').get(list||'');
    if(!row)return send(404,{});
    const editor=secret(owner)&&hash(owner)===row.owner;
    const data=JSON.parse(row.content);
    if(action==='save'){
      if(!editor)return send(403,{});
      const next=clean(input.data);
      if(!next)return send(400,{});
      if(version!==row.version)return send(409,{});
      db.exec('BEGIN IMMEDIATE');
      try{
        const taken=db.prepare('SELECT id FROM reservations WHERE list=?').all(list);
        if(taken.some(r=>!next.gifts.some(g=>g.id===r.id))){
          db.exec('ROLLBACK');return send(409,{reserved:true});
        }
        db.prepare('UPDATE lists SET version=version+1,content=? WHERE id=?').run(JSON.stringify(next),list);
        db.exec('COMMIT');
      }catch(e){db.exec('ROLLBACK');throw e}
      return send(200,{version:version+1});
    }
    let result;
    if(action!=='list'){
      if(!data.gifts.some(g=>g.id===id))return send(400,{});
      if(action==='claim'&&version===row.version)result=db.prepare('INSERT OR IGNORE INTO reservations(list,id,holder) VALUES(?,?,?)').run(list,id,holder);
      else if(action==='claim')result={changes:0};
      else if(action==='undo')result=db.prepare('DELETE FROM reservations WHERE list=? AND id=? AND holder=?').run(list,id,holder);
      else if(action==='share'&&text(note,600))result=db.prepare('UPDATE reservations SET note=? WHERE list=? AND id=? AND holder=?').run(note,list,id,holder);
      else return send(400,{});
    }
    const claims=db.prepare('SELECT * FROM reservations WHERE list=?').all(list).map(r=>({id:r.id,mine:r.holder===holder,...editor&&{note:r.note}}));
    send(result&&!result.changes?409:200,{version:row.version,editor,claims,...version!==row.version&&{data}});
  };
}
