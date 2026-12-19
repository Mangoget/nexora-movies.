
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function api(path){
 const r=await fetch(path,{headers:{'Accept':'application/json'}});
 if(!r.ok)throw new Error('Request failed');
 return r.json();
}

if(document.getElementById('movieGrid')){
 let active='All',movies=[],slideIndex=0,slideTimer=null;
 const grid=document.getElementById('movieGrid');
 const search=document.getElementById('searchInput');
 const track=document.getElementById('sliderTrack');
 const dots=document.getElementById('sliderDots');
 const position=document.getElementById('sliderPosition');

 function languages(m){
  return String(m.language||'').split(',').map(x=>x.trim()).filter(Boolean);
 }

 function render(){
  const q=search.value.trim().toLowerCase();
  const items=movies.filter(m=>
   (active==='All'||(active==='Other'
    ? !languages(m).some(x=>['Kannada','Hindi','Tamil','Telugu'].includes(x))
    : languages(m).some(x=>x.toLowerCase()===active.toLowerCase())
   )) &&
   (m.title+' '+m.language+' '+m.genre+' '+m.year).toLowerCase().includes(q)
  );

  document.getElementById('movieCount').textContent=items.length+' TITLES';
  document.getElementById('emptyState').classList.toggle('hidden',items.length>0);

  grid.innerHTML=items.map(m=>`
   <article class="movie-card" tabindex="0" data-id="${esc(m.id)}">
    <div class="poster-wrap">
     ${m.poster
      ? `<img loading="lazy" src="${esc(m.poster)}" alt="${esc(m.title)} poster" onerror="this.outerHTML='<div class=\\'poster-placeholder\\'>POSTER UNAVAILABLE</div>'">`
      : '<div class="poster-placeholder">NEXORA</div>'}
    </div>
    <h3>${esc(m.title)}</h3>
    <div class="movie-meta">${esc(m.language)} · ${esc(m.year)}${m.genre?' · '+esc(m.genre):''}</div>
   </article>
  `).join('');

  grid.querySelectorAll('.movie-card').forEach(card=>{
   card.addEventListener('click',()=>openMovie(card.dataset.id));
   card.addEventListener('keydown',e=>{
    if(e.key==='Enter')openMovie(card.dataset.id);
   });
  });
 }

 function openMovie(id){
  const m=movies.find(x=>String(x.id)===String(id));
  if(!m)return;
  document.getElementById('modalPoster').src=m.poster||'';
  document.getElementById('modalPoster').alt=m.title+' poster';
  document.getElementById('modalTitle').textContent=m.title;
  document.getElementById('modalMeta').textContent=[m.language,m.year,m.genre].filter(Boolean).join(' · ');
  document.getElementById('modalDescription').textContent=m.description||'Movie details will be added soon.';
  const link=document.getElementById('watchLink');
  link.href=m.link||'#';
  link.style.display=m.link?'inline-flex':'none';
  document.getElementById('movieModal').classList.remove('hidden');
 }

 function closeMovie(){
  document.getElementById('movieModal').classList.add('hidden');
 }

 document.getElementById('modalClose').onclick=closeMovie;
 document.querySelector('.modal-backdrop').onclick=closeMovie;

 document.addEventListener('keydown',e=>{
  if(e.key==='Escape')closeMovie();
 });

 search.addEventListener('input',render);

 document.querySelectorAll('.filter').forEach(b=>{
  b.addEventListener('click',()=>{
   active=b.dataset.filter;
   document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));
   render();
  });
 });

 document.getElementById('year').textContent=new Date().getFullYear();

 // Five latest movie posters slider
 function buildSlider(){
  if(!track)return;

  const latest=movies.slice(0,5);

  if(!latest.length){
   track.innerHTML='<div class="slider-loading">New movies coming soon.</div>';
   if(position)position.textContent='00 / 00';
   return;
  }

  slideIndex=0;

  track.innerHTML=latest.map((m,i)=>`
   <article class="hero-slide" data-slide="${i}" data-id="${esc(m.id)}" tabindex="0">
    <img src="${esc(m.poster||'')}" alt="${esc(m.title)} poster"
     onerror="this.style.opacity='0'">
    <div class="hero-slide-shade"></div>
    <div class="hero-slide-info">
     <span>NEW RELEASE</span>
     <h2>${esc(m.title)}</h2>
     <p>${esc(m.language)} · ${esc(m.year)}</p>
     <button type="button" class="hero-slide-view">VIEW DETAILS ↗</button>
    </div>
   </article>
  `).join('');

  dots.innerHTML=latest.map((m,i)=>`
   <button type="button" class="slider-dot ${i===0?'active':''}"
    data-index="${i}" aria-label="Go to movie ${i+1}"></button>
  `).join('');

  track.querySelectorAll('.hero-slide').forEach(card=>{
   card.addEventListener('click',()=>openMovie(card.dataset.id));
   card.addEventListener('keydown',e=>{
    if(e.key==='Enter')openMovie(card.dataset.id);
   });
  });

  dots.querySelectorAll('button').forEach(b=>{
   b.addEventListener('click',()=>goToSlide(Number(b.dataset.index)));
  });

  updateSlider();
  startSlider();
 }

 function updateSlider(){
  if(!track)return;
  const total=track.children.length;
  if(!total)return;

  track.style.transform=`translateX(-${slideIndex*100}%)`;

  if(position){
   position.textContent=
    String(slideIndex+1).padStart(2,'0')+' / '+String(total).padStart(2,'0');
  }

  dots.querySelectorAll('.slider-dot').forEach((d,i)=>{
   d.classList.toggle('active',i===slideIndex);
  });
 }

 function goToSlide(index){
  const total=track.children.length;
  if(!total)return;
  slideIndex=(index+total)%total;
  updateSlider();
  startSlider();
 }

 function startSlider(){
  clearInterval(slideTimer);
  if(track.children.length<2)return;
  slideTimer=setInterval(()=>goToSlide(slideIndex+1),4000);
 }

 document.getElementById('sliderPrev')?.addEventListener('click',()=>goToSlide(slideIndex-1));
 document.getElementById('sliderNext')?.addEventListener('click',()=>goToSlide(slideIndex+1));

 // Mobile touch swipe
 let touchStart=0;
 const slider=document.getElementById('heroSlider');

 slider?.addEventListener('touchstart',e=>{
  touchStart=e.changedTouches[0].screenX;
  clearInterval(slideTimer);
 },{passive:true});

 slider?.addEventListener('touchend',e=>{
  const distance=e.changedTouches[0].screenX-touchStart;
  if(Math.abs(distance)>45){
   goToSlide(slideIndex+(distance<0?1:-1));
  }else{
   startSlider();
  }
 },{passive:true});

 Promise.all([api('/api/movies'),api('/api/config')])
 .then(([data,cfg])=>{
  movies=data.movies||[];

  const url=cfg.telegram||'https://t.me/';
  ['telegramTop','telegramBanner'].forEach(id=>{
   const el=document.getElementById(id);
   if(el)el.href=url;
  });

  render();
  buildSlider();
 })
 .catch(()=>{
  document.getElementById('emptyState').textContent='Unable to load movies. Please try again later.';
  document.getElementById('emptyState').classList.remove('hidden');
  if(track)track.innerHTML='<div class="slider-loading">Unable to load movies.</div>';
 });
}
