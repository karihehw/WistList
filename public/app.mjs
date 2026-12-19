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

const samples=await (await fetch('wishlist.json')).json();
const demo=location.hostname.endsWith('.github.io')||new URLSearchParams(location.search).has('demo');
const draftKey='wistlist-preview-v1';
const shared=demo && location.hash.startsWith('#w=');
const prefix=shared?location.hash.slice(1).split('!')[0]+'!':'';
const route=()=>location.hash.slice(1+prefix.length);
const artOptions=[...samples.gifts,{name:'Wrapped present',sprite:13}];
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
    const [owner,style,rows]=JSON.parse(await new Blob(chunks).text());
    const valid=(s,n)=>typeof s==='string'&&s.length<=n;
    if(!valid(owner,35)||!owner.trim()||!valid(style,20)||!Array.isArray(rows)||!rows.length||rows.length>200)throw Error();
    return {name:owner,theme:style,gifts:rows.map(([title,description,category,url,index],i)=>{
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
    const rows=list.gifts.map(g=>[g.name,g.description||'',g.category||'',g.url||'',artOptions.findIndex(a=>a.sprite===g.sprite)]);
    const json=JSON.stringify([list.name,list.theme,rows]);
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
const config=shared?await unpack():demo&&localStorage.getItem(draftKey)?JSON.parse(localStorage.getItem(draftKey)):samples;
const {name,gifts,theme:defaultTheme}=config;
const noteKey=demo?'preview-note-':'note-';

document.title = name+'’s Wishlist';
const claims=new Map();
const keyName='wistlist-key';
let key=localStorage.getItem(keyName);
if(!key) {
  key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');
  localStorage.setItem(keyName,key);
}
let revision=0;
async function sync(action='list',id,note) {
  if(demo){
    if(action==='claim') claims.set(id,true);
    if(action==='undo') claims.delete(id);
    return;
  }
  const ticket=++revision;
  const response=await fetch('/api/claims',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id,key,note})});
  if(!response.ok && response.status!==409) throw Error('Connection failed. Please try again.');
  const rows=await response.json();
  if(ticket!==revision) return;
  claims.clear();
  for(const row of rows) claims.set(row.id,row.mine);
  if(!response.ok) throw Error('That claim has changed. Please check the tree.');
}
const themes = {christmas:'Christmas Morning',deck:'The Deck',somewhere:'Somewhere',archive:'The Wish Archive',sunday:'The Sunday Edition',still:'Still Life',snow:'Snow Globe'};
const query = new URLSearchParams(location.search);
const validTheme = value=>Object.hasOwn(themes,value);
let theme = [query.get('theme'),defaultTheme,'christmas'].find(validTheme);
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
  theme=picker.value;
  query.set('theme',theme);
  history.replaceState(null,'','?'+query+location.hash);
  render();
}
picker.onchange=setTheme;
const pad=n=>String(n).padStart(2,'0');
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
  const section = title.parentElement;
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
  const size=Math.min(72/cols,54/rows,32);
  const items=gifts.map((g,i)=>{
    const row=Math.floor(i/cols), count=Math.min(cols,gifts.length-row*cols);
    const x=50+(i%cols-(count-1)/2)*Math.min(25,70/cols);
    const y=27+(row+.5)*51/rows;
    return `<button class="mini ${justWrapped===g.id?'wrapped':''}" data-gift="${g.id}" aria-label="${escape(g.name)}${claims.has(g.id)?', taken':''}" style="left:${x}%;top:${y}%;width:${size}%">${claims.has(g.id)?sprite(13):art(g)}</button>`;
  }).join('');
  justWrapped=null;
  return `<section class="gallery winter"><h1>${title}</h1>
    <div class="village">
    ${['west','east'].map(side=>`<button class="lamp ${side}" aria-pressed="${night}" aria-label="Night mode" title="Switch day and night"><img src="assets/lamp.png" alt=""></button>`).join('')}
    <div class="glass"><button class="explore" aria-label="Explore snow globe" data-gift="${gifts[0].id}"></button>
    <div class="miniatures">${items}</div><div class="flakes"></div></div></div>
    <button class="prompt" data-gift="${gifts[0].id}">Tap to explore</button></section>`;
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
      glass.style.setProperty('--drift',x*12+'px');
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
  const tabs=theme==='archive'?`<div class="tabs">${folders.map((f,i)=>`<button data-tab="${i}" aria-pressed="${i===folder}">${escape(f)}</button>`).join('')}</div>`:'';
  const controls=theme==='deck'?`<div class="steps"><button aria-label="Previous gift" data-step="-1">←</button><button aria-label="Next gift" data-step="1">→</button></div><div class="swatches">${colors.map((c,i)=>`<button aria-label="${['Rose','Sky','Sage','Lilac','Peach'][i]} palette" style="background:${c}" data-color="${i}"></button>`).join('')}</div>`:'';
  const spots=[[14,14],[15,76],[34,80],[83,24],[88,53],[59,53],[77,84],[14,47]];
  const tiles=gifts.map((g,i)=>{
    if(theme==='archive'&&(g.category||'Wishes')!==folders[folder])return '';
    const d=(i-card+gifts.length+Math.floor(gifts.length/2))%gifts.length-Math.floor(gifts.length/2);
    if(theme==='deck'&&Math.abs(d)>4)return '';
    const [x,y]=spots[i%8];
    const side=theme==='deck'&&d!==0;
    return `<button ${side?'data-card="'+i+'"':'data-gift="'+g.id+'"'} class="tile ${claims.has(g.id)?'taken':''}" aria-label="${side?'Select ':''}${escape(g.name)}${claims.has(g.id)?', taken':''}" style="--d:${d};--z:${10-Math.abs(d)};--x:${x}%;--y:${y}%;--delay:-${i*.73}s">
      <small>${pad(i+1)}${theme==='deck'?' / '+pad(gifts.length):''}</small>${art(g)}
      <span class="caption">${escape(g.name)}</span>
      ${theme==='archive'?`<em>${escape(g.description)}</em>`:''}
    </button>`;
  });
  const groups=[];
  if(theme==='somewhere'){
    for(let i=0;i<tiles.length;i+=8)groups.push(`<div class="meadow">${tiles.slice(i,i+8).join('')}</div>`);
  }
  return `<section class="gallery">${heading}${tabs}<div class="tiles">${groups.length?groups.join(''):tiles.join('')}</div>${controls}</section>`;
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
  menuToggle.hidden=!tree||demo;
  document.querySelector('.header-browse').hidden=!tree;
  document.querySelector('#open-count').textContent=shared?gifts.length+(gifts.length===1?' gift':' gifts'):(gifts.length-claims.size)+' of '+gifts.length+' still open';
  document.body.dataset.theme=theme;
  document.body.classList.toggle('midnight',theme==='snow'&&night&&tree);
  document.querySelector('.back-link').textContent=theme==='christmas'?'← Back to tree':theme==='snow'?'← Back to globe':'← Back to wishes';
  picker.hidden=!tree||shared;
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
  } else main.innerHTML=view==='note'&&claims.get(id)?noteView(gift):detail(gift);
  if(theme==='snow'&&main.querySelector('.detail')){
    main.querySelector('.detail').insertAdjacentHTML('afterbegin','<div class="flakes"></div>');
    snowScene(gift);
  }
  window.scrollTo(0,0);
}

let busy=false;
document.addEventListener('click',async event=>{
  const button=event.target.closest('button');
  if(!button||busy)return;
  const data=button.dataset;
  if(button===menuToggle) return setMenu(menu.hidden);
  if(data.action==='list') return navigate('list');
  if(data.action==='share'){
    setMenu(false);
    try {await navigator.clipboard.writeText(location.href.split('#')[0]);toast('Link copied.')}
    catch {toast('Copy the page address to share.')}
    return;
  }
  if(data.color!==undefined)return tint(Number(data.color));
  if(data.tab!==undefined){folder=Number(data.tab);showGallery();return}
  if(data.card!==undefined)return turn(Number(data.card)-card);
  if(data.step)return turn(Number(data.step));
  if(data.gift)return navigate('gift/'+data.gift);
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
      if(theme==='snow'){
        justWrapped=data.claim;
        const item=main.querySelector('.detail-art .sprite');
        if(item&&!reducedMotion.matches){
          await item.animate([{transform:'scale(1)'},{transform:'scale(.05) rotate(12deg)'}],{duration:280}).finished;
          item.outerHTML=sprite(13);
          await main.querySelector('.detail-art .sprite')?.animate([{transform:'scale(.1)'},{transform:'scale(1.08)'},{transform:'scale(1)'}],500).finished;
        }
      }
      navigate('note/'+data.claim);
      toast('Gift claimed.');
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
  } catch(error){render();toast(error.message)}
  finally {busy=false}
});
window.addEventListener('hashchange',()=>{
  if(demo && (shared?!location.hash.startsWith('#'+prefix):location.hash.startsWith('#w=')))location.reload();
  else render();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)});
async function refresh(){
  if(busy||document.hidden||document.querySelector('#letter'))return;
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
}else if(demo)startEditor();else setInterval(refresh,15000);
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
  bar.querySelector('.share').onclick=()=>shareList({name,theme,gifts});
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
      <div class="gift-edit"></div>
      <div class="edit-list"></div>
      <footer><button type="submit">Preview my list</button><button type="button" class="share">Share ↗</button></footer>
      <small>Edits stay in this browser. Share creates a view-only link.</small><details><summary>More options</summary><button type="button" class="download">Download list</button></details>
    </form>`;
    const form=dialog.querySelector('form'),editor=form.querySelector('.gift-edit'),list=form.querySelector('.edit-list');
    form.querySelector('header button').onclick=()=>dialog.close();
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
        <fieldset><legend>Choose an illustration</legend>${[...samples.gifts,{name:'Wrapped present',sprite:13}].map((a,j)=>`<label title="${escape(a.name)}"><input type="radio" name="artwork" aria-label="${escape(a.name)}" value="${j}" ${(g.sprite??13)===a.sprite?'checked':''}>${art(a)}</label>`).join('')}</fieldset>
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
      const a=samples.gifts[Number(f.get('artwork'))];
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
    const draft=()=>({name:form.elements.owner.value.trim(),theme:form.elements.styleId.value,gifts:items});
    form.onsubmit=e=>{
      e.preventDefault();
      if(editing!==-1)return apply();
      if(!items.length||!draft().name)return form.elements.owner.focus();
      localStorage.setItem(draftKey,JSON.stringify(draft()));
      location.assign(location.pathname+'?demo&theme='+draft().theme);
    };
    form.querySelector('.share').onclick=()=>{
      if(!form.reportValidity()||!draft().name||!items.length||editing!==-1)return;
      localStorage.setItem(draftKey,JSON.stringify(draft()));
      dialog.onclose=()=>location.assign(location.pathname+'?demo&theme='+draft().theme);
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
