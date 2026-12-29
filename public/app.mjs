const main = document.querySelector('main');
const menu = document.querySelector('#menu');
const menuToggle = document.querySelector('#menu-toggle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let animationFrame;
let giftsHaveArrived = false;
let giftArrivals = [];
let toastTimer;
let titleIntroPlayed = false;

// Positions use the scene coordinate system, so scaling never distorts the tree.
const positions = [
  [43, 22, 11, -8, 6], [56, 24, 10, 7, 7],
  [39, 41, 11, -8, 8], [56, 43, 10, 6, 9],
  [40, 64, 11, -5, 10], [60, 64, 10, 10, 11],
  [27, 81, 14, -5, 6], [76, 80, 15, 4, 5],
  [50, 53, 9, -9, 7], [35, 86, 10, 5, 8],
  [68, 82, 12, -5, 8], [50, 67, 9, 4, 7],
  [85, 86, 12, 2, 9], [65, 49, 9, 8, 10],
  [49, 36, 8, -4, 10],
  [61, 82, 12, -9, 6], [34, 54, 10, -9, 9], [68, 65, 10, 8, 9]
];
const hangingGifts = new Set([0, 1, 2, 3, 4, 5, 8, 11, 13, 14, 16, 17]);

const samples=await (await fetch('wishlist.json',{cache:'no-store'})).json();
const params=new URLSearchParams(location.search);
const live=params.get('list');
const builder=!location.hostname.endsWith('.github.io')&&params.has('create');
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
const visitor=localStorage.getItem('wistlist-key')||randomKey();
localStorage.setItem('wistlist-key',visitor);
const storageKey='manage:'+live;
const incoming=location.hash.match(/^#edit=([a-f0-9]{64})$/)?.[1];
if(live&&incoming)history.replaceState(null,'',location.pathname+location.search);
let owner=incoming||localStorage.getItem(storageKey);
let version,manager=false,notes=[];
async function request(action,fields={}){
  const r=await fetch('/api/lists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,list:live,key:visitor,owner,version,...fields})});
  const body=await r.json();
  if(!r.ok)throw Error(body.disabled?'This site has not enabled live registries.':body.reserved?'Keep reserved gifts on your list.':r.status===409?'This list changed. Refresh and try again.':r.status===429?'Please wait a minute and try again.':'Could not open or save this list. Check the link and connection.');
  return body;
}
async function loadList(){
  try{
    const result=await request('list');
    manager=result.editor;
    if(incoming&&!manager)throw Error('Invalid editing link. Ask the owner for a fresh copy.');
    if(manager)localStorage.setItem(storageKey,owner);
    version=result.version;
    return result.data;
  }catch(e){
    main.textContent=e.message;
    document.querySelector('header').hidden=true;
    throw e;
  }
}
const guestLink=id=>location.origin+location.pathname+'?list='+id;
function showLinks(id,secret){
  const d=document.createElement('dialog');
  d.className='maker';
  d.innerHTML='<header><h2>Share with guests</h2><button aria-label="Close">×</button></header><label>Guest link<input readonly></label><button class="apply">Copy guest link</button><p role="status"></p><details><summary>Private editing link</summary><p>Save this for yourself or your partner. Anyone with this link can edit gifts and read shared notes.</p><label>Private link<input readonly></label><button>Copy private link</button></details>';
  document.body.append(d);
  const values=[guestLink(id),guestLink(id)+'#edit='+secret];
  d.querySelectorAll('input').forEach((field,i)=>{
    field.value=values[i];
    field.onclick=()=>field.select();
    field.parentNode.nextElementSibling.onclick=async()=>{
      field.select();
      try{await navigator.clipboard.writeText(field.value);d.querySelector('[role=status]').textContent=i?'Private link copied.':'Guest link copied!'}
      catch{d.querySelector('[role=status]').textContent='Copy the selected link.'}
    };
  });
  d.querySelector('header button').onclick=()=>d.close();
  d.onclose=()=>location.replace(guestLink(id));
  d.showModal();
  d.querySelector('.apply').click();
}
async function publish(data,share){
  const secret=live?owner:randomKey();
  const result=await request(live?'save':'create',{owner:secret,data});
  const id=live||result.list;
  localStorage.setItem('manage:'+id,secret);
  version=result.version;
  if(!live){
    localStorage.removeItem(draftKey);
    history.replaceState(null,'',guestLink(id));
  }
  if(share||!live)showLinks(id,secret);
  else location.assign(guestLink(id));
}

const demo=!live&&(builder||location.hostname.endsWith('.github.io')||params.has('demo'));
const oldDraftKey=builder?'wistlist-builder-v1':'wistlist-preview-v1';
const draftFor=style=>oldDraftKey+(style==='wedding'?':wedding':':personal');
let draftKey=draftFor(params.get('theme'));

const shared=demo && location.hash.startsWith('#w=');
const prefix=shared?location.hash.slice(1).split('!')[0]+'!':'';
const route=()=>location.hash.slice(1+prefix.length);
const homeGifts=[
 ['dutch-oven','Dutch oven','Kitchen','For Sunday stews and crusty loaves.'],
 ['toaster','Two-slice toaster','Kitchen','For toast with salted butter and jam.'],
 ['kettle','Electric kettle','Kitchen','A quiet start to our mornings.'],
 ['coffee-maker','Coffee maker','Kitchen','Enough coffee for guests who stay the night.'],
 ['plates','Scalloped dinner plates','Dining','A set of six for our first dinner party.'],
 ['wine-glasses','Blush wine glasses','Dining','A pair for the everyday toasts.'],
 ['bowl','Checkered serving bowl','Dining','For big salads and family-style pasta.'],
 ['vase','Amber bud vase','Home','For flowers from the Sunday market.'],
 ['sheets','Striped linen sheets','Home','A queen-size set for our bedroom.'],
 ['towels','Cotton bath towels','Home','A set of plush towels in warm sand.'],
 ['carry-on','Cabin suitcase','Travel','For our first trip as newlyweds.'],
 ['weekender','Canvas weekender','Travel','For spontaneous weekends away.']
].map(([id,name,category,description],i)=>({id,name,category,description,sprite:13,object:8+i}));
// Shared URLs use array offsets. Keep the legacy illustration order intact.
const artOptions=[...samples.gifts.filter(g=>!(g.object>=8)),{name:'Wrapped present',sprite:13},...homeGifts];
const artworkIndex=g=>artOptions.findIndex(a=>g.object>=8?a.object===g.object:a.sprite===(g.sprite??13));
async function unpack(){
  try{
    const token=prefix.slice(3,-1);
    if(!/^[A-Za-z0-9_-]{1,64000}$/.test(token))throw Error();
    const bytes=Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
    const chunks=[];
    let size=0;
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      if((size+=value.length)>250000){await reader.cancel();throw Error()}
      chunks.push(value);
    }
    const [owner,style,rows,date="",message="",entrance="floral",thanks="",photo=""]=JSON.parse(await new Blob(chunks).text());
    const valid=(s,n)=>typeof s==='string'&&s.length<=n;
    if(!valid(owner,35)||!owner.trim()||!valid(style,20)||!Array.isArray(rows)||!rows.length||rows.length>200)throw Error();
    return {name:owner,theme:style,entrance,thanks:String(thanks),photo,date:String(date),message:String(message),gifts:rows.map(([title,description,category,url,index],i)=>{
      if(!valid(title,80)||!valid(description,240)||!valid(category,35)||!valid(url,4096)||!Number.isInteger(index)||!artOptions[index])throw Error();
      const {object,sprite}=artOptions[index];
      return {id:'gift-'+i,name:title,description,category,url:safeUrl(url),object,sprite};
    })};
  }catch{
    main.innerHTML='<section class="detail"><h1>This link is incomplete</h1><p>Ask your friend to copy the full wishlist link again.</p><a href="?demo">Make your own list</a></section>';
    document.querySelector('header').hidden=true;
    throw Error('Invalid wishlist link');
  }
}
async function shareList(list){
  const dialog=document.createElement('dialog');
  dialog.className='maker share-box';
  dialog.innerHTML='<header><h2>Share your wishlist</h2><button aria-label="Close">×</button></header><p>Anyone with this link can see these gifts and shop links. Send a new link after edits. Reservations aren’t synced.</p><label>Wishlist link<input type="text" readonly></label><button class="apply">Copy link</button><small role="status"></small>';
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  dialog.querySelector('header button').onclick=()=>dialog.close();
  const input=dialog.querySelector('input'),copy=dialog.querySelector('.apply'),status=dialog.querySelector('small');
  copy.disabled=true;
  dialog.showModal();
  try{
    const rows=list.gifts.map(g=>[g.name,g.description||'',g.category||'',g.url||'',artworkIndex(g)]);
    const json=JSON.stringify([list.name,list.theme,rows,list.date,list.message,list.entrance,list.thanks,list.photo]);
    const data=new Blob([json]);
    if(data.size>250000||rows.length>200||rows.some(r=>r[3].length>4096||r[4]<0))throw Error();
    const stream=data.stream().pipeThrough(new CompressionStream('deflate'));
    const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    if(bytes.length>48000)throw Error();
    const token=btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    input.value=location.origin+location.pathname+'?demo#w=1'+token+'!';
    input.onclick=()=>input.select();
    copy.disabled=false;
    copy.onclick=async()=>{
      input.select();
      try{await navigator.clipboard.writeText(input.value);status.textContent='Link copied!'}
      catch{status.textContent='Select and copy the link above.'}
    };
    await copy.onclick();
  }catch{
    status.textContent='Couldn’t create a link. Try a shorter list or a newer browser.';
  }
}
const registrySample={entrance:params.get('entrance')||'floral',name:'Alex & Sam',theme:'wedding',date:'2027-06-05',gifts:[
  [3,'Breakfast mugs','For slow Sundays and second cups.'],
  [0,'A record for two','Pick a song that reminds you of us.'],
  [7,'Reading lamp','For our little reading corner.'],
  [6,'Glass teacups','For tea together after dinner.'],
  [2,'Your favorite cookbook','Mark a recipe we should try first.'],
  [5,'Loose-leaf tea','Something to brew on our first morning home.']
].map(([i,name,description])=>({...samples.gifts[i],name,description})).concat(homeGifts)};
const example=params.get('theme')==='wedding'&&samples.gifts.length>=8?registrySample:samples;
// Separate drafts by audience. Only migrate verbatim starter copy.
const personalCatalog=[...samples.gifts,
  {...homeGifts[10],description:'I like to travel with just a carry-on.'},
  {...homeGifts[11],description:'For my weekend train trips.'}];
const weddingCatalog=[...registrySample.gifts,
  {id:'phones',name:'Headphones',description:'For listening while one of us is asleep.'},
  {id:'bar',name:'Chocolate',description:'A little treat for us to share after dinner.'}];
function starterCopy(g, wedding){
  const from=wedding?personalCatalog:weddingCatalog;
  const to=wedding?weddingCatalog:personalCatalog;
  const original=from.find(a=>a.name===g.name && a.description===g.description);
  const target=original && to.find(a=>a.id===original.id);
  return target?{...g,name:target.name,description:target.description}:g;
}
function previewConfig(){
  const legacy=localStorage.getItem(oldDraftKey);
  if(legacy){
    const old=JSON.parse(legacy);
    const destination=draftFor(old.theme);
    if(!localStorage.getItem(destination)){
      localStorage.setItem(destination,legacy);
      localStorage.removeItem(oldDraftKey);
    }
    if(!params.has('theme'))draftKey=destination;
  }
  const saved=localStorage.getItem(draftKey);
  return saved?JSON.parse(saved):example;
}
const config=live?await loadList():shared?await unpack():demo?previewConfig():example;
if(config!==example)config.gifts=config.gifts.map(g=>starterCopy(g,config.theme==='wedding'));
const {name,gifts,theme:defaultTheme}=config;
const noteKey=live?'note-'+live+'-':demo?'preview-note-':'note-';

document.title = defaultTheme==='wedding'?name+' · Wedding Registry':name+'’s Wishlist';
const claims=new Map();
const key=visitor;
let revision=0;
async function sync(action='list',id,note) {
  if(demo){
    if(action==='claim') claims.set(id,true);
    if(action==='undo') claims.delete(id);
    return;
  }
  const ticket=++revision;
  if(live){
    const result=await request(action,{id,note});
    if(ticket!==revision)return;
    if(result.version!==version&&!document.querySelector('dialog[open],#letter')){location.reload();return}
    notes=result.claims.filter(c=>c.note);
    claims.clear();
    for(const row of result.claims)claims.set(row.id,row.mine);
    return;
  }
  const response=await fetch('/api/claims',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,key,note})});
  if(!response.ok && response.status!==409) throw Error('Connection failed. Please try again.');
  const rows=await response.json();
  if(ticket!==revision) return;
  claims.clear();
  for(const row of rows) claims.set(row.id,row.mine);
  if(!response.ok) throw Error('That claim has changed. Please check the tree.');
}
const themes = {christmas:'Christmas Morning',deck:'The Deck',somewhere:'Somewhere',archive:'The Wish Archive',sunday:'The Sunday Edition',still:'Still Life',snow:'Snow Globe',wedding:'Wedding Registry'};
const query = new URLSearchParams(location.search);
const validTheme = value=>Object.hasOwn(themes,value);
let theme = [live||shared?defaultTheme:query.get('theme'),defaultTheme,'christmas'].find(validTheme);
const picker=document.querySelector('#themes');
for(const [id,title] of Object.entries(themes)) picker.add(new Option(title,id));
picker.value=theme;
let card=gifts.length>1?1:0;
const folders=[...new Set(gifts.map(g=>g.category||'Wishes'))];
let folder=0;
const colors=['#d893a2','#accfe4','#c1cf92','#d4afe4','#f5cd95'];
function tint(i){
  document.body.style.setProperty('--angle',[0,210,110,290,42][i]+'deg');
  document.body.style.setProperty('--tint',colors[i]);
}
function setTheme(){
  main.replaceChildren();
  theme=picker.value;opened=browsing=false;
  query.set('theme',theme);
  if(!live&&!shared && (theme==='wedding')!==(defaultTheme==='wedding')){
    location.assign('?'+query);return;
  }
  history.replaceState(null,'','?'+query+location.hash);
  render();
}
picker.onchange=setTheme;
const pad=n=>String(n).padStart(2,'0');
const entrances={floral:'Amore',lace:'French Lace',cake:'Cut the Cake'};
let invitation=Object.hasOwn(entrances,config.entrance)?config.entrance:'floral';
let opened=false;
const coverArt={floral:'gates',lace:'heirloom',cake:'gateau',stairs:'deco'};
const settingArt={floral:'gates',lace:'batiste',cake:'portico',stairs:'deco'};
function silkBow(){
  return `<svg viewBox="0 0 400 200" class="silk" aria-hidden="true">
    <defs>
      <linearGradient id="grain" x2="0" y2="1">
        <stop stop-color="#29100a"/><stop offset=".14" stop-color="#673820"/><stop offset=".26" stop-color="#bd805d"/><stop offset=".34" stop-color="#8e5336"/><stop offset=".62" stop-color="#401a0d"/><stop offset=".9" stop-color="#26100a"/><stop offset="1" stop-color="#89523b"/>
      </linearGradient>
    </defs>
    ${[-1,1].map(side=>`<g transform="translate(200 48) scale(${side} 1)">
      <rect class="band" width="1300" y="-11" height="22" fill="url(#grain)"/>
      <g fill="none" class="strand">
        <path stroke="#3a1a0b" stroke-width="20"/>
        <path stroke="url(#grain)" stroke-width="18"/>
      </g>
    </g>`).join('')}
    <image class="knot" href="assets/silk-bow.png" x="100" y="-7" width="200" height="110"/>
  </svg>`;
}
function confection(){
  return `<div class="confection" aria-hidden="true">
    <img src="assets/cut.jpg" alt="">
    <img class="whole" src="assets/gateau.jpg" alt="">
    <div class="portion"><img src="assets/gateau.jpg" alt="">
    <svg viewBox="0 0 200 300"><defs>
    <pattern id="filling" width="50" height="20" patternUnits="userSpaceOnUse" patternTransform="skewY(19)">
      <rect width="50" height="20" fill="#edbd79"/><rect width="50" height="6" fill="#fff0ce"/><rect y="6" width="50" height="4" fill="#8b2419"/>
    </pattern>
    <filter id="crumb"><feTurbulence baseFrequency=".86" numOctaves="3" result="n"/><feComposite in="n" in2="SourceGraphic" operator="in" result="grainy"/><feBlend in="SourceGraphic" in2="grainy" mode="soft-light"/></filter>
    </defs><path filter="url(#crumb)" fill="url(#filling)" d="M112 121L105 194L84 182L84 133Z"/></svg></div>
  </div>`;
}
function fountain(){
  return `<svg class="cascade" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
  ${[[696,207,31,260],[696,279,62,343]].map(([x,y,r,end])=>Array.from({length:23},(_,i)=>{
    const a=(i-11)/11;
    return `<path style="animation-delay:-${i*.07}s" d="M${x+a*r} ${y+6*(1-a*a)} q${a*9} -3 ${a*12} ${end-y}"/>`;
  }).join('')).join('')}</svg>`;
}
function stationeryFrame(){
  return '<div class="paper-frame" aria-hidden="true"><i></i><i></i></div>';
}
function weddingCover(when){
  const choice=!live&&!shared&&demo?`<div class="entrances">${Object.entries(entrances).map(([k,v])=>`<button data-entrance="${k}" aria-pressed="${k===invitation}">${v}</button>`).join('')}</div>`:'';
  const src=config.photo;
  const photo=typeof src==='string'&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(src)?src:`assets/${{floral:'gates',lace:'batiste',cake:'portico',stairs:'deco'}[invitation]}.jpg`;
  const frame=photo.startsWith('assets/')&&['floral','lace'].includes(invitation);
  const art='assets/'+coverArt[invitation]+'.jpg';
  const hint={floral:'Pull the silk ribbon ↓',lace:'Part the lace ↔',cake:'Slide the server ←',stairs:'Sweep up the stairs ↑'}[invitation];
  const prop=invitation==='floral'?silkBow():
    invitation==='cake'?`<img class="server" src="assets/argento.png" draggable="false" alt="">`:'';
  return `<section class="gallery vows invitation ${invitation}">${choice}
  <div class="stagebook ${opened?'revealed':''}">
    <div class="datepage${photo.startsWith('assets/')?' stationery':''}">${frame?stationeryFrame():`<img class="date-bleed" src="${photo}" alt=""><img class="couple-image" src="${photo}" alt="">`}<div class="datecopy">
      <div class="occasion">${when?'Save the date':'We’re getting married'}</div>
      <h1>${escape(name)}</h1><div class="occasion">${when}</div>
      <button class="registry-link">Our registry ↓</button></div></div>
    <button class="replay">Replay invitation</button>
    ${opened?'':`<div class="curtain">
      ${invitation==='cake'?confection():` ${[0,1].map(()=>`<div class="leaf">${invitation==='floral'?'':`<img src="${art}" alt="">`}${invitation==='stairs'?'':stationeryFrame()}</div>`).join('')}`}
      <div class="covernames" data-long="${name.length>17}">${escape(name)}</div>
      <button class="grip" aria-label="${hint}">${prop}</button>
      <div class="cue">${hint}</div>
      <button class="skip-date">View registry</button>
    </div>`}
  </div>
  ${setting()}</section>`;
}
function celebrate(id){
  const box=main.querySelector('.thanks');
  box.querySelector('button').onclick=e=>{
    const card=box.querySelector('article');
    card.hidden=!card.hidden;
    e.currentTarget.setAttribute('aria-expanded',String(!card.hidden));
    e.currentTarget.textContent=card.hidden?'Open card':'Close card';
  };
  box.querySelector('button').focus({preventScroll:true});
  if(reducedMotion.matches)return;
  for(let i=0;i<30;i++){
    const bit=document.createElement('i');
    bit.style.left=Math.random()*100+'%';
    box.append(bit);
    bit.animate([{transform:'translateY(-20px)'},{transform:'translateY(70svh) rotate(420deg)',opacity:0}],
      {duration:1400+Math.random()*900,delay:Math.random()*400,fill:'both'}).finished.then(()=>bit.remove());
  }
}
function thankYou(id){
  return `<section class="thanks"><h1>Gift claimed</h1>
    <div class="parcel"><article hidden>${escape(config.thanks||'Thank you for being part of our story. We’re so grateful to celebrate with you!')}<br>♡ ${escape(name)}</article></div>
    <button class="button coral" aria-expanded="false">Open card</button>
    <a href="#note/${id}">Leave a note</a><a href="#">Back to registry</a></section>`;
}
let browsing=false;
const settings={
  lace:[[25,53],[50,51],[75,53],[25,79],[50,77],[75,79]],
  floral:[[26,53],[49,51],[72,53],[26,79],[49,77],[72,79]],
  cake:[[26,68],[50,67],[74,68],[20,84],[45,85],[72,84]],
  stairs:[[44,43],[62,51],[30,60],[55,70],[78,80],[27,85]]
};
// Positions mark the base of each gift. Stagger the rows for the two table shapes.
const banquet=[
 [13,60,15,59],[27,59,38,58],[41,61,61,59],[56,60,84,58],[70,61,10,69],[84,60,30,68],
 [9,74,50,70],[23,73,70,68],[37,75,90,69],[51,73,11,81],[66,74,31,79],[80,73,51,81],
 [16,87,71,79],[30,86,90,80],[45,87,16,90],[59,86,38,91],[74,87,62,90],[89,86,84,91]
];
function sceneGifts(){
  const stacked=invitation==='cake' && gifts.length>6 && gifts.length<=banquet.length;
  return gifts.map((gift,i)=>{
    const [x,y,mx,my]=stacked?banquet[i]:settings[invitation][i]||[50,50];
    const mobile=stacked?`--mx:${mx}%;--my:${my}%;`:'';
    const delay=(i*7%18)*135;
    const taken=claims.has(gift.id);
    const label=escape(gift.name)+(taken?' · Taken':'');
    return `<button class="keepsake${stacked?" stacked":""}" style="${mobile}--gx:${x}%;--gy:${y}%;--wait:${delay}ms" data-gift="${gift.id}" aria-label="${label}">
      ${taken?'<span class="wrapped"></span>':art(gift)}<span class="tag">${label}</span></button>`;
  }).join('');
}
function setting(){
  return `<div class="collection" hidden>
    <div class="panorama"><img alt="" src="assets/${settingArt[invitation]}.jpg"></div>
    <div class="still-set${gifts.length>(invitation==='cake'?banquet.length:6)?' full-set':''}">
      ${['floral','lace'].includes(invitation)?stationeryFrame():`<img class="scenery" alt="" src="assets/${settingArt[invitation]}.jpg">`}
      <div class="lightfall"></div>
      <div class="atmosphere" aria-hidden="true">${Array.from({length:10},(_,i)=>`<i style="--u:${(i*37+11)%100}%;--v:${(i*23+14)%67}%;--offset:${-i*1.23}s"></i>`).join('')}</div>
      <header><h2 tabindex="-1">${invitation==='cake'?`<svg viewBox="0 0 300 105" role="img" aria-label="Our registry"><defs><filter id="charcoal" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".76" numOctaves="3" seed="8" result="dust"/>
        <feColorMatrix in="dust" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 2.6 0 0 -.37"/>
        <feComposite in="SourceGraphic" operator="in"/>
      </filter></defs><path id="oak-title" fill="none" d="M44 108 Q150 -14 256 108"/><text><textPath href="#oak-title" startOffset="50%" text-anchor="middle">Our registry</textPath></text></svg>`:'Our registry'}</h2><p>${escape(config.message||(invitation==='cake'?'Your company means the world to us. Here are a few wishes for our home.':'Your company means the world to us. If you’d like to give a gift, we’d love something for our home together.'))}</p></header>
      <div class="arrangement">${sceneGifts()}</div>
      <footer><button data-list-all>Browse all gifts (${gifts.length})</button></footer>
    </div></div>`;
}

function bindCover(section){
  const scene=section.querySelector('.stagebook');
  const collection=section.querySelector('.collection');
  for(const surface of [scene,section.querySelector('.still-set')]){
    surface.onpointerleave=()=>{
      for(const prop of ['--wind','--lift-y','--sun-x','--sun-y'])surface.style.removeProperty(prop);
    };
  }
  const trigger=section.querySelector('.grip');
  const reveal=section.querySelector('.registry-link');
  const replay=section.querySelector('.replay');
  collection.querySelector('[data-list-all]').onclick=()=>navigate('list');
  const reset=()=>{opened=browsing=false;showGallery();window.scrollTo(0,0)};
  replay.onclick=reset;
  for(const b of section.querySelectorAll('[data-entrance]'))b.onclick=()=>{
    document.body.dataset.invite=invitation=b.dataset.entrance;
    reset();
  };
  function browse(scroll){
    browsing=opened=true;
    scene.classList.add('revealed');
    scene.querySelector('.curtain')?.remove();
    collection.hidden=false;
    if(invitation==='cake'){
      const note=collection.querySelector('header p');
      const fitNote=()=>{
        if(!note.isConnected)return;
        note.style.removeProperty('font-size');
        for(let size=8;size>=4 && note.scrollHeight>note.clientHeight+1;size-=.25){
          note.style.fontSize='max(13px,'+size+'cqw)';
        }
      };
      fitNote();
      document.fonts.ready.then(fitNote);
    }
    scene.classList.remove('opening');
    collection.classList.toggle('raining',scroll&&!reducedMotion.matches);
    if(scroll)setTimeout(()=>collection.classList.remove('raining'),5000);
    if(scroll){
      collection.querySelector('h2').focus({preventScroll:true});
      collection.scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth'});
    }
  }
  reveal.onclick=()=>browse(true);
  if(opened&&browsing)browse(false);
  if(!trigger)return;
  section.querySelector('.skip-date').onclick=()=>browse(true);
  const silk=trigger.querySelector('.silk');
  let start,side=1;
  const paint=(x,y,p)=>{
    const style=scene.style;
    style.setProperty('--p',p);
    style.setProperty('--cut',Math.max(0,(p-.32)/.68));
    if(invitation==='lace'){
      const curve=Array.from({length:33},(_,i)=>{
        const t=i/32;
        return (50-p*(7+27*Math.sin(Math.PI*t)**2+1.1*Math.sin(t*22)))+'% '+100*t+'%';
      });
      for(const [index,panel] of scene.querySelectorAll('.leaf').entries()){
        const edge=index?curve.map(v=>{const [x,y]=v.split(' ');return (100-parseFloat(x)-.12)+'% '+y}):curve;
        const outside=index?'100%':'0%';
        panel.style.clipPath='polygon('+outside+' 0%,'+edge.join(',')+','+outside+' 100%)';
      }
    }
    if(!silk)return;
    const scale=400/silk.getBoundingClientRect().width;
    for(const [i,g] of silk.querySelectorAll('.strand').entries()){
      const selected=(i?1:-1)===side;
      const dx=selected?x*scale*side:0,dy=selected?y*scale:0;
      const endX=99+dx, endY=106+dy;
      const d=`M0 0 C${46+dx*.28} ${20+dy*.25} ${endX-54+p*28} ${endY-4-p*25} ${endX} ${endY}`;
      for(const path of g.children)path.setAttribute('d',d);

    }
  };
  paint(0,0,0);
  function finish(){
    if(opened)return;
    opened=true;
    scene.classList.remove('dragging');
    scene.classList.add('opening');
    if(!start&&scene.style.getPropertyValue('--p')!=='1')paint(0,70,1);
    setTimeout(()=>{
      if(!scene.isConnected)return;
      scene.classList.add('revealed');
      scene.classList.remove('opening');
      scene.querySelector('.curtain')?.remove();
      if(!browsing)reveal.focus({preventScroll:true});
    },reducedMotion.matches?0:invitation==='lace'?1800:1250);
  }
  trigger.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||opened)return;
    start=[e.clientX,e.clientY];
    side=e.clientX<trigger.getBoundingClientRect().left+trigger.offsetWidth/2?-1:1;
    trigger.setPointerCapture(e.pointerId);
    scene.classList.add('dragging');
  };
  trigger.onpointermove=e=>{
    if(!start||!trigger.hasPointerCapture(e.pointerId))return;
    const x=e.clientX-start[0],y=e.clientY-start[1];
    const distance=invitation==='stairs'?Math.max(0,-y):invitation==='floral'?Math.hypot(x,y):invitation==='cake'?Math.max(0,-x):Math.abs(x);
    const p=Math.min(1,distance/Math.min(118,scene.offsetWidth*.25));
    if(!reducedMotion.matches)paint(x,y,p);
    if(p===1){finish();start=null}
  };
  trigger.onlostpointercapture=()=>{
    if(!start)return;
    start=null;
    scene.classList.remove('dragging');
    paint(0,0,0);
  };
  trigger.onclick=e=>{if(e.detail===0||reducedMotion.matches)finish()};
  trigger.onkeydown=e=>{if(e.key.startsWith('Arrow')){e.preventDefault();finish()}};
  trigger.onpointerup=e=>{
    if(start&&invitation==='lace'&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<5){start=null;finish();return}
    if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<7){
      scene.classList.add('hinting');
      setTimeout(()=>scene.classList.remove('hinting'),850);
    }
  };
}
function bindMotion(section){
  if(theme==='wedding')bindCover(section);
  if(theme==='snow'){
    const glass=section.querySelector('.glass');
    const pause=document.createElement('button');
    pause.className='spin-control';
    pause.textContent='Pause rotation';
    pause.onclick=()=>{pause.textContent=glass.classList.toggle('paused')?'Resume rotation':'Pause rotation'};
    section.querySelector('.globe-actions').append(pause);
  }
  if(!['deck','still'].includes(theme))return;
  const layer=section.querySelector('.tiles');
  let active;
  function reset(){
    active?.classList.remove('raised');
    active=null;
    section.removeAttribute('style');
  }
  section.addEventListener('pointerleave',reset);
  section.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'||reducedMotion.matches)return;
    const rect=section.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
    const prop=(k,v)=>section.style.setProperty('--'+k,v);
    prop('lightX',x*100+'%');prop('lightY',y*100+'%');
    prop('pan',(x-.5)*32+'px');prop('rise',(y-.5)*22+'px');
    prop('sx',(0.5-x)*44+'px');prop('sy',22-y*14+'px');
    const tile=e.target.closest('.tile');
    if(active!==tile){active?.classList.remove('raised');active=tile;active?.classList.add('raised')}
    if(!tile)return;
    const r=tile.getBoundingClientRect();
    prop('yaw',((e.clientX-r.left)/r.width-.5)*18+'deg');
    prop('pitch',(.5-(e.clientY-r.top)/r.height)*14+'deg');
  });
  layer.addEventListener('pointerleave',reset);
  if(theme==='deck')layer.addEventListener('click',e=>{
    const b=e.target.closest('[data-card].raised');
    if(b&&e.pointerType!=='touch'&&e.detail>0){e.stopPropagation();navigate('gift/'+gifts[Number(b.dataset.card)].id)}
  });
}

function showGallery(enter = false) {
  main.innerHTML = gallery();
  const title = main.querySelector('h1');
  title.setAttribute('aria-label', title.textContent);
  const segmenter = new Intl.Segmenter(undefined, {granularity:'grapheme'});
  const glyphs = [];
  function split(parent) {
    for (const child of [...parent.childNodes]) {
      if (child.nodeType !== Node.TEXT_NODE) { split(child); continue }
      const parts = child.textContent.split(/(\s+)/).map(word => {
        if (!word.trim()) return word;
        const group = document.createElement('span');
        group.className = 'word';
        for (const {segment} of segmenter.segment(word)) {
          const span = document.createElement('span');
          span.className = 'glyph';
          span.style.setProperty('--wait', glyphs.length * 103 + 'ms');
          span.textContent = segment;
          group.append(span);
          glyphs.push(span);
        }
        return group;
      });
      child.replaceWith(...parts);
    }
  }
  split(title);
  if (enter) title.classList.add('enter');
  const section = title.closest('.gallery');
  bindMotion(section);
  function lift(e) {
    if (e.pointerType === 'touch' || reducedMotion.matches) return;
    const positions = glyphs.map(g => g.getBoundingClientRect());
    positions.forEach(({x,y,width,height},i) => {
      const distance = Math.hypot(e.clientX-x-width/2,e.clientY-y-height/2);
      const strength = e.type==='pointerleave' ? 0 : Math.max(0,1-distance/(height*1.25));
      glyphs[i].style.setProperty('--lift',(-.18*strength)+'em');
      glyphs[i].style.setProperty('--zoom',1+.12*strength);
    });
  }
  section.addEventListener('pointermove',lift);
  section.addEventListener('pointerleave',lift);
  if(theme==='snow')snowScene();
  if (theme==='somewhere') animateRiver(section);
}

function animateRiver(section) {
  // Coordinates in the original landscape, excluding the duvet and banks.
  const image = new Image();
  image.onload = () => {
    if (!section.isConnected) return;
    const streams = [...section.querySelectorAll('.meadow')].map(meadow => {
      const canvas = document.createElement('canvas');
      canvas.className = 'river';
      canvas.setAttribute('aria-hidden','true');
      canvas.width = 1260;
      canvas.height = 945;
      meadow.prepend(canvas);
      const ctx = canvas.getContext('2d');
      ctx.scale(3,3);
      ctx.clip(new Path2D('M90 201 Q94 189 129 185 Q111 197 143 206 Q184 213 222 229 Q262 245 224 266 L145 315 H0 V279 Q77 301 185 258 Q231 238 145 216 L116 203 Z'));
      return {canvas,ctx};
    });
    let last = -100;
    function frame(t) {
      if (!section.isConnected || reducedMotion.matches) return;
      requestAnimationFrame(frame);
      if (t-last<40) return;
      last=t;
      for (const {canvas,ctx} of streams) {
        const bounds=canvas.getBoundingClientRect();
        if (bounds.bottom<0 || bounds.top>innerHeight) continue;
        for (let y=185;y<315;y++) {
          const depth=(y-185)/130;
          const wave=y*.55-t*.0026;
          const dx=depth*(2.8*Math.sin(wave)+1.6*Math.sin(y*.23-t*.0017));
          const sy=y+depth*(.7*Math.sin(wave*1.7)-.8);
          ctx.drawImage(image,0,sy*image.height/315,image.width,image.height/315,dx,y,420,1);
        }
      }
    }
    requestAnimationFrame(frame);
  };
  image.src='assets/meadow.jpg';
}

let night=false, direction=1, lastGlobeGift, justWrapped;
function snowHome(title){
  const rows=Math.ceil(Math.sqrt(gifts.length*.75));
  const cols=Math.ceil(gifts.length/rows);
  const size=Math.min(54/cols,46/rows,12);
  const items=gifts.map((g,i)=>{
    const row=Math.floor(i/cols), count=Math.min(cols,gifts.length-row*cols);
    const x=50+(i%cols-(count-1)/2)*Math.min(48/Math.max(1,cols-1),54/cols);
    const y=47+(row-(rows-1)/2)*Math.min(36/Math.max(1,rows-1),46/rows);
    return `<button class="mini ${justWrapped===g.id?'just-wrapped':''}" data-gift="${g.id}" aria-label="${escape(g.name)}${claims.has(g.id)?', taken':''}" style="--item-size:${size};--phase:${(i%cols)/count*360+row*41}deg;--radius:${count===1?0:row===0?20:24}%;left:${x}%;top:${y}%;width:${size}%">${claims.has(g.id)?sprite(13):art(g)}</button>`;
  }).join('');
  justWrapped=null;
  return `<section class="gallery winter"><h1>${title}</h1>
    <div class="village">
    ${['west','east'].map(side=>`<button class="lamp ${side}" aria-pressed="${night}" aria-label="Night mode" title="Switch day and night"><img src="assets/lamp.png" alt=""></button>`).join('')}
    <div class="glass"><button class="explore" aria-label="Explore snow globe" data-gift="${gifts[0].id}"></button>
    <div class="miniatures">${items}</div><div class="flakes"></div></div></div>
    <div class="globe-actions"><button class="prompt" data-gift="${gifts[0].id}">Tap to explore</button></div></section>`;
}
function snowScene(gift){
  const host=main.querySelector('.winter,.detail');
  const field=host.querySelector('.flakes');
  if(gift){
    const index=gifts.indexOf(gift);
    lastGlobeGift=gift.id;
    host.style.setProperty('--dir',direction);
    host.querySelector('.detail-art').insertAdjacentHTML('beforebegin',`<div class="counter">${pad(index+1)} / ${pad(gifts.length)}</div>`);
    if(gifts.length>1){
      const artBox=host.querySelector('.detail-art');
      artBox.insertAdjacentHTML('beforeend','<button data-next="-1" aria-label="Previous gift">‹</button><button data-next="1" aria-label="Next gift">›</button>');
      host.onclick=e=>{const step=e.target.closest('[data-next]');if(step) browseSnow(+step.dataset.next)};
      let start;
      host.ontouchstart=e=>start=e.touches[0];
      host.ontouchend=e=>{
        if(!start)return;
        const end=e.changedTouches[0],dx=start.clientX-end.clientX;
        if(Math.abs(dx)>Math.max(50,Math.abs(start.clientY-end.clientY)))browseSnow(Math.sign(dx));
      };
    }
  }else{
    const glass=host.querySelector('.glass');
    for(const lamp of host.querySelectorAll('.lamp'))lamp.onclick=()=>{
      night=!night;
      document.body.classList.toggle('midnight',night);
      host.querySelectorAll('.lamp').forEach(l=>l.setAttribute('aria-pressed',night));
    };
    host.onpointermove=e=>{
      if(reducedMotion.matches||e.pointerType==='touch')return;
      const x=(e.clientX/innerWidth-.5);
      glass.style.setProperty('--tilt',x*9+'deg');
      glass.style.setProperty('--shine',30+x*40+'%');
    };
    host.onpointerleave=()=>glass.removeAttribute('style');
  }
  if(reducedMotion.matches)return;
  for(let i=0;i<85;i++){
    const flake=document.createElement('b');
    const layer=i%3;
    flake.style.cssText=`left:${Math.random()*100}%;top:${Math.random()*100}%;width:${2+layer*1.5}px;animation-duration:${8+layer*4+Math.random()*4}s;animation-delay:-${Math.random()*20}s`;
    field.append(flake);
  }
}
function browseSnow(step){
  if(busy||gifts.length<2)return;
  direction=step;
  const i=gifts.findIndex(g=>g.id===lastGlobeGift);
  history.replaceState(null,'','#'+prefix+'gift/'+gifts[(i+step+gifts.length)%gifts.length].id);
  render();
  main.querySelector('[data-next="'+step+'"]').focus({preventScroll:true});
}
document.addEventListener('keydown',e=>{
  if(document.querySelector('dialog[open]')||theme!=='snow'||!main.querySelector('.detail'))return;
  if(e.key==='Escape')navigate();
  if(['ArrowLeft','ArrowRight'].includes(e.key))browseSnow(e.key==='ArrowLeft'?-1:1);
});

function gallery(){
  const title=theme==='still' ? '<i>'+escape(name)+'’s</i> Wishlist' : escape(name)+'’s Wishlist';
  if(theme==='snow')return snowHome(title);
  const heading=theme==='sunday'?`<div class="folio">VOL. 01 <hr> ${new Date().toLocaleDateString('en-US',{month:'long',year:'numeric'})}</div><h1>${escape(name)}’s <i>Wish</i> List</h1>`:`<h1>${title}</h1>`;
  const tabs=theme==='archive'?`<div class="tabs">${['All',...folders].map((f,i)=>`<button data-tab="${i}" aria-pressed="${i===folder}">${escape(f)}</button>`).join('')}</div>`:'';
  const controls=theme==='deck'?`<div class="steps"><button aria-label="Previous gift" data-step="-1">←</button><button aria-label="Next gift" data-step="1">→</button></div><div class="swatches">${colors.map((c,i)=>`<button aria-label="${['Rose','Sky','Sage','Lilac','Peach'][i]} palette" style="background:${c}" data-color="${i}"></button>`).join('')}</div>`:'';

  const tiles=theme==='wedding'?[]:gifts.map((g,i)=>{
    if(theme==='archive'&&folder>0&&(g.category||'Wishes')!==folders[folder-1])return '';
    const d=(i-card+gifts.length+Math.floor(gifts.length/2))%gifts.length-Math.floor(gifts.length/2);
    if(theme==='deck'&&Math.abs(d)>4)return '';

    const side=theme==='deck'&&d!==0;
    return `<button ${side?'data-card="'+i+'"':'data-gift="'+g.id+'"'} class="tile ${claims.has(g.id)?'taken':''}" aria-label="${side?'Select ':''}${escape(g.name)}${claims.has(g.id)?', taken':''}" style="--d:${d};--z:${10-Math.abs(d)};--delay:-${i*.73}s">
      <small>${pad(i+1)}${theme==='deck'?' / '+pad(gifts.length):''}</small>${art(g)}
      <span class="caption">${escape(g.name)}</span>
      ${theme==='archive'?`<em>${escape(g.description)}</em>`:''}
    </button>`;
  });
  if(theme==='wedding'){
    const date=Date.parse(config.date+'T12:00:00Z');
    const when=Number.isFinite(date)?new Date(date).toLocaleDateString('en-US',{timeZone:'UTC',dateStyle:'long'}):'';
    return weddingCover(when);
  }
  const content=theme==='somewhere'
    ? `<div class="meadow"><div class="clouds"></div>${tiles.join('')}</div>`
    : tiles.join('');
  return `<section class="gallery">${heading}${tabs}<div class="tiles">${content}</div>${controls}</section>`;
}
function turn(step){
  card=(card+step+gifts.length)%gifts.length;
  showGallery();
}
let down;
main.addEventListener('touchstart',e=>{down=e.touches[0].clientX},{passive:true});
main.addEventListener('touchend',e=>{
  const dx=down-e.changedTouches[0].clientX;
  if(theme==='deck'&&main.querySelector('.gallery')&&Math.abs(dx)>45)turn(Math.sign(dx));
});
document.addEventListener('keydown',e=>{
  if(!document.querySelector('dialog[open]')&&theme==='deck'&&main.querySelector('.gallery')&&e.target!==picker&&['ArrowLeft','ArrowRight'].includes(e.key))turn(e.key==='ArrowLeft'?-1:1);
});

function art(gift) {
  if(!gift.image && Number.isInteger(gift.object) && gift.object>=8 && gift.object<8+homeGifts.length){
    const i=gift.object-8;
    return `<span aria-hidden="true" class="sprite" style="background-image:url(assets/registry-${Math.floor(i/4)}.png);background-size:200% 200%;background-position:${i%2*100}% ${Math.floor(i%4/2)*100}%"></span>`;
  }
  if(!gift.image && Number.isInteger(gift.object) && (theme!=='christmas'||gift.object===1)){
    const i=gift.object;
    return `<span aria-hidden="true" class="sprite object" style="background-position:${i%3*50}% ${Math.floor(i/3)*50}%"></span>`;
  }
  return gift.image ? `<img class="sprite custom" src="assets/${escape(gift.image)}" alt="">` : sprite(gift.sprite);
}
function escape(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function sprite(index, className = '') {
  const cell = Math.max(0, Math.min(15, Number(index) || 0));
  return `<span class="sprite ${className}" aria-hidden="true" style="background-position:${(cell % 4) * 100 / 3}% ${Math.floor(cell / 4) * 100 / 3}%"></span>`;
}

function ribbon() {
  return '<svg class="ribbon" viewBox="0 0 70 70" aria-hidden="true"><path d="M35 0v31M34 33C13 12 7 30 22 35l12-2c21-24 31-4 15 1l-15-1-12 20m14-18 10 19"/></svg>';
}

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('visible'), 4400);
}

function navigate(path = '') {
  if (route() === path) render();
  else location.hash = prefix+path;
}

function setMenu(open) {
  menu.hidden = !open;
  menuToggle.setAttribute('aria-expanded', String(open));
}

function home() {
  const wrapped = gifts.filter(g => claims.has(g.id));
  return `<section class="home" aria-label="${escape(name)}’s wishlist tree">
    <h1 class="tree-title" aria-label="${escape(name)}’s WISHLIST"><canvas width="1800" height="440" aria-hidden="true"></canvas></h1>
    <div class="stage">
      ${wrapped.length ? `<a class="wrapped" href="#wrapped">${sprite(13)}<span class="wrap-count">${wrapped.length} taken</span></a>` : ''}
      <div class="star-light" aria-hidden="true"></div><div class="sage-paper" aria-hidden="true"></div><div class="floor"></div><div class="boxes left">${sprite(13)}</div><div class="boxes right">${sprite(14)}</div><img class="tree" src="assets/tree.png" alt="" draggable="false"><img class="tree boughs" src="assets/tree.png" alt="" draggable="false">
      ${gifts.slice(0, positions.length).map((gift, index) => {
        const [x,y,size,tilt,layer] = positions[index];
        const claimed=claims.has(gift.id);
        if (claimed) return '';
        return `<button class="gift ${hangingGifts.has(index) ? 'hanging' : 'ground'}" data-gift="${escape(gift.id)}" aria-label="${escape(gift.name)}, open" style="--x:${x}%;--y:${y}%;--size:${size}%;--tilt:${tilt}deg;--layer:${layer}" data-tilt="${tilt}">${hangingGifts.has(index) ? ribbon() : ''}${art(gift)}<span class="gift-label">${escape(gift.name)}</span></button>`;
      }).join('')}
    </div>
    ${gifts.length > positions.length ? `<section class="extra-gifts"><h2>A few more wishes</h2><div class="list-grid">${gifts.slice(positions.length).map(listItem).join('')}</div></section>` : ''}
  </section>`;
}

function listItem(gift) {
  const claimed=claims.has(gift.id);
  return `<a class="list-item" href="#${prefix}gift/${encodeURIComponent(gift.id)}">${art(gift)}<h2 class="${claimed ? 'crossed' : ''}">${escape(gift.name)}</h2><span class="list-status">${shared?'View gift':claimed ? 'Taken' : 'Still open'}</span></a>`;
}

function detail(gift) {
  const id=gift.id, shop=safeUrl(gift.url), mine=claims.get(id);
  return `<section class="detail">
    <div class="detail-art">${art(gift)}</div>
    <h1>${escape(gift.name)}</h1><p class="description">${escape(gift.description)}</p>
    ${shared ? (shop ? `<a class="button coral" href="${escape(shop)}" target="_blank" rel="noopener noreferrer">Shop gift ↗</a><p class="subtle">${escape(new URL(shop).hostname)}</p>` : '') : mine===false ? '<p class="status">Taken</p>' : `<div class="button-row">
      ${shop ? `<a class="button" href="${escape(shop)}" target="_blank" rel="noopener noreferrer">Shop gift ↗</a>` : ''}
      ${mine ? `<a class="button coral" href="#note/${id}">Gift note</a>` : `<button class="button coral" data-claim="${id}">Mark as claimed</button>`}
    </div>`}
    ${mine ? `<div class="detail-tools"><button class="text-button" data-undo="${id}">Undo claim</button></div>` : ''}
  </section>`;
}

function render(){
  cancelAnimationFrame(animationFrame);
  giftArrivals.forEach(a=>a.cancel());
  giftArrivals=[];
  setMenu(false);
  const [view,id]=route().split('/');
  const gift=gifts.find(g=>g.id===id);
  const list=view==='wrapped'||view==='list';
  const tree=!gift&&!list;
  document.querySelector('.back-link').hidden=tree;
  menuToggle.hidden=!tree||demo||!!live;
  document.querySelector('.header-browse').hidden=!tree;
  document.querySelector('#open-count').textContent=shared?gifts.length+(gifts.length===1?' gift':' gifts'):(gifts.length-claims.size)+' of '+gifts.length+' still open';
  document.body.dataset.theme=theme;
  document.body.dataset.invite=theme==='wedding'?invitation:'';
  document.body.classList.toggle('midnight',theme==='snow'&&night&&tree);
  document.querySelector('.back-link').textContent=theme==='christmas'?'← Back to tree':theme==='wedding'?'← Back to registry':theme==='snow'?'← Back to globe':'← Back to wishes';
  picker.hidden=!tree||shared||!!live;
  if(shared)document.querySelector('.back-link').href='#'+prefix;
  if(tree&&theme!=='christmas'){
    showGallery(!main.querySelector('.gallery') || picker===document.activeElement);
  } else if(list){
    const items=view==='wrapped'?gifts.filter(g=>claims.has(g.id)):gifts;
    main.innerHTML=`<section class="gift-list"><h1>${view==='wrapped'?'Wrapped gifts':'All wishes'}</h1><div class="list-grid">${items.map(listItem).join('')}</div></section>`;
  } else if(tree){
    main.innerHTML=home();
    startWind();
    animateTitle();
    animateGiftArrival();
  } else if(theme==='wedding'&&view==='thanks'&&claims.get(id)){
    main.innerHTML=thankYou(id);
    celebrate(id);
  } else main.innerHTML=view==='note'&&claims.get(id)?noteView(gift):detail(gift);
  if(theme==='snow'&&main.querySelector('.detail')){
    main.querySelector('.detail').insertAdjacentHTML('afterbegin','<div class="flakes"></div>');
    snowScene(gift);
  }
  window.scrollTo(0,0);
  if(theme==='wedding'&&tree&&opened&&browsing)main.querySelector('.collection')?.scrollIntoView({behavior:'instant'});
}

let busy=false;
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  const data=button.dataset;
  if(button===menuToggle) return setMenu(menu.hidden);
  if(data.action==='list'&&theme==='wedding'){main.querySelector('.registry-link')?.click();return}
  if(data.action==='list') return navigate('list');
  if(data.action==='share'){
    setMenu(false);
    try {await navigator.clipboard.writeText(location.href.split('#')[0]);toast('Link copied.')}
    catch {toast('Copy the page address to share.')}
    return;
  }
  if(data.color!==undefined)return tint(Number(data.color));
  if(data.tab!==undefined){folder=Number(data.tab);showGallery();main.querySelector(`[data-tab="${folder}"]`).focus();return}
  if(data.card!==undefined)return turn(Number(data.card)-card);
  if(data.step)return turn(Number(data.step));
  if(data.gift){
    return navigate('gift/'+data.gift);
  }
  if ('openLetter' in data || 'closeLetter' in data) {
    const opening = 'openLetter' in data;
    const layout = document.querySelector('.note-layout');
    layout.classList.toggle('is-writing', opening);
    layout.querySelector('.folded-letter').hidden = opening;
    layout.querySelector('.note-choices').hidden = opening;
    layout.querySelector('.note-editor').hidden = !opening;
    const toggle = layout.querySelector('.letter-toggle');
    toggle.setAttribute('aria-expanded', String(opening));
    if (opening) document.querySelector('#letter').focus();
    else {
      toggle.querySelector('span').textContent = document.querySelector('#letter').value.trim() ? 'Edit your note' : 'A little note?';
      toggle.focus();
    }
  }
  busy=true;
  try {
    if(data.claim){
      await sync('claim',data.claim);
      if(theme==='wedding'&&claims.get(data.claim)&&!reducedMotion.matches){
        const item=main.querySelector('.detail-art');
        if(item){
          await item.animate([{scale:'1'},{scale:'.08',rotate:'-8deg'}],300).finished;
          item.innerHTML='<span class="wrapped"></span>';
          await item.animate([{scale:'.08'},{scale:'1.07'},{scale:'1'}],560).finished;
          if(!item.isConnected)return;
        }
      }
      if(theme==='snow'){
        justWrapped=data.claim;
        const item=main.querySelector('.detail-art .sprite');
        if(item&&!reducedMotion.matches){
          await item.animate([{transform:'scale(1)'},{transform:'scale(.05) rotate(12deg)'}],{duration:280}).finished;
          item.outerHTML=sprite(13);
          await main.querySelector('.detail-art .sprite')?.animate([{transform:'scale(.1)'},{transform:'scale(1.08)'},{transform:'scale(1)'}],500).finished;
        }
      }
      navigate((theme==='wedding'?'thanks/':'note/')+data.claim);
      if(theme!=='wedding')toast('Gift claimed.');
    } else if(data.undo){
      await sync('undo',data.undo);
      localStorage.removeItem(noteKey+data.undo);
      render();
      toast('This wish is open again.');
    } else if(data.save){
      const note=document.querySelector('#letter').value.trim();
      const share=data.save==='visible';
      await sync('share',data.id,share?note:'');
      localStorage.setItem(noteKey+data.id,note);
      navigate();
      toast(demo?'Preview saved. No note was sent.':share&&note?'Note shared.':'Gift claimed.');
    }
  } catch(error){if(live)await sync().catch(()=>{});render();toast(error.message)}
  finally {busy=false}
});
window.addEventListener('hashchange',()=>{
  if(live&&location.hash.startsWith('#edit='))return location.reload();
  if(demo && (shared?!location.hash.startsWith('#'+prefix):location.hash.startsWith('#w=')))location.reload();
  else render();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
async function refresh(){
  if(busy||main.querySelector('.opening,.thanks')||(document.hidden&&main.children.length)||document.querySelector('#letter, dialog[open]'))return;
  const before=JSON.stringify([...claims]);
  try{
    await sync();
    if(!busy && !document.querySelector('#letter') && (!main.children.length || before!==JSON.stringify([...claims])))render();
  }catch{toast('Unable to refresh gifts. Retrying…')}
}
await refresh();
if(shared){
  const banner=document.createElement('aside');
  banner.className='trybar';
  banner.innerHTML='<span>Shared wishlist</span><a href="?demo">Make your own ↗</a>';
  document.body.prepend(banner);
 }else{
  if(demo||manager)startEditor();
  if(!demo){
    setInterval(refresh,live?4000:15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  }
}
function noteView(gift) {
  const draft=localStorage.getItem(noteKey+gift.id)||'';
  const credit=gift.name;
  return `<section class="note-view">
    <div class="note-layout">
      <div class="claim-gift">
        <h1 class="note-gift-art" aria-label="Gift ${escape(gift.name)}">${art(gift)}</h1>
        <p class="gift-credit">${escape(credit)}</p>
      </div>
      <div class="letter-column folded-letter">
        <button class="letter-toggle" data-open-letter aria-expanded="false" aria-controls="note-editor">
          <svg viewBox="0 0 240 160" aria-hidden="true"><defs><linearGradient id="paper-fold" x2="0" y2="1"><stop stop-color="#fff0d6"/><stop offset="1" stop-color="#eed1a7"/></linearGradient></defs><rect x="9" y="12" width="222" height="138" rx="9" fill="url(#paper-fold)" stroke="#d8ba8c" stroke-width="2"/><path d="M12 145 94 77M228 145 146 77" fill="none" stroke="#d8ba8c" stroke-width="2"/><path d="M12 18 112 94Q120 101 128 94L228 18" fill="#f9e6c7" stroke="#d8ba8c" stroke-width="2"/><path d="M120 113C83 91 103 76 120 91C137 76 157 91 120 113" fill="#e99a7e" stroke="#d8886e"/></svg>
          <span>${draft.trim() ? 'Edit your note' : 'A little note?'}</span>
        </button>
      </div>
      <div class="note-choices">
        <div><button class="button" data-save="private" data-id="${escape(gift.id)}">Surprise ${escape(name)}</button><p>Keep the note on this device.</p></div>
        <div><button class="button coral" data-save="visible" data-id="${escape(gift.id)}">Let ${escape(name)} know</button><p>${demo?'Preview only. Nothing is sent.':'Share your note with '+escape(name)+'.'}</p></div>
      </div>
      <div class="note-editor" id="note-editor" hidden>
        <label for="letter">A little note for ${escape(name)}</label>
        <textarea id="letter" maxlength="600" placeholder="You can write a note here if you like…" aria-label="Optional note to ${escape(name)}">${escape(draft)}</textarea>
        <button class="button" data-close-letter>Done writing</button>
      </div>
    </div>
  </section>`;
}
async function animateTitle() {
  const canvas = main.querySelector('.tree-title canvas');
  try { await document.fonts.load('700 78px DynaPuff'); } catch {}
  if (!canvas.isConnected) return;
  const ctx = canvas.getContext('2d');
  ctx.scale(2,2);
  ctx.font = '700 78px DynaPuff, Itim, sans-serif';
  ctx.textAlign = 'center';
  const letters = [...(name+'’s WISHLIST')];
  const size=Math.min(78,78*780/ctx.measureText(letters.join('')).width);
  ctx.font=`700 ${size}px DynaPuff, sans-serif`;
  const widths = letters.map(l => ctx.measureText(l).width + 3);
  const width = widths.reduce((a,b) => a+b);
  const start = performance.now();
  const play = !titleIntroPlayed && !reducedMotion.matches;
  titleIntroPlayed = true;
  const lifts = letters.map(()=>0);
  let px = -999, py = -999, frame;
  const home = canvas.closest('.home');
  const light = home.querySelector('.star-light');
  const tree = home.querySelector('.tree');
  function alignStar() {
    if (!tree.naturalWidth) return;
    const height = Math.min(tree.clientHeight,tree.clientWidth*tree.naturalHeight/tree.naturalWidth);
    light.style.top = (tree.offsetTop + tree.clientHeight/2 - height*.395)+'px';
  }
  tree.addEventListener('load',alignStar);
  new ResizeObserver(alignStar).observe(tree);
  function move(e) {
    if (e.pointerType === 'touch' || reducedMotion.matches) return;
    const rect = canvas.getBoundingClientRect();
    px = e.type === 'pointerleave' ? -999 : (e.clientX-rect.left)*900/rect.width;
    py = (e.clientY-rect.top)*220/rect.height;
    const r = light.getBoundingClientRect();
    const power = px < 0 ? 0 : Math.max(0,1-Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)/100);
    light.style.opacity = power;
    if (!frame) frame = requestAnimationFrame(draw);
  }
  home.addEventListener('pointermove',move);
  home.addEventListener('pointerleave',move);
  function draw(now) {
    frame = 0;
    let moving = false;
    if (!canvas.isConnected) return;
    ctx.clearRect(0,0,900,220);
    let x = (900-width)/2;
    letters.forEach((letter,i) => {
      const p = play ? Math.min(1,Math.max(0,(now-start-i*103)/900)) : 1;
      const phase = p*Math.PI*2;
      x += widths[i]/2;
      const u = (x-450)/(width/2);
      const target = Math.max(0,1-Math.hypot(px-x,py-74-57*u*u)/105);
      lifts[i] += (target-lifts[i])*.19;
      if (Math.abs(target-lifts[i]) > .002) moving = true;
      ctx.save();
      ctx.translate(x-39*(1-p)-Math.sin(phase)*21,104-14*lifts[i]+57*u*u+(36*Math.sin(phase+.4)+13)*(1-p));
      ctx.scale(1+.12*lifts[i],1+.12*lifts[i]);
      ctx.rotate(.31*u-.32*Math.sin(phase)*(1-p));
      ctx.globalAlpha = Math.min(1,p*4);
      ctx.fillStyle = '#f2c866';
      ctx.fillText(letter,1,4);
      const ink = ctx.createLinearGradient(0,-61,0,1);
      ink.addColorStop(0,'#a5b347');
      ink.addColorStop(.55,'#64872c');
      ink.addColorStop(1,'#39651e');
      ctx.fillStyle = ink;
      ctx.fillText(letter,0,0);
      ctx.restore();
      x += widths[i]/2;
    });
    if (moving || (play && now-start < 2450)) frame = requestAnimationFrame(draw);
  }
  draw(start);
}

function animateGiftArrival() {
  if (giftsHaveArrived) return;
  giftsHaveArrived = true;
  if (reducedMotion.matches) return;
  const gifts = [...document.querySelectorAll('.stage .gift')];
  gifts.forEach((gift, index) => {
    const wave = gift.classList.contains("ground") ? 3 : Math.floor(parseFloat(gift.style.getPropertyValue("--y")) / 25);
    const rect = gift.getBoundingClientRect();
    const drop = Math.max(0, rect.bottom) + 80;
    const drift = ((index * 37) % 101) - 50;
    // Individual translate/rotate compose with the existing wind transform.
    const animation = gift.animate([
      { translate: `${drift}px ${-drop}px`, rotate: `${drift * .35}deg`, opacity: 0, offset: 0 },
      { opacity: 1, offset: .12 },
      { translate: '0px 7px', rotate: '2deg', opacity: 1, offset: .78 },
      { translate: '0px -4px', rotate: '-1deg', opacity: 1, offset: .9 },
      { translate: '0px 0px', rotate: '0deg', opacity: 1, offset: 1 }
    ], {
      duration: 1850 + (index % 4) * 110,
      delay: 350 + wave * 720 + (index * 173 % 620),
      easing: 'cubic-bezier(.38,.05,.52,1)',
      fill: 'backwards'
    });
    giftArrivals.push(animation);
    // A focused gift is immediately available to keyboard users.
    gift.addEventListener('focus', () => animation.cancel(), { once: true });
  });
}

function startWind() {
  const stage = document.querySelector('.stage');
  if (!stage || reducedMotion.matches) return;
  const items = [...stage.querySelectorAll('.hanging')].map(element => ({ element, tilt: Number(element.dataset.tilt), angle: 0, velocity: 0 }));
  const pointer = { x: -10000, y: -10000, vx: 0 };
  let previousX;
  stage.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const rect = stage.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.vx = previousX === undefined ? 0 : Math.max(-20, Math.min(20, pointer.x - previousX));
    previousX = pointer.x;
  });
  stage.addEventListener('pointerleave', () => { pointer.x = -10000; previousX = undefined; });
  const boughs = stage.querySelector('.boughs');
  let depth = 0;
  let previousTime = 0;
  const tick = time => {
    const dt = Math.min((time - previousTime) / 16.67 || 1, 2);
    previousTime = time;
    const target = pointer.x < 0 ? 0 : pointer.x / stage.clientWidth - .5;
    depth += (target-depth) * .08 * dt;
    boughs.style.translate = (depth * 9) + 'px';
    for (const item of items) {
      const x = item.element.offsetLeft;
      const y = item.element.offsetTop + item.element.offsetHeight / 2;
      const distance = Math.hypot(pointer.x - x, pointer.y - y);
      const strength = Math.max(0, 1 - distance / 220);
      const force = strength * (pointer.vx * .13 + (pointer.x - x) * .007);
      item.velocity += (force - item.angle * .045) * dt;
      item.velocity *= Math.pow(.89, dt);
      item.angle = Math.max(-14, Math.min(14, item.angle + item.velocity * dt));
      item.element.style.transform = `translateX(-50%) translateX(${depth * 14}px) rotate(${item.tilt + item.angle}deg)`;
    }
    pointer.vx *= .9;
    stage.querySelectorAll('.boxes').forEach((box, index) => {
      const shift = -depth * (index ? 5 : 3);
      box.style.transform = `translateX(${shift}px)`;
    });
    animationFrame = requestAnimationFrame(tick);
  };
  animationFrame = requestAnimationFrame(tick);
}

function startEditor(){
  const bar=document.createElement('aside');
  bar.className='trybar';
  bar.innerHTML='<span>Preview</span><button>Make it yours</button><button class="share">Share ↗</button>';
  document.body.prepend(bar);
  if(builder)bar.querySelector('.share').textContent='Create & share';
  if(manager){
    bar.querySelector('span').textContent='Owner';
    bar.querySelector('button').textContent='Edit list';
  }
  bar.querySelector('.share').onclick=()=>manager?showLinks(live,owner):builder?publish({...config,theme,entrance:invitation},true).catch(e=>toast(e.message)):shareList({...config,theme,entrance:invitation});
  menu.querySelector('[data-action=share]').hidden=true;
  const dialog=document.createElement('dialog');
  dialog.className='maker';
  dialog.setAttribute('aria-label','Edit your wishlist');
  document.body.append(dialog);
  bar.querySelector('button').onclick=()=>{
    let items=structuredClone(gifts);
    dialog.innerHTML=`<form>
      <header><h2>Make it yours</h2><button type="button" aria-label="Close">×</button></header>
      <label>Your name<input name="owner" required maxlength="35" value="${escape(name)}"></label>
      <label>Style<select name="styleId">${Object.entries(themes).map(([id,label])=>`<option value="${id}" ${id===theme?'selected':''}>${label}</option>`).join('')}</select></label>
      <div class="couple"><label>Invitation<select name="entrance">${Object.entries(entrances).map(([k,v])=>`<option value="${k}" ${k===invitation?'selected':''}>${v}</option>`).join('')}</select></label><label>Wedding date (optional)<input type="date" name="date" value="${escape(config.date)}"></label><label>Welcome message (optional)<input maxlength="180" name="message" value="${escape(config.message)}" placeholder="We’re so happy to celebrate with you."></label>
      <label>Thank-you card (visible to guests)<input name="thanks" maxlength="180" value="${escape(config.thanks)}" placeholder="Thank you for being part of our story!"></label>
      <label>Couple photo (visible to guests)<input type="file" accept="image/*" name="portrait"></label>
      <img width="80" height="80" alt="Photo preview" hidden><button type="button" class="remove-photo" hidden>Remove photo</button></div>
      <div class="gift-edit"></div>
      <div class="edit-list"></div>
      <footer><button type="submit">Preview my list</button><button type="button" class="share">Share ↗</button></footer>
      <small>Edits stay in this browser. Share creates a view-only link.</small><details><summary>More options</summary><button type="button" class="download">Download list</button></details>
    </form>`;
    const form=dialog.querySelector('form'),editor=form.querySelector('.gift-edit'),list=form.querySelector('.edit-list');
    form.querySelector('header button').onclick=()=>dialog.close();
    const connected=manager||builder;
    let photo=config.photo||'';
    const preview=form.querySelector('.couple img'),remove=form.querySelector('.remove-photo');
    function setPhoto(src){
      photo=src;
      preview.hidden=remove.hidden=!src;
      if(src)preview.src=src;
      else preview.removeAttribute('src');
    }
    setPhoto(photo);
    remove.onclick=()=>{setPhoto('');form.elements.portrait.value=''};
    form.elements.portrait.onchange=async e=>{
      const file=e.target.files[0];
      if(!file)return;
      const url=URL.createObjectURL(file);
      const img=new Image();
      const actions=form.querySelectorAll('footer button');
      actions.forEach(b=>b.disabled=true);
      try{
        img.src=url;
        await img.decode();
        const side=Math.max(img.naturalWidth,img.naturalHeight);
        const canvas=document.createElement('canvas');
        for(const size of [900,720,600,480,360,240,160]){
          canvas.width=Math.max(1,Math.round(img.naturalWidth*size/side));
          canvas.height=Math.max(1,Math.round(img.naturalHeight*size/side));
          canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
          const src=canvas.toDataURL('image/jpeg',.8);
          if(src.length<52000){setPhoto(src);return}
        }
        throw Error();
      }catch{form.querySelector('small').textContent='Please choose another photo.'}
      finally{URL.revokeObjectURL(url);actions.forEach(b=>b.disabled=false);draw()}
    };
    const weddingFields=()=>{
      const wedding=form.elements.styleId.value==='wedding';
      form.querySelector('.couple').hidden=!wedding;
      form.elements.owner.parentNode.firstChild.textContent=wedding?'Couple’s names':'Your name';
      form.elements.owner.placeholder=wedding?'Alex & Sam':'Mia';
    };
    form.elements.styleId.onchange=()=>{
      weddingFields();
      const wedding=form.elements.styleId.value==='wedding';
      items=items.map(g=>starterCopy(g,wedding));
      if(editing===-1)draw();
    };
    weddingFields();
    if(connected){
      form.querySelector('small').textContent='Save your private editing link to come back on another device.';
      form.querySelector('[type=submit]').textContent=manager?'Save changes':'Preview my list';
      if(!manager)form.querySelector('.share').textContent='Create & share';
      if(manager){
        form.querySelector('h2').textContent='Edit list';
        form.querySelector('.share').textContent='Save & share';
        for(const n of notes){
          const line=document.createElement('p');
          line.textContent=gifts.find(g=>g.id===n.id)?.name+' — '+n.note;
          form.append(line);
        }
      }
    }
    let editing=-1;
    function draw(){
      list.innerHTML=items.map((g,i)=>`<div><button type="button" data-edit="${i}">${escape(g.name)}</button><button type="button" data-remove="${i}" aria-label="Remove ${escape(g.name)}">×</button></div>`).join('');
      form.querySelectorAll('footer button').forEach(b=>b.disabled=!items.length||editing!==-1);
    }
    function edit(i){
      editing=i;
      const g=items[i]||{};
      editor.innerHTML=`<label>Gift name<input name="wish" required maxlength="80" placeholder="Linen notebook" value="${escape(g.name)}"></label>
        <label>Shop link (optional)<input name="shop" maxlength="4096" type="url" pattern="https?://.+" placeholder="https://" value="${escape(g.url)}"></label>
        <label>Why you like it (optional)<input name="why" maxlength="240" value="${escape(g.description)}"></label>
        <label>Category<input name="group" maxlength="35" value="${escape(g.category)}" placeholder="Wishes"></label>
        <fieldset><legend>Choose an illustration</legend>${artOptions.map((a,j)=>`<label title="${escape(a.name)}"><input type="radio" name="artwork" aria-label="${escape(a.name)}" value="${j}" ${artworkIndex(g)===j?'checked':''}>${art(a)}</label>`).join('')}</fieldset>
        <button type="button" class="apply">${i<0?'Add gift':'Save gift'}</button> <button type="button" class="cancel">Cancel</button>`;
      editor.querySelector('.cancel').onclick=()=>edit(-1);
      editor.querySelector('.apply').onclick=apply;
      if(i===-1){
        editor.innerHTML='<button type="button" class="add">+ Add gift</button> <button type="button" class="clear">Start fresh</button>';
        editor.querySelector('.add').onclick=()=>edit(-2);
        editor.querySelector('.clear').onclick=()=>{items=[];draw();edit(-2)};
      }else form.elements.wish.focus();
      draw();
    }
    function apply(){
      if(!form.reportValidity())return;
      const f=new FormData(form);
      if(!f.get('wish').trim())return form.elements.wish.focus();
      const a=artOptions[Number(f.get('artwork'))];
      const entry={id:items[editing]?.id||'wish-'+crypto.randomUUID(),name:f.get('wish').trim(),description:f.get('why').trim(),category:f.get('group').trim()||'Wishes',sprite:a?.sprite??13,object:a?.object,url:safeUrl(f.get('shop'))};
      if(editing<0)items.unshift(entry);else items[editing]=entry;
      edit(-1);
    }
    list.onclick=e=>{
      if(editing!==-1)return;
      const d=e.target.dataset;
      if(d.edit!==undefined)edit(+d.edit);
      if(d.remove!==undefined){items.splice(+d.remove,1);draw()}
    };
    const draft=()=>({...(form.elements.styleId.value==='wedding'&&{photo,thanks:form.elements.thanks.value.trim()}),name:form.elements.owner.value.trim(),theme:form.elements.styleId.value,entrance:form.elements.entrance.value,date:form.elements.date.value,message:form.elements.message.value.trim(),gifts:items.map(g=>starterCopy(g,form.elements.styleId.value==='wedding'))});
    async function save(share){
      form.querySelectorAll('footer button').forEach(b=>b.disabled=true);
      try{await publish(draft(),share)}
      catch(e){form.querySelector('small').textContent=e.message;draw()}
    }
    form.onsubmit=e=>{
      e.preventDefault();
      if(editing!==-1)return apply();
      if(!items.length||!draft().name)return form.elements.owner.focus();
      if(manager)return save(false);
      localStorage.setItem(draftFor(draft().theme), JSON.stringify(draft()));
      location.assign(location.pathname+(builder?'?create':'?demo')+'&theme='+draft().theme);
    };
    form.querySelector('.share').onclick=()=>{
      if(!form.reportValidity()||!draft().name||!items.length||editing!==-1)return;
      if(connected)return save(true);
      localStorage.setItem(draftFor(draft().theme), JSON.stringify(draft()));
      dialog.onclose=()=>location.assign(location.pathname+(builder?'?create':'?demo')+'&theme='+draft().theme);
      shareList(draft());
    };
    form.querySelector('.download').onclick=()=>{
      if(!form.reportValidity()||!draft().name||!items.length||editing!==-1)return;
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify(draft(),null,2)],{type:'application/json'}));
      link.download='wishlist.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    };
    edit(-1);dialog.showModal();
  };
}

function moveStationery(e){
  if(theme!=='wedding'||reducedMotion.matches)return;
  const view=e.target.closest('.stagebook,.still-set');
  if(view){
    const rect=view.getBoundingClientRect();
    const x=(e.clientX-rect.left)/rect.width,y=(e.clientY-rect.top)/rect.height;
    view.style.setProperty('--sun-x',100*x+'%');
    view.style.setProperty('--sun-y',100*y+'%');
    view.style.setProperty('--wind',String(2*x-1));
    view.style.setProperty('--lift-y',String(2*y-1));
  }
  document.body.style.setProperty('--light',100*e.clientX/innerWidth+'%');
  document.body.style.setProperty('--drift',(e.clientY/innerHeight-.5)*20+'px');
}
document.addEventListener('pointermove',moveStationery);
document.addEventListener('scroll',()=>{
 if(theme==='wedding'&&!reducedMotion.matches)document.body.style.setProperty('--drift',Math.sin(scrollY/230)*16+'px');
});

// Give touch a preview during the press without delaying link navigation.
document.addEventListener('pointerdown', event=>{
  const item=event.target.closest('.list-item');
  if(!item || event.pointerType==='mouse')return;
  item.setPointerCapture(event.pointerId);
  item.classList.add('pressed');
  item.addEventListener('lostpointercapture',()=>item.classList.remove('pressed'),{once:true});
});
