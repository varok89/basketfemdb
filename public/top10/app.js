const $=s=>document.getElementById(s),{equipos:E,jugadoras:L,actualizado}=DATOS,J=Object.fromEntries(L.map(j=>[j.id,j])),C=CONFIG;
const llano=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),ini=n=>n.split(' ').slice(0,2).map(x=>x[0]).join('');
const mem={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const eqs=j=>j.es.map(k=>E[k].n).join(' y ');
const n1=x=>x.toLocaleString('es-ES',{minimumFractionDigits:1});
let top10=(mem.get('top10')||[]).slice(0,10).map(id=>J[id]?id:null);while(top10.length<10)top10.push(null);
let hueco=0,filtro='',enviando=false;

function foto(j){const d=document.createElement('div');d.className='foto';if(!j)return d;d.style.setProperty('--c',E[j.e].c);
 if(j.f){const i=new Image();i.src=`fotos/${j.id}.webp`;i.alt='';i.loading='lazy';i.draggable=false;d.append(i)}else d.textContent=ini(j.n);return d}
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function boton(c,l,svg,f){const b=el('button',c);b.setAttribute('aria-label',l);b.innerHTML=`<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${svg}</svg>`;if(f)b.onclick=f;return b}

function pinta(){
 const n=top10.filter(Boolean).length;mem.set('top10',top10);
 $('cuenta').textContent=n===10?'Top completo':`${n} de 10 elegidas`;
 $('bajar').disabled=n<10||enviando;$('bajar').textContent=n<10?`Te faltan ${10-n}`:(C.url&&!C.cerrada)?'Votar y descargar':'Descargar imagen';
 $('lista').replaceChildren(...top10.map((id,i)=>{const j=J[id],li=el('li',j?'':'vacio');li.dataset.i=i;
  const q=el('button','quien');q.onclick=()=>abre(i);q.append(el('b','',j?j.n:'Elegir jugadora'));if(j)q.append(el('small','',eqs(j)));
  li.append(el('span','num',i+1));if(j)li.append(foto(j));li.append(q);
  if(j){li.append(boton('ico',`Quitar a ${j.n}`,'<path d="M5 5l10 10M15 5L5 15"/>',()=>{top10[i]=null;pinta()}));
   const a=boton('ico asa',`Mover a ${j.n}: arrastra o usa las flechas`,'<path d="M4 6h12M4 10h12M4 14h12"/>');a.onpointerdown=arrastra;
   a.onkeydown=e=>{const k=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0;if(!k||i+k<0||i+k>9)return;e.preventDefault();mueve(i,i+k);pinta();$('lista').children[i+k].querySelector('.asa')?.focus()};li.append(a)}
  return li}));cartel()}
function mueve(a,b){top10.splice(b,0,top10.splice(a,1)[0])}
function arrastra(e){if(e.button)return;e.preventDefault();const li=e.currentTarget.closest('li'),ul=$('lista');li.classList.add('mueve');
 const m=v=>{const o=[...ul.children].find(x=>{const r=x.getBoundingClientRect();return x!==li&&v.clientY>r.top+r.height*.25&&v.clientY<r.bottom-r.height*.25});
  if(o){const k=[...ul.children];k.indexOf(o)>k.indexOf(li)?o.after(li):o.before(li)}
  if(v.clientY<70)scrollBy(0,-12);else if(v.clientY>innerHeight-70)scrollBy(0,12)};
 const f=()=>{removeEventListener('pointermove',m);removeEventListener('pointerup',f);removeEventListener('pointercancel',f);top10=[...ul.children].map(x=>top10[x.dataset.i]);pinta()};
 addEventListener('pointermove',m);addEventListener('pointerup',f);addEventListener('pointercancel',f)}

function abre(i){hueco=i;$('btit').textContent=`Tu número ${i+1}`;$('q').value='';filtro='';chips();busca();$('buscador').showModal();if(matchMedia('(pointer:fine)').matches)$('q').focus()}
function chips(){$('chips').replaceChildren(...Object.entries(E).sort((a,b)=>a[1].n.localeCompare(b[1].n)).map(([k,e])=>{const b=el('button');b.title=e.n;b.setAttribute('aria-label',e.n);b.setAttribute('aria-pressed',filtro===k);const i=new Image();i.src=`escudos/${k}.webp`;i.alt='';b.append(i);b.onclick=()=>{filtro=filtro===k?'':k;for(const x of $('chips').children)x.setAttribute('aria-pressed',x===b&&!!filtro);busca()};return b}))}
function busca(){const p=llano($('q').value).split(/\s+/).filter(Boolean),r=L.filter(j=>(!filtro||j.es.includes(filtro))&&p.every(x=>llano(j.n+' '+eqs(j)).includes(x)));
 $('res').replaceChildren(...r.map(j=>{const b=el('button'),t=el('div'),v=el('div','val'),ya=top10.indexOf(j.id);b.disabled=ya>=0&&ya!==hueco;
  t.append(el('b','',j.n),el('small','',[eqs(j),j.pos].filter(Boolean).join(', ')));
  if(b.disabled)v.append(el('small','',`Ya es tu ${ya+1}`));else v.append(el('strong','',n1(j.p)),el('small','','puntos'));
  b.append(foto(j),t,v);b.onclick=()=>{top10[hueco]=j.id;$('buscador').close();pinta()};const li=el('li');li.append(b);return li}));
 if(!r.length)$('res').append(el('li','nota','No hay ninguna jugadora con ese nombre. Prueba solo con el apellido.'));$('res').scrollTop=0}
$('q').oninput=busca;$('cerrar').onclick=()=>$('buscador').close();$('buscador').onclick=e=>{if(e.target===$('buscador'))$('buscador').close()};
$('vaciar').onclick=()=>{if(top10.some(Boolean)&&confirm('¿Vaciar tu top 10?')){top10=Array(10).fill(null);pinta()}};
$('nombre').value=mem.get('nombre')||'';$('nombre').oninput=()=>{mem.set('nombre',$('nombre').value);cartel()};

// --- imagen para stories ---
const cache={},carga=s=>cache[s]??=new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=s});
let turno=0;
async function cartel(){const t=++turno,js=top10.map(id=>J[id]);
 const [logo,...im]=await Promise.all([carga('logo.webp'),...js.map(j=>j?.f?carga(`fotos/${j.id}.webp`):null),document.fonts.load('italic 800 90px "Barlow Condensed"'),document.fonts.load('600 30px Barlow')]);
 if(t!==turno)return;const c=$('poster').getContext('2d'),W=1080,D='"Barlow Condensed"';
 const F=(s,f='D')=>c.font=f==='D'?`italic 800 ${s}px ${D}`:`600 ${s}px Barlow`;
 const cabe=(x,w,s,f)=>{F(s,f);while(c.measureText(x).width>w&&s>12)F(--s,f);return s};
 c.textBaseline='alphabetic';c.fillStyle='#0b2b33';c.fillRect(0,0,W,1920);
 c.strokeStyle='#124450';c.lineWidth=10;c.beginPath();c.arc(540,1920,470,0,7);c.moveTo(1010,150);c.arc(540,150,470,0,7);c.stroke();
 if(logo)c.drawImage(logo,830,170,200,200);
 c.textAlign='left';c.fillStyle='#ff7a29';F(136);c.fillText('MI TOP 10',56,292);
 c.fillStyle='#f1f7f6';const nom=$('nombre').value.trim(),sub='LF Endesa 2026'+(nom?`, por ${nom}`:'');cabe(sub,740,54);c.fillText(sub,60,358);
 const caja=(i,x,y,w,h)=>{const j=js[i],g=i===0;c.save();c.beginPath();c.roundRect(x,y,w,h,14);c.clip();
  c.fillStyle=j?E[j.e].c:'#124450';c.fillRect(x,y,w,h);
  const b=g?0:66,fh=h-b;c.strokeStyle='#ffffff2e';c.lineWidth=g?8:5;c.beginPath();c.arc(x+w-(g?230:fh*.5),y+fh,g?300:fh*.78,0,7);c.stroke();
  if(j){const s=g?h:fh,px=g?x+w-s-30:x+w-s-2;
   if(im[i])c.drawImage(im[i],px,y+fh-s,s,s);else{c.fillStyle='#ffffff88';c.textAlign='center';F(s*.5);c.fillText(ini(j.n),px+s/2,y+fh-s*.3)}}
  c.textAlign='left';
  if(g){const s=c.createLinearGradient(x+380,0,x+680,0);s.addColorStop(0,j?E[j.e].c:'#124450');s.addColorStop(1,(j?E[j.e].c:'#124450')+'00');c.fillStyle=s;c.fillRect(x+380,y,300,h);
   c.fillStyle='#fff';F(230);c.fillText('1',x+28,y+196);
   if(j){const pal=j.n.split(' ');let a=pal[0],r=pal.slice(1).join(' ');if(pal.length>3){a=pal.slice(0,-2).join(' ');r=pal.slice(-2).join(' ')}
    cabe(a,520,64);c.fillText(a,x+34,y+h-146);cabe(r,520,88);c.fillText(r,x+34,y+h-70);cabe(E[j.e].n,520,30,'B');c.fillText(E[j.e].n,x+36,y+h-26)}}
  else{c.fillStyle='#fff';F(92);c.fillText(i+1,x+14,y+82);c.fillStyle='#071e24';c.fillRect(x,y+h-b,w,b);
   if(j){c.fillStyle='#fff';cabe(j.n,w-24,34);c.fillText(j.n,x+12,y+h-33);c.fillStyle='#a9c8cb';cabe(E[j.e].n,w-24,20,'B');c.fillText(E[j.e].n,x+12,y+h-10)}}
  c.restore()};
 caja(0,56,404,968,410);for(let i=1;i<10;i++)caja(i,56+((i-1)%3)*328,830+((i-1)/3|0)*270,312,254);
 c.textAlign='center';c.fillStyle='#f1f7f6';F(46);c.fillText(`Haz el tuyo en ${C.enlace}`,540,1694)}

$('bajar').onclick=async()=>{enviando=true;$('bajar').disabled=true;const av=$('aviso');let msg='Imagen lista. Súbela a tus stories y etiqueta a La Basketneta.';
 try{await cartel();const blob=await new Promise(r=>$('poster').toBlob(r,'image/png')),f=new File([blob],'mi-top10-lfendesa.png',{type:'image/png'});
  const voto=vota();
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='AbortError')baja(blob)}}else baja(blob);
  const v=await voto;if(v===true)msg='Voto guardado. '+msg;else if(v===false)msg='Tu imagen está lista, pero el voto no se ha guardado. Vuelve a pulsar para intentarlo.'}
 catch{msg='No se ha podido crear la imagen. Vuelve a intentarlo.'}
 enviando=false;av.textContent=msg;$('bajar').disabled=false};
function baja(b){const a=el('a');a.href=URL.createObjectURL(b);a.download='mi-top10-lfendesa.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9e3)}

// --- votación ---
async function rpc(f,d={}){const r=await fetch(`${C.url}/rest/v1/rpc/${f}`,{method:'POST',headers:{apikey:C.clave,Authorization:`Bearer ${C.clave}`,'Content-Type':'application/json'},body:JSON.stringify(d)});if(!r.ok)throw Error(r.status);return r.status===204?null:r.json()}
async function vota(){if(!C.url||C.cerrada)return null;let d=mem.get('disp');if(!d){d=crypto.randomUUID();mem.set('disp',d)}try{await rpc('top10_votar',{p_dispositivo:d,p_ids:top10});return true}catch{return false}}
async function ranking(){const i=$('rinfo'),o=$('rlista');o.replaceChildren();if(!C.url){i.textContent='La votación todavía no está abierta. Ya puedes preparar tu top y descargarlo.';return}
 i.textContent='Cargando los votos…';try{const r=await rpc('top10_ranking'),n=r[0]?.total||0;i.textContent=C.cerrada?`Votación cerrada el ${new Date(C.cerradaEn+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})}. Resultado definitivo con ${n.toLocaleString('es-ES')} ${n===1?'top enviado':'tops enviados'}.`:(n?`${n.toLocaleString('es-ES')} ${n===1?'top enviado':'tops enviados'}. El número 1 suma 10 puntos y el número 10 suma 1.`:'Aún no hay votos. El primero puede ser el tuyo.');
  o.replaceChildren(...r.filter(x=>J[x.id]).map((x,k)=>{const j=J[x.id],li=el('li'),t=el('div'),v=el('div','val');t.append(el('b','',j.n),el('small','',eqs(j)));v.append(el('strong','',x.puntos.toLocaleString('es-ES')),el('small','',`${x.primeros} ${x.primeros===1?'vez':'veces'} nº 1`));li.append(el('span','num',k+1),foto(j),t,v);return li}))}
 catch{i.textContent='No se ha podido cargar el ranking. Prueba otra vez en un momento.'}}

function ruta(){const v=['crear','ranking'].includes(location.hash.slice(1))?location.hash.slice(1):'inicio';for(const m of document.querySelectorAll('.vista'))m.hidden=m.id!=='v-'+v;for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');scrollTo(0,0);if(v==='ranking')ranking()}
addEventListener('hashchange',ruta);
$('mosaico').append(...L.filter(j=>j.f===2).filter((j,i,a)=>a.findIndex(x=>x.e===j.e)===i).slice(0,9).map(foto));
$('total').textContent=L.length;$('fecha').textContent=new Date(actualizado+'T12:00').toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'});
pinta();ruta();
