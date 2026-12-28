import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('two visitors, one gift, private data and undo',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wistlist-'));
  const env={...process.env,DATA_DIR:dir,PORT:'0',HOST:'127.0.0.1'};
  const child=spawn(process.execPath,['server.mjs'],{env});
  t.after(()=>{child.kill();rmSync(dir,{recursive:true,force:true})});
  const [line]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Test server failed to start')})]);
  const base='http://127.0.0.1:'+String(line).trim().split(' ').pop();
  for (const theme of ["christmas","deck","somewhere","archive","sunday","still","snow","wedding"]) assert.equal((await fetch(base+"/?theme="+theme)).status,200);
  const id=JSON.parse(readFileSync('public/wishlist.json')).gifts[0].id;
  const post=(action,key,note)=>fetch(base+'/api/claims',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,key,id,note})});
  const keys=['a'.repeat(64),'b'.repeat(64)];
  const attempts=await Promise.all(keys.map(k=>post('claim',k)));
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  const i=attempts.findIndex(r=>r.ok);
  assert.equal((await post('undo',keys[1-i])).status,409);
  assert.equal((await post('share',keys[i],'hello')).status,200);
  assert.deepEqual(await (await post('list',keys[1-i])).json(),[{id,mine:false}]);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath,['server.mjs','--notes'],{env})),[{id,note:'hello'}]);
  for(const path of ['/data/tree.sqlite','/server.mjs','/.env']) assert.equal((await fetch(base+path)).status,404);
  assert.equal((await post('undo',keys[i])).status,200);
  assert.deepEqual(await (await post('list',keys[i])).json(),[]);
});

test('wedding registry lifecycle and isolation',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'wedding-'));
  const env={...process.env,DATA_DIR:dir,PORT:'0',HOST:'127.0.0.1'};
  let child,base;
  async function restart(){
    child=spawn(process.execPath,['server.mjs'],{env});
    const [line]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Test server failed to start')})]);
    base='http://127.0.0.1:'+String(line).trim().split(' ').pop();
  }
  t.after(()=>{child.kill();rmSync(dir,{recursive:true,force:true})});
  await restart();
  const owner='c'.repeat(64),key='a'.repeat(64),other='b'.repeat(64);
  const data={name:'Ari & José',theme:'wedding',entrance:'cake',date:'2027-06-05',message:'Thank you!',gifts:[{name:'Mug',id:'mug',sprite:4},...Array.from({length:12},(_,i)=>({name:'Home '+i,id:'home-'+i,sprite:13,object:8+i}))]};
  let list;
  async function post(action,options={},expected=200){
    const r=await fetch(base+'/api/lists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({list,key,action,id:'mug',version:1,...options})});
    if(expected)assert.equal(r.status,expected,action);
    return {...await r.json(),status:r.status};
  }
  list=(await post('create',{data,owner},201)).list;
  assert.deepEqual((await post('list',{version:0})).data,data);
  await post('save',{owner:other,data},403);
  await post('save',{owner,data:{...data,gifts:[{id:'bad',name:'a',sprite:3,url:'javascript:alert(1)'}]}},400);
  const pair=await Promise.all([key,other].map(key=>post('claim',{key},0)));
  assert.deepEqual(pair.map(x=>x.status).sort(),[200,409]);
  const winner=pair[0].status===200?key:other,loser=winner===key?other:key;
  await post('undo',{key:loser},409);
  await post('share',{key:winner,note:'For your first breakfast'});
  assert.deepEqual((await post('list',{key:loser})).claims,[{id:'mug',mine:false}]);
  assert.equal((await post('list',{owner})).claims[0].note,'For your first breakfast');
  for(const entrance of ['floral','lace','cake']){
    const created=await post('create',{data:{...data,entrance},owner},201);
    const guest=await post('list',{list:created.list,version:0,key:other});
    assert.equal(guest.data.entrance,entrance);
    assert.equal(guest.editor,false);
  }
  const second=(await post('create',{owner:other,data},201)).list;
  assert.deepEqual((await post('list',{list:second})).claims,[]);
  const gift={id:'tea',name:'Tea',sprite:11};
  await post('save',{owner,data:{...data,gifts:[gift]}},409);
  data.gifts.push(gift);
  await post('save',{owner,data});
  await post('save',{owner,data},409);
  child.kill();await once(child,'exit');await restart();
  const reloaded=await post('list');
  assert.deepEqual(reloaded.data,data);
  assert.equal(reloaded.claims.length,1);
  await post('undo',{key:winner,version:2});
  assert.deepEqual((await post('list')).claims,[]);
});

test('personal starter wishes keep the voice of one person',()=>{
  const {gifts}=JSON.parse(readFileSync('public/wishlist.json'));
  for(const gift of gifts){
    assert.doesNotMatch(gift.name+' '+gift.description,/\b(our|ours|we|us|guests?|newlyweds|wedding|registry)\b/i,gift.id);
  }
});
