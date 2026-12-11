/* AD MARKET — Arabic RTL ad-video marketplace (vanilla JS + supabase-js) */
const SUPABASE_URL = 'https://eyfekaiihgxdhfbatelr.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV5ZmVrYWlpaGd4ZGhmYmF0ZWxyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5OTI3NjYsImV4cCI6MjExMjU2ODc2Nn0.ESDrFGVVXqSm0DB6_W689n1fF7fjmO6f7mUuGuSFhAs';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
const BUCKET = 'works';
const CATEGORIES = [
  { slug:'products',  name:'إعلانات المنتجات',       icon:'🛍️', sub:'عطور، ملابس، مستحضرات تجميل، أغذية ومشروبات' },
  { slug:'food',      name:'إعلانات المطاعم',        icon:'🍽️', sub:'كافيهات ومطاعم ومشروبات' },
  { slug:'realestate',name:'العقارات',               icon:'🏠', sub:'مشاريع ووحدات سكنية' },
  { slug:'cars',      name:'السيارات',               icon:'🚗', sub:'معارض وتوكيلات وقطع غيار' },
  { slug:'fashion',   name:'الأزياء والملابس',       icon:'👕', sub:'براندات وملابس وإكسسوار' },
  { slug:'apps',      name:'التطبيقات والتكنولوجيا', icon:'📱', sub:'تطبيقات وخدمات رقمية' }
];
const CAT_BY_SLUG = {}; CATEGORIES.forEach(c => CAT_BY_SLUG[c.slug] = c);
const CAT_BY_NAME = {}; CATEGORIES.forEach(c => CAT_BY_NAME[c.name] = c);
const CATS = CATEGORIES.map(c => c.name);
const CAT_IMG = { products:'img/cat-products.jpg', food:'img/cat-food.jpg', realestate:'img/cat-realestate.jpg', cars:'img/cat-cars.jpg', fashion:'img/cat-fashion.jpg', apps:'img/cat-apps.jpg' };
const BUILD = '2026-12-11 16:50';
window.BUILD_STAMP = BUILD;
const STATUS_AR = { pending:'بانتظار القبول', accepted:'مقبول', delivered:'تم التسليم', completed:'مكتمل', cancelled:'ملغي', open:'مفتوح', paid:'مدفوع', rejected:'مرفوض' };
const ROLE_AR = { creator:'مبدع', client:'عميل' };

const state = { session:null, profile:null, saved:new Set(), loaded:false };

/* ---------- helpers ---------- */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf = new Intl.NumberFormat('en-US');
const egp = (n) => nf.format(Math.round(Number(n)||0)) + ' ج.م';
const dur = (s) => { s = Math.round(Number(s)||0); if(!s) return '—'; const m = Math.floor(s/60), r = s%60; return m + ':' + String(r).padStart(2,'0'); };
const dstr = (d) => d ? new Date(d).toLocaleDateString('ar-EG-u-nu-latn', {year:'numeric',month:'short',day:'numeric'}) : '—';
const fileUrl = (p) => p ? `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${p}` : null;
const stars = (n) => { const v = Math.round(Number(n)||0); return '<span class="stars">' + '★'.repeat(v) + '<span class="off">' + '★'.repeat(5-v) + '</span></span>'; };
const ICON_USER = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4"/></svg>';
const initials = (n) => (String(n||'').trim()[0] || ICON_USER);
const go = (h) => { location.hash = h; };
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(()=>{ t.hidden = true; }, 3200); }
function fail(e){ console.error(e); toast(e && e.message ? e.message : 'حدث خطأ'); }

function sheet(html, opts={}){
  const root = $('#sheet-root');
  root.innerHTML = `<div class="backdrop" data-close></div><div class="sheet"><div class="grab"></div>${html}</div>`;
  root.querySelectorAll('[data-close]').forEach(n => n.onclick = () => closeSheet());
  if (opts.onMount) opts.onMount(root);
}
function closeSheet(){ $('#sheet-root').innerHTML = ''; }

/* ---------- auth ---------- */
async function loadProfile(){
  if(!state.session){ state.profile = null; return null; }
  const uid = state.session.user.id;
  let { data, error } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle();
  if(error) console.error(error);
  if(!data){
    const md = state.session.user.user_metadata || {};
    const ins = await sb.from('profiles').insert({ id: uid, display_name: md.display_name || state.session.user.email.split('@')[0], role: md.role || 'client' }).select().single();
    data = ins.data;
  }
  state.profile = data;
  return data;
}
async function loadSaved(){
  state.saved = new Set();
  if(!state.session) return;
  const { data } = await sb.from('saves').select('work_id');
  (data||[]).forEach(r => state.saved.add(r.work_id));
}

/* ---------- router ---------- */
const routes = [];
function route(pattern, fn){ routes.push({ parts: pattern.split('/').filter(Boolean), fn }); }
async function router(){
  const hash = location.hash.replace(/^#\/?/, '');
  const segs = hash.split('/').filter(Boolean);
  const app = $('#app');
  app.innerHTML = '<div class="spinner"></div>';
  for(const r of routes){
    if(r.parts.length !== segs.length) continue;
    const params = {};
    let ok = true;
    for(let i=0;i<r.parts.length;i++){
      if(r.parts[i].startsWith(':')) params[r.parts[i].slice(1)] = decodeURIComponent(segs[i]);
      else if(r.parts[i] !== segs[i]){ ok = false; break; }
    }
    if(ok){
      try { await r.fn(params); } catch(e){ fail(e); app.innerHTML = `<div class="empty">تعذّر تحميل الصفحة.<br><span class="small">${esc(e.message||'')}</span></div>`; }
      renderTabs(); window.scrollTo(0,0); return;
    }
  }
  app.innerHTML = '<div class="empty">الصفحة غير موجودة</div>';
  renderTabs();
}

function topbar(right=''){
  return `<div class="topbar">
    <a class="brand" href="#/">AD MARKET</a>
    <span class="spacer"></span>${right}
  </div>`;
}
function meButton(){
  if(state.session){
    const ini = initials(state.profile?.display_name);
    const inner = ini === ICON_USER ? ICON_USER : esc(ini);
    return `<a class="avatar-btn" href="#/me" title="حسابي" aria-label="حسابي">${inner}</a>`;
  }
  return `<a class="login-btn" href="#/auth" title="دخول" aria-label="دخول">${ICON_USER}<span>دخول</span></a>`;
}
function renderTabs(){
  const bar = $('#tabbar');
  if(!state.session && !['', 'work', 'creator', 'auth', 'requests', 'request'].includes(location.hash.replace(/^#\/?/,'').split('/')[0])){ }
  const h = location.hash.replace(/^#\/?/, '').split('/')[0] || '';
  const item = (href, ic, label, on) => `<a href="${href}" class="${on?'on':''}"><span class="ic">${ic}</span>${label}</a>`;
  const admin = state.profile?.is_admin ? item('#/admin','⚙','الإدارة', h==='admin') : '';
  bar.innerHTML =
    item('#/','⌂','السوق', h==='') +
    item('#/orders','▤','طلباتي', h==='orders') +
    item('#/requests','✎','طلبات مخصّصة', h==='requests') +
    (state.profile?.role==='creator' ? item('#/earnings','₤','أرباحي', h==='earnings') : item('#/saved','♡','محفوظاتي', h==='saved')) +
    admin +
    (state.session ? '' : item('#/auth','↪','دخول', h==='auth'));
  bar.hidden = false;
}

/* boot */
(async function boot(){
  const { data } = await sb.auth.getSession();
  state.session = data.session;
  await loadProfile();
  await loadSaved();
  state.loaded = true;
  sb.auth.onAuthStateChange(async (_ev, sess) => {
    state.session = sess;
    await loadProfile();
    await loadSaved();
    router();
  });
  window.addEventListener('hashchange', router);
  router();
})();

/* ---------- catalog v2: home, category, gallery ---------- */
const TECHNIQUES = ['AI','تصوير حقيقي','3D','موشن جرافيك'];
const STYLES = [
  { key:'cinematic', label:'سينمائي فاخر', hint:'إضاءة درامية ومونتاج هادي',
    match: w => ['تصوير حقيقي','3D'].includes(w.technique) || (Number(w.duration_sec)||0) >= 15 },
  { key:'social', label:'سريع للسوشيال ميديا', hint:'إيقاع سريع ولقطات قصيرة',
    match: w => (Number(w.duration_sec)||99) <= 15 },
  { key:'real', label:'واقعي', hint:'تصوير حقيقي بلا مؤثرات',
    match: w => w.technique === 'تصوير حقيقي' },
  { key:'ai', label:'إبداعي بالذكاء الاصطناعي', hint:'مشاهد لا تُصوَّر بالكاميرا',
    match: w => w.technique === 'AI' }
];
const feed = { tab:'featured', q:'', cat:'الكل', tech:'الكل', style:null };

async function fetchWorks(opts = {}){
  let q = sb.from('works')
    .select('id,title,category,technique,price_egp,delivery_days,poster_path,video_path,duration_sec,views,created_at,creator_id,is_active')
    .eq('is_active', true)
    .order('created_at', { ascending:false })
    .limit(opts.limit || 80);
  if(opts.category) q = q.eq('category', opts.category);
  if(opts.technique) q = q.eq('technique', opts.technique);
  if(opts.search){
    const t = opts.search.trim().replace(/[%,()]/g, ' ');
    if(t) q = q.or(`title.ilike.%${t}%,description.ilike.%${t}%`);
  }
  const { data, error } = await q;
  if(error) throw error;
  return data || [];
}

async function creatorsMap(ids){
  const uniq = [...new Set(ids.filter(Boolean))];
  if(!uniq.length) return {};
  const { data } = await sb.from('profiles').select('id,display_name,avatar_url,role').in('id', uniq);
  const m = {}; (data||[]).forEach(p => m[p.id] = p); return m;
}

const statsCache = {};
async function statsMap(ids){
  const uniq = [...new Set(ids.filter(Boolean))];
  const out = {};
  for(const id of uniq){
    if(statsCache[id]){ out[id] = statsCache[id]; continue; }
    try { const r = await sb.rpc('creator_stats', { p_creator: id }); out[id] = statsCache[id] = (r.data||[])[0] || null; }
    catch(e){ out[id] = null; }
  }
  return out;
}

function sortWorks(list, tab, st){
  const arr = list.slice();
  if(tab === 'newest') return arr.sort((a,b) => new Date(b.created_at) - new Date(a.created_at));
  if(tab === 'bestsellers') return arr.sort((a,b) => {
    const sa = st[a.creator_id]?.sales_count || 0, sb2 = st[b.creator_id]?.sales_count || 0;
    return sb2 - sa || (b.views||0) - (a.views||0);
  });
  return arr.sort((a,b) => (b.views||0) - (a.views||0) || new Date(b.created_at) - new Date(a.created_at));
}

function ratingBit(st){
  if(!st || !st.avg_rating) return `<span class="wnew">جديد</span>`;
  return `<span class="wstar">★ ${st.avg_rating}</span>`;
}

function workCard(w, cm, st = {}){
  const c = cm[w.creator_id] || {};
  const s = st[w.creator_id];
  const poster = fileUrl(w.poster_path);
  const isNew = w.created_at && (Date.now() - new Date(w.created_at).getTime()) < 14*864e5;
  return `<a class="wcard" href="#/work/${w.id}">
    <div class="poster">
      ${poster ? `<img src="${poster}" alt="${esc(w.title)}" loading="lazy">` : `<div class="ph aspect-[4/5]"></div>`}
      ${w.duration_sec ? `<span class="b-dur">${dur(w.duration_sec)}</span>` : ''}
      ${isNew ? `<span class="b-new">جديد</span>` : ''}
      <span class="b-save">☆</span>
    </div>
    <div class="body">
      <div class="title">${esc(w.title)}</div>
      <div class="maker"><span class="ava">${c.avatar_url ? `<img src="${esc(c.avatar_url)}">` : esc(initials(c.display_name))}</span><span class="text-t12 text-muted">${esc(c.display_name || 'مبدع')}</span></div>
      <div class="mt-s2 flex items-baseline justify-between gap-s2">
        <span class="price">${egp(w.price_egp)}</span>
        <span class="text-t12 text-muted">تسليم ${w.delivery_days} يوم</span>
      </div>
      <div class="stats">${nf.format(w.views||0)} مشاهدة${s && s.avg_rating ? ' · ★ ' + s.avg_rating : ''}</div>
    </div>
  </a>`;
}

function featuredCard(w, cm){
  const c = cm[w.creator_id] || {};
  const poster = fileUrl(w.poster_path);
  return `<a class="fcard" href="#/work/${w.id}">
    <div class="fthumb">${poster ? `<img src="${poster}" alt="${esc(w.title)}" loading="lazy">` : `<div class="ph aspect-[4/5]"></div>`}
      <span class="b-dur">${dur(w.duration_sec)}</span></div>
    <div class="fbody">
      <div class="title">${esc(w.title)}</div>
      <div class="mt-s2 flex items-baseline justify-between"><span class="price">${egp(w.price_egp)}</span><span class="text-t12 text-muted">${esc(c.display_name||'')}</span></div>
    </div>
  </a>`;
}

function tabsBar(){
  const t = (k, label) => `<button class="ftab ${feed.tab===k?'on':''}" data-tab="${k}">${label}</button>`;
  return `<div class="ftabs">${t('featured','مميز')}${t('bestsellers','الأكثر مبيعاً')}${t('newest','الأحدث')}</div>`;
}

function bindFeedTabs(){
  $$('[data-tab]').forEach(b => b.onclick = () => { feed.tab = b.dataset.tab; router(); });
}

function categoryTiles(works){
  const top = {};
  works.forEach(w => { if(!top[w.category]) top[w.category] = w; });
  return `<div class="tiles2">${CATEGORIES.map(c => {
    const w = top[c.name];
    const poster = w ? fileUrl(w.poster_path) : (CAT_IMG[c.slug] || null);
    return `<a class="tile2" href="#/c/${c.slug}">
      ${poster ? `<img src="${poster}" alt="" loading="lazy">` : ''}
      <span class="shade"></span>
      <span class="cap">
        <span class="rule"></span>
        <span class="nm">${esc(c.name)}</span>
        ${w ? '' : '<span class="empty">لا يوجد أعمال بعد</span>'}
      </span>
    </a>`;
  }).join('')}</div>`;
}

/* ---------- home ---------- */
route('', async () => {
  const all = await fetchWorks({ limit:80 });
  const cm = await creatorsMap(all.map(w => w.creator_id));
  const st = await statsMap(all.map(w => w.creator_id));
  const featured = sortWorks(all.filter(w => (w.views||0) > 0), 'featured', st).slice(0, 6);
  const latest = sortWorks(all, 'newest', st);

  $('#app').innerHTML = topbar(meButton()) + `
    <section class="hero2">
      <img src="img/hero-2.jpg" alt="" loading="eager">
      <span class="shade"></span>
      <span class="cap">
        <h1>عايز تعمل إعلان لإيه؟</h1>
        <p class="tagline mt-s1">اختار مجال إعلانك وشاهد نماذج أعمال حقيقية.</p>
      </span>
    </section>
    ${categoryTiles(all)}
    ${featured.length ? `<section class="feat">
      <div class="section-title"><h2>أعمال مميزة</h2><a class="link-gold" href="#/gallery">المعرض ›</a></div>
      <div class="frow">${featured.map(w => featuredCard(w, cm)).join('')}</div>
    </section>` : ''}
    <section class="latest">
      <div class="section-title"><h2>أحدث الأعمال</h2><a class="link-gold" href="#/gallery">الكل ›</a></div>
      <div class="wgrid">${latest.length ? latest.map(w => workCard(w, cm, st)).join('') : '<div class="empty" style="grid-column:1/-1">لا توجد أعمال بعد.</div>'}</div>
    </section>
    <p class="center small muted" style="padding:6px 0 20px">الدفع يتم خارج المنصة عبر فودافون كاش أو إنستاباي مباشرة إلى المبدع.</p>`;
});

/* ---------- category page ---------- */
route('c/:slug', async ({slug}) => {
  const cat = CAT_BY_SLUG[slug];
  if(!cat){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">القسم غير موجود</div>'; return; }
  const list = await fetchWorks({ category: cat.name, limit:80 });
  const cm = await creatorsMap(list.map(w => w.creator_id));
  const st = await statsMap(list.map(w => w.creator_id));
  const style = STYLES.find(s => s.key === feed.style);
  const shown = style ? list.filter(style.match) : list;

  $('#app').innerHTML = topbar(meButton()) + `
    <a class="back" href="#/">‹ السوق</a>
    <div class="cathead">
      <div><h1>${esc(cat.name)}</h1><p class="sub">${esc(cat.sub)} · ${nf.format(list.length)} عمل</p></div>
    </div>
    ${list.length ? `<div class="helper">
      <div class="helper-q">مش عارف تختار؟ <b>ساعدني أختار</b></div>
      <p class="small muted" style="margin:2px 0 8px">عايز إعلانك يكون شكله إزاي؟</p>
      <div class="styles">${STYLES.map(s => `<button class="style ${feed.style===s.key?'on':''}" data-style="${s.key}">
        <b>${esc(s.label)}</b><span>${esc(s.hint)}</span></button>`).join('')}</div>
      ${style ? `<div class="small" style="margin-top:8px">بنعرض أعمال بأسلوب <b class="gold">${esc(style.label)}</b> · <a class="link-gold" href="#" id="clear-style">إظهار كل القسم</a></div>` : ''}
    </div>` : ''}
    ${shown.length
      ? `<div class="wgrid">${sortWorks(shown, 'featured', st).map(w => workCard(w, cm, st)).join('')}</div>`
      : `<div class="empty-state">
           <div class="es-ic">${cat.icon}</div>
           <h3>${list.length ? 'مفيش أعمال بالأسلوب ده في القسم' : `لا يوجد أعمال في ${esc(cat.name)} بعد`}</h3>
           <p class="sub">${list.length ? 'جرّب أسلوباً آخر أو شاهد كل أعمال القسم.' : 'أول مبدع ينشر هنا سيكون ظاهراً في هذه الصفحة.'}</p>
           <div class="actions">${list.length ? `<a class="btn btn-gold" href="#" id="clear-style2">كل أعمال القسم</a>` : `<a class="btn btn-gold" href="#/gallery">تصفّح كل الأعمال</a>`}</div>
         </div>`}`;

  $$('[data-style]').forEach(b => b.onclick = () => { feed.style = (feed.style === b.dataset.style ? null : b.dataset.style); router(); });
  const clr = $('#clear-style'); if(clr) clr.onclick = (e) => { e.preventDefault(); feed.style = null; router(); };
  const clr2 = $('#clear-style2'); if(clr2) clr2.onclick = (e) => { e.preventDefault(); feed.style = null; router(); };
});

/* ---------- gallery ---------- */
route('gallery', async () => {
  const list = await fetchWorks({ category: feed.cat === 'الكل' ? null : feed.cat, technique: feed.tech === 'الكل' ? null : feed.tech, search: feed.q, limit:80 });
  const cm = await creatorsMap(list.map(w => w.creator_id));
  const st = await statsMap(list.map(w => w.creator_id));
  $('#app').innerHTML = topbar(meButton()) + `
    <a class="back" href="#/">‹ السوق</a>
    <h1 style="margin-bottom:10px">معرض الفيديوهات</h1>
    <div class="searchbar"><span>⌕</span><input id="q" placeholder="ابحث عن عمل..." value="${esc(feed.q)}"></div>
    <div class="chips">${['الكل', ...CATEGORIES.map(c => c.name)].map(c => `<button class="chip ${feed.cat===c?'on':''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="chips" style="padding-top:2px"><span class="chip-label">طريقة التنفيذ</span>
      ${['الكل', ...TECHNIQUES].map(t => `<button class="chip sm ${feed.tech===t?'on':''}" data-tech="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    ${tabsBar()}
    <div class="wgrid">${list.length ? sortWorks(list, feed.tab, st).map(w => workCard(w, cm, st)).join('') : '<div class="empty" style="grid-column:1/-1">لا نتائج. جرّب كلمة أو فلتراً آخر.</div>'}</div>`;
  const q = $('#q');
  let tm;
  q.oninput = () => { clearTimeout(tm); tm = setTimeout(() => { feed.q = q.value; router(); }, 320); };
  $$('[data-cat]').forEach(b => b.onclick = () => { feed.cat = b.dataset.cat; router(); });
  $$('[data-tech]').forEach(b => b.onclick = () => { feed.tech = b.dataset.tech; router(); });
  bindFeedTabs();
});

/* ---------- work page ---------- */
route('work/:id', async ({id}) => {
  const { data: w, error } = await sb.from('works').select('*').eq('id', id).maybeSingle();
  if(error) throw error;
  if(!w){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">العمل غير موجود</div>'; return; }
  const cm = await creatorsMap([w.creator_id]);
  const c = cm[w.creator_id] || {};
  let stats = null;
  try { const r = await sb.rpc('creator_stats', { p_creator: w.creator_id }); stats = (r.data||[])[0] || null; } catch(e){}
  const poster = fileUrl(w.poster_path), video = fileUrl(w.video_path);
  const isSaved = state.saved.has(w.id);
  const isMine = state.profile && state.profile.id === w.creator_id;

  $('#app').innerHTML = topbar(meButton()) + `
    <div class="player-wrap">
      <video id="player" poster="${poster||''}" controls playsinline preload="metadata" src="${video}"></video>
    </div>
    <div class="work-head">
      <div>
        <h1 style="font-size:20px">${esc(w.title)}</h1>
        <div class="meta-xs" style="margin-top:4px">${nf.format(w.views||0)} مشاهدة · ${dstr(w.created_at)}</div>
      </div>
      <button class="iconbtn ${isSaved?'gold':''}" id="save">${isSaved?'★':'☆'}</button>
    </div>
    <div class="tagline"><span class="tag">${esc(w.category)}</span>${w.technique ? `<span class="tag tech">${esc(w.technique)}</span>` : ''}${(w.tags||[]).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>

    <div class="panel">
      <div class="creator-strip">
        <div class="avatar">${c.avatar_url ? `<img src="${esc(c.avatar_url)}">` : esc(initials(c.display_name))}</div>
        <div style="flex:1">
          <div style="font-weight:800;font-size:14px">${esc(c.display_name || 'مبدع')}</div>
          <div class="rating-line small muted">${stats && stats.avg_rating ? stars(stats.avg_rating) + ' ' + stats.avg_rating + ' (' + stats.ratings_count + ')' : 'لا تقييمات بعد'}</div>
        </div>
        <a class="btn btn-sm btn-ghost" href="#/creator/${w.creator_id}">المتجر ›</a>
      </div>
      <div class="divider"></div>
      <div class="kv">
        <div><div class="k">السعر</div><div class="v gold">${egp(w.price_egp)}</div></div>
        <div><div class="k">مدة التسليم</div><div class="v">${w.delivery_days} يوم</div></div>
        <div><div class="k">الأبعاد</div><div class="v" dir="ltr" style="text-align:right">${w.width && w.height ? w.width+'×'+w.height : '—'}</div></div>
        <div><div class="k">المدة</div><div class="v">${dur(w.duration_sec)}</div></div>
        <div><div class="k">نسبة العرض</div><div class="v">${esc(w.aspect_ratio || '—')}</div></div>
        <div><div class="k">الترخيص</div><div class="v">${esc(w.license || '—')}</div></div>
      </div>
      <div class="small muted" style="margin-top:8px;line-height:1.8">السعر ومدة التسليم تقدير لإعلان مشابه، مش تنفيذ لنفس الفيلم. التفاصيل النهائية بتتفق عليها مع المبدع قبل بدء الشغل.</div>
      ${w.description ? `<div class="divider"></div><div class="small" style="line-height:1.8;color:#ded8c9">${esc(w.description)}</div>` : ''}
    </div>

    <div class="actions">
      <button class="btn btn-gold" id="order" ${isMine?'disabled':''}>${isMine ? 'هذا عملك' : 'اطلب إعلاناً مشابهاً'}</button>
    </div>
    <p class="hint center">الدفع يتم خارج المنصة عبر فودافون كاش أو إنستاباي مباشرة إلى المبدع.</p>
  `;

  let counted = false;
  const p = $('#player');
  p.addEventListener('play', async () => {
    if(counted) return; counted = true;
    try { await sb.rpc('increment_work_views', { p_work_id: w.id }); w.views = (w.views||0)+1; } catch(e){ console.error(e); }
  });
  $('#save').onclick = async () => {
    if(!state.session){ toast('سجّل الدخول أولاً'); go('#/auth'); return; }
    if(state.saved.has(w.id)){
      const { error } = await sb.from('saves').delete().eq('user_id', state.session.user.id).eq('work_id', w.id);
      if(error) return fail(error);
      state.saved.delete(w.id); toast('أُزيل من المحفوظات');
    } else {
      const { error } = await sb.from('saves').insert({ user_id: state.session.user.id, work_id: w.id });
      if(error) return fail(error);
      state.saved.add(w.id); toast('أُضيف إلى المحفوظات');
    }
    $('#save').className = 'iconbtn ' + (state.saved.has(w.id) ? 'gold' : '');
    $('#save').textContent = state.saved.has(w.id) ? '★' : '☆';
  };
  $('#order').onclick = () => openOrderSheet(w, c);
});

/* order sheet lives in the requests section */

/* ---------- creator storefront ---------- */
route('creator/:id', async ({id}) => {
  const { data: c } = await sb.from('profiles').select('id,display_name,bio,avatar_url,role,created_at').eq('id', id).maybeSingle();
  if(!c){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">المبدع غير موجود</div>'; return; }
  const { data: works } = await sb.from('works').select('id,title,category,price_egp,delivery_days,poster_path,duration_sec,views,created_at,creator_id').eq('creator_id', id).eq('is_active', true).order('created_at',{ascending:false});
  const st = (await sb.rpc('creator_stats', { p_creator: id })).data?.[0] || {works_count:0,total_views:0,sales_count:0,avg_rating:null,ratings_count:0};
  const rv = (await sb.rpc('creator_reviews', { p_creator: id })).data || [];
  const cm = { [c.id]: c };
  $('#app').innerHTML = topbar(meButton()) + `
    <div class="panel" style="text-align:center">
      <div class="avatar lg" style="margin:0 auto 10px">${c.avatar_url ? `<img src="${esc(c.avatar_url)}">` : esc(initials(c.display_name))}</div>
      <h1 style="font-size:19px">${esc(c.display_name)}</h1>
      <div class="small muted" style="margin-top:2px">${ROLE_AR[c.role]||'مبدع'} · عضو منذ ${dstr(c.created_at)}</div>
      ${c.bio ? `<p class="small" style="margin-top:10px;line-height:1.8;color:#ded8c9">${esc(c.bio)}</p>` : ''}
      <div class="stat-strip">
        <div><div class="n">${nf.format(st.works_count)}</div><div class="l">أعمال</div></div>
        <div><div class="n">${nf.format(st.total_views)}</div><div class="l">مشاهدة</div></div>
        <div><div class="n">${nf.format(st.sales_count)}</div><div class="l">مبيعة</div></div>
        <div><div class="n">${st.avg_rating ? st.avg_rating : '—'}</div><div class="l">تقييم</div></div>
      </div>
      ${(works||[]).length ? `<div class="offer-line">يبدأ من <b>${egp(Math.min(...works.map(w=>Number(w.price_egp))))}</b> · التسليم من <b>${Math.min(...works.map(w=>w.delivery_days))}</b> يوم</div>
      <div class="pill-list" style="justify-content:center">${[...new Set(works.map(w=>w.category))].map(c=>`<span class="tag">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="section-title"><h2>أعمال المبدع</h2><span class="small muted">${(works||[]).length} عمل</span></div>
    <div class="grid">${(works||[]).length ? works.map(w => workCard(w, cm)).join('') : '<div class="empty" style="grid-column:1/-1">لا أعمال بعد</div>'}</div>
    <div class="section-title"><h2>تقييمات العملاء</h2><span class="small muted">${nf.format(st.ratings_count)} تقييم</span></div>
    ${rv.length ? rv.map(r => `<div class="review">
        <div class="who"><b>${esc(r.client_name)}</b><span class="small muted">${dstr(r.created_at)}</span></div>
        ${stars(r.rating)}${r.work_title ? `<span class="small muted"> · ${esc(r.work_title)}</span>` : ''}
        ${r.comment ? `<p class="small" style="margin:6px 0 0;line-height:1.8;color:#ded8c9">${esc(r.comment)}</p>` : ''}
      </div>`).join('') : '<div class="empty">لا تقييمات بعد. التقييم متاح بعد إتمام طلب.</div>'}
  `;
});

/* ---------- upload ---------- */
route('upload', async () => {
  if(!state.session){ $('#app').innerHTML = topbar(meButton()) + `<div class="empty">سجّل الدخول لرفع عمل.<br><a class="link-gold" href="#/auth">دخول / إنشاء حساب</a></div>`; return; }
  if(state.profile?.role !== 'creator'){
    $('#app').innerHTML = topbar(meButton()) + `<div class="empty">الرفع متاح لحسابات المبدعين.<br><a class="link-gold" href="#/me">غيّر نوع حسابك إلى مبدع</a></div>`;
    return;
  }
  $('#app').innerHTML = topbar(meButton()) + `
    <h1 style="margin-bottom:4px">رفع عمل جديد</h1>
    <p class="sub" style="margin-bottom:14px">فيديو الإعلان يرفع إلى مخزن المنصة، ويظهر في السوق فوراً.</p>
    <div class="panel">
      <div class="field"><label>ملف الفيديو (MP4 أو MOV، حتى 50 ميجا)</label>
        <input class="input" type="file" id="f-video" accept="video/mp4,video/quicktime,video/webm">
        <div class="hint" id="f-info">لم يُختر ملف بعد</div>
      </div>
      <div class="field"><label>عنوان العمل</label><input class="input" id="f-title" placeholder="مثال: إعلان عطر — ليلة صحراوية"></div>
      <div class="field"><label>الوصف</label><textarea class="textarea" id="f-desc" placeholder="الفكرة، الأجواء، وما يميّز الإعلان"></textarea></div>
      <div class="row2">
        <div class="field"><label>الفئة</label><select class="select" id="f-cat">${CATS.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>
        <div class="field"><label>السعر (ج.م)</label><input class="input" id="f-price" type="number" min="0" placeholder="1500"></div>
      </div>
      <div class="row2">
        <div class="field"><label>مدة التسليم (أيام)</label><input class="input" id="f-days" type="number" min="1" max="120" value="3"></div>
        <div class="field"><label>طريقة التنفيذ</label><select class="select" id="f-tech">${TECHNIQUES.map(t=>`<option>${esc(t)}</option>`).join('')}</select></div>
        <div class="field"><label>الترخيص</label><input class="input" id="f-license" value="ترخيص تجاري كامل"></div>
      </div>
      <div class="field"><label>وسوم (بفاصلة)</label><input class="input" id="f-tags" placeholder="عطور, فخامة, سينمائي"></div>
      <div class="actions"><button class="btn btn-gold" id="f-send">نشر العمل</button></div>
      <div class="progress" hidden id="f-progwrap"><i id="f-prog"></i></div>
      <div class="pct" hidden id="f-pct"></div>
      <div class="err" id="f-err"></div>
    </div>`;

  const vmeta = { duration:null, width:null, height:null, aspect:null, posterBlob:null };
  let probePromise = null;
  $('#f-video').onchange = (e) => {
    const f = e.target.files[0]; if(!f) return;
    const mb = (f.size/1048576).toFixed(1);
    $('#f-err').textContent = '';
    if(f.size > 50*1024*1024){ $('#f-err').textContent = 'الحد الأقصى 50 ميجا على الخطة المجانية.'; return; }
    $('#f-info').innerHTML = esc(f.name) + ' — <span dir="ltr">' + mb + ' MB</span> · جارٍ قراءة الفيديو...';
    probePromise = probeVideo(f).then(meta => {
      Object.assign(vmeta, meta);
      $('#f-info').innerHTML = esc(f.name) + ' — <span dir="ltr">' + mb + ' MB</span>' +
        (meta.width ? ' · <span dir="ltr">' + meta.width + '×' + meta.height + ' · ' + dur(meta.duration) + '</span>' : '');
      return meta;
    }).catch(err => { console.warn(err); $('#f-info').innerHTML = esc(f.name) + ' — <span dir="ltr">' + mb + ' MB</span>'; return null; });
  };

  $('#f-send').onclick = async () => {
    const err = $('#f-err'); err.textContent = '';
    const file = $('#f-video').files[0];
    const title = $('#f-title').value.trim();
    const price = Number($('#f-price').value);
    const days = Number($('#f-days').value) || 3;
    if(!file) return err.textContent = 'اختر ملف الفيديو';
    if(!title) return err.textContent = 'اكتب عنوان العمل';
    if(!(price >= 0)) return err.textContent = 'اكتب سعراً صحيحاً';
    const btn = $('#f-send'); btn.disabled = true; btn.textContent = 'جارٍ النشر...';
    if(probePromise){ try { await probePromise; } catch(e){} }
    const uid = state.session.user.id;
    const token = state.session.access_token;
    const ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
    const vpath = `${uid}/${crypto.randomUUID()}.${ext}`;
    const pwrap = $('#f-progwrap'), pbar = $('#f-prog'), ppct = $('#f-pct');
    pwrap.hidden = false; ppct.hidden = false;
    try {
      await uploadWithProgress(vpath, file, token, (pct) => { pbar.style.width = pct + '%'; ppct.textContent = 'جارٍ رفع الفيديو... ' + pct + '%'; });
      if(!vmeta.width){
        try { ppct.textContent = 'جارٍ تجهيز المعاينة...'; const m = await probeUrl(fileUrl(vpath)); Object.assign(vmeta, m); } catch(e){ console.warn('probeUrl', e); }
      }
      let poster_path = null;
      if(vmeta.posterBlob){
        const pp = `${uid}/${crypto.randomUUID()}.jpg`;
        const up = await sb.storage.from(BUCKET).upload(pp, vmeta.posterBlob, { contentType:'image/jpeg' });
        if(!up.error) poster_path = pp; else console.warn(up.error);
      }
      ppct.textContent = 'جارٍ حفظ بيانات العمل...';
      const { data, error } = await sb.from('works').insert({
        creator_id: uid, title, description: $('#f-desc').value.trim(), category: $('#f-cat').value,
        price_egp: price, delivery_days: days, video_path: vpath, poster_path,
        duration_sec: vmeta.duration, width: vmeta.width, height: vmeta.height, aspect_ratio: vmeta.aspect,
        technique: $('#f-tech').value,
        license: $('#f-license').value.trim() || 'ترخيص تجاري كامل',
        tags: $('#f-tags').value.split(',').map(s=>s.trim()).filter(Boolean)
      }).select().single();
      if(error) throw error;
      toast('تم نشر العمل');
      go('#/work/' + data.id);
    } catch(e){
      console.error(e);
      btn.disabled = false; btn.textContent = 'نشر العمل';
      ppct.textContent = '';
      err.textContent = 'فشل الرفع: ' + (e.message || 'خطأ غير معروف') + ' — لم يُنشر العمل.';
      pbar.style.background = '#d9534f';
    }
  };
});

function probeVideo(file){
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    let done = false;
    const out = (posterBlob) => {
      if(done) return; done = true;
      const w = v.videoWidth || 0, h = v.videoHeight || 0;
      const d = isFinite(v.duration) ? v.duration : null;
      let aspect = null;
      if(w && h){ const g = gcd(w, h) || 1; aspect = (w/g) + ':' + (h/g); }
      try { URL.revokeObjectURL(url); } catch(e){}
      resolve({ duration:d, width:w || null, height:h || null, aspect, posterBlob: posterBlob || null });
    };
    const grab = () => {
      try {
        const w = v.videoWidth, h = v.videoHeight;
        if(w && h){
          const cv = document.createElement('canvas');
          const scale = Math.min(1, 720 / Math.max(w, h));
          cv.width = Math.round(w*scale); cv.height = Math.round(h*scale);
          cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
          cv.toBlob(b => out(b), 'image/jpeg', 0.82);
          return;
        }
      } catch(e){ console.warn('poster', e); }
      out(null);
    };
    v.onloadeddata = () => {
      const d = isFinite(v.duration) ? v.duration : 0;
      const t = Math.min(Math.max(d*0.2, 0.1), 2);
      let fired = false;
      v.onseeked = () => { if(fired) return; fired = true; grab(); };
      try { v.currentTime = t; } catch(e){ grab(); }
      setTimeout(() => { if(!fired){ fired = true; grab(); } }, 2000);
    };
    v.onerror = () => { if(done) return; done = true; try { URL.revokeObjectURL(url); } catch(e){} reject(new Error('ملف الفيديو غير مدعوم في المتصفح')); };
    v.src = url; try { v.load(); } catch(e){}
    setTimeout(() => { if(!done) out(null); }, 12000);
  });
}
function probeUrl(url){
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
    let done = false;
    const out = (posterBlob) => {
      if(done) return; done = true;
      const w = v.videoWidth || 0, h = v.videoHeight || 0;
      const d = isFinite(v.duration) ? v.duration : null;
      let aspect = null;
      if(w && h){ const g = gcd(w, h) || 1; aspect = (w/g) + ':' + (h/g); }
      resolve({ duration:d, width:w || null, height:h || null, aspect, posterBlob: posterBlob || null });
    };
    const grab = () => {
      try {
        const w = v.videoWidth, h = v.videoHeight;
        if(w && h){
          const cv = document.createElement('canvas');
          const scale = Math.min(1, 720 / Math.max(w, h));
          cv.width = Math.round(w*scale); cv.height = Math.round(h*scale);
          cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
          cv.toBlob(b => out(b), 'image/jpeg', 0.82);
          return;
        }
      } catch(e){ console.warn('poster url', e); }
      out(null);
    };
    v.onloadeddata = () => {
      const d = isFinite(v.duration) ? v.duration : 0;
      const t = Math.min(Math.max(d*0.2, 0.1), 2);
      let fired = false;
      v.onseeked = () => { if(fired) return; fired = true; grab(); };
      try { v.currentTime = t; } catch(e){ grab(); }
      setTimeout(() => { if(!fired){ fired = true; grab(); } }, 2500);
    };
    v.onerror = () => { if(done) return; done = true; reject(new Error('تعذّر قراءة الفيديو المرفوع')); };
    v.src = url; try { v.load(); } catch(e){}
    setTimeout(() => { if(!done) out(null); }, 15000);
  });
}
function gcd(a,b){ return b ? gcd(b, a%b) : a; }

function uploadWithProgress(path, file, token, onProgress){
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', 'Bearer ' + token);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => { if(e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
    xhr.onload = () => {
      if(xhr.status >= 200 && xhr.status < 300){ onProgress(100); resolve(JSON.parse(xhr.responseText || '{}')); }
      else { let m = 'HTTP ' + xhr.status; try { const j = JSON.parse(xhr.responseText); m = j.message || j.error || m; } catch(e){} reject(new Error(m)); }
    };
    xhr.onerror = () => reject(new Error('انقطع الاتصال أثناء الرفع'));
    xhr.ontimeout = () => reject(new Error('انتهت مهلة الرفع'));
    xhr.send(file);
  });
}

/* ---------- orders ---------- */
const ordState = { tab:'client' };
async function mapByIds(table, ids, cols){
  const uniq = [...new Set(ids.filter(Boolean))];
  if(!uniq.length) return {};
  const { data } = await sb.from(table).select(cols).in('id', uniq);
  const m = {}; (data||[]).forEach(r => m[r.id] = r); return m;
}

route('orders', async () => {
  if(!state.session){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">سجّل الدخول لعرض طلباتك.<br><a class="link-gold" href="#/auth">دخول</a></div>'; return; }
  const uid = state.session.user.id;
  const col = ordState.tab === 'client' ? 'client_id' : 'creator_id';
  const { data: orders, error } = await sb.from('orders').select('*').eq(col, uid).order('created_at',{ascending:false});
  if(error) throw error;
  const works = await mapByIds('works', (orders||[]).map(o=>o.work_id), 'id,title,poster_path');
  const profs = await mapByIds('profiles', (orders||[]).flatMap(o=>[o.client_id,o.creator_id]), 'id,display_name');
  const { data: myReviews } = await sb.from('reviews').select('order_id').eq('client_id', uid);
  const reviewed = new Set((myReviews||[]).map(r=>r.order_id));

  const rows = (orders||[]).map(o => {
    const w = works[o.work_id] || {};
    const other = profs[ordState.tab==='client' ? o.creator_id : o.client_id] || {};
    const acts = [];
    if(ordState.tab==='creator'){
      if(o.status==='pending') acts.push(`<button class="btn btn-sm btn-gold" data-act="accepted" data-id="${o.id}">قبول الطلب</button>`);
      if(o.status==='accepted') acts.push(`<button class="btn btn-sm btn-gold" data-act="delivered" data-id="${o.id}">تم التسليم</button>`);
      if(o.status==='pending') acts.push(`<button class="btn btn-sm btn-ghost" data-act="cancelled" data-id="${o.id}">رفض</button>`);
    } else {
      if(o.status==='delivered') acts.push(`<button class="btn btn-sm btn-gold" data-act="completed" data-id="${o.id}">تأكيد الاستلام</button>`);
      if(o.status==='accepted' || o.status==='pending') acts.push(`<button class="btn btn-sm btn-ghost" data-act="cancelled" data-id="${o.id}">إلغاء</button>`);
      if(o.status==='completed' && !reviewed.has(o.id)) acts.push(`<button class="btn btn-sm btn-gold" data-review="${o.id}" data-creator="${o.creator_id}" data-work="${o.work_id}">قيّم المبدع</button>`);
    }
    return `<div class="row-item">
      <div class="top">
        <div style="flex:1">
          <a href="#/work/${o.work_id}" style="font-weight:800;font-size:14px">${esc(w.title || 'عمل محذوف')}</a>
          <div class="small muted" style="margin-top:3px">${esc(o.brand)} · ${ordState.tab==='client' ? 'المبدع: ' : 'العميل: '}${esc(other.display_name||'—')}</div>
        </div>
        <span class="status ${o.status}">${STATUS_AR[o.status]||o.status}</span>
      </div>
      <div class="small" style="margin-top:8px;color:#ded8c9;line-height:1.7">${esc(o.brief).slice(0,160)}</div>
      <div class="row" style="display:flex;justify-content:space-between;margin-top:9px">
        <span class="price">${egp(o.budget_egp)}</span>
        <span class="small muted">تسليم: ${o.deadline ? dstr(o.deadline) : '—'}</span>
      </div>
      ${acts.length ? `<div class="actions" style="margin:10px 0 0">${acts.join('')}</div>` : ''}
    </div>`;
  }).join('');

  $('#app').innerHTML = topbar(meButton()) + `
    <h1 style="margin-bottom:12px">الطلبات</h1>
    <div class="seg">
      <button class="${ordState.tab==='client'?'on':''}" data-tab="client">طلباتي كعميل</button>
      <button class="${ordState.tab==='creator'?'on':''}" data-tab="creator">طلبات واردة كمبدع</button>
    </div>
    ${rows || '<div class="empty">لا طلبات هنا بعد.</div>'}
    <div class="notice">لا يوجد دفع داخل المنصة. التحويل يتم بينك وبين الطرف الآخر عبر فودافون كاش أو إنستاباي، والمنصة تسجل الطلب وعمولة 10% فقط.</div>`;

  $$('[data-tab]').forEach(b => b.onclick = () => { ordState.tab = b.dataset.tab; router(); });
  $$('[data-act]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { error } = await sb.from('orders').update({ status: b.dataset.act }).eq('id', b.dataset.id);
    if(error){ b.disabled = false; return fail(error); }
    toast('تم تحديث الطلب'); router();
  });
  $$('[data-review]').forEach(b => b.onclick = () => openReviewSheet(b.dataset.review, b.dataset.creator, b.dataset.work));
});

function openReviewSheet(orderId, creatorId, workId){
  let rating = 5;
  sheet(`<h2>تقييم المبدع</h2><p class="sub" style="margin-bottom:12px">تقييمك يظهر في صفحة المبدع.</p>
    <div class="field"><label>النجوم</label><div id="rv-stars" style="font-size:28px;color:#3a3a33;letter-spacing:6px;cursor:pointer">★★★★★</div></div>
    <div class="field"><label>تعليق (اختياري)</label><textarea class="textarea" id="rv-comment" placeholder="كيف كانت التجربة؟"></textarea></div>
    <div class="actions"><button class="btn btn-gold" id="rv-send">إرسال التقييم</button></div>
    <div class="err" id="rv-err"></div>`);
  const box = $('#rv-stars');
  const paint = () => { box.innerHTML = Array.from({length:5},(_,i)=>`<span style="color:${i<rating?'var(--gold)':'#3a3a33'}">★</span>`).join(''); };
  paint();
  box.onclick = (e) => { const r = box.getBoundingClientRect(); const x = e.clientX - r.left; rating = Math.min(5, Math.max(1, Math.ceil((r.width - x) / (r.width/5)))); paint(); };
  $('#rv-send').onclick = async () => {
    const btn = $('#rv-send'); btn.disabled = true;
    const { error } = await sb.from('reviews').insert({ order_id:orderId, creator_id:creatorId, work_id:workId, client_id:state.session.user.id, rating, comment:$('#rv-comment').value.trim() });
    if(error){ btn.disabled = false; $('#rv-err').textContent = error.message; return; }
    closeSheet(); toast('شكراً لتقييمك'); router();
  };
}

/* ---------- saved ---------- */
route('saved', async () => {
  if(!state.session){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">سجّل الدخول لعرض محفوظاتك.<br><a class="link-gold" href="#/auth">دخول</a></div>'; return; }
  const { data: sv } = await sb.from('saves').select('work_id').order('created_at',{ascending:false});
  const ids = (sv||[]).map(s=>s.work_id);
  let items = [];
  if(ids.length){ const r = await sb.from('works').select('id,title,category,price_egp,delivery_days,poster_path,duration_sec,views,created_at,creator_id').in('id', ids); items = r.data||[]; }
  const cm = await creatorsMap(items.map(w=>w.creator_id));
  $('#app').innerHTML = topbar(meButton()) + `<h1 style="margin-bottom:12px">محفوظاتي</h1>
    <div class="grid">${items.length ? items.map(w=>workCard(w,cm)).join('') : '<div class="empty" style="grid-column:1/-1">لا شيء محفوظ بعد. اضغط ☆ في أي عمل.</div>'}</div>`;
});

/* ---------- earnings ---------- */
route('earnings', async () => {
  if(!state.session){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">سجّل الدخول.</div>'; return; }
  if(state.profile?.role !== 'creator'){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">هذه الصفحة للمبدعين فقط.</div>'; return; }
  const uid = state.session.user.id;
  const bal = (await sb.rpc('creator_balance', { p_creator: uid })).data ?? 0;
  const { data: led } = await sb.from('ledger').select('*').eq('creator_id', uid).order('created_at',{ascending:false}).limit(100);
  const { data: wds } = await sb.from('withdrawals').select('*').eq('creator_id', uid).order('created_at',{ascending:false});
  const earned = (led||[]).filter(l=>l.kind==='credit').reduce((s,l)=>s+Number(l.amount_egp),0);
  const pending = (wds||[]).filter(w=>w.status==='pending').reduce((s,w)=>s+Number(w.amount_egp),0);

  $('#app').innerHTML = topbar(meButton()) + `
    <h1 style="margin-bottom:12px">أرباحي</h1>
    <div class="kpi-grid">
      <div class="kpi"><div class="lbl">الرصيد المتاح</div><div class="val">${egp(bal)}</div></div>
      <div class="kpi"><div class="lbl">إجمالي الأرباح</div><div class="val">${egp(earned)}</div></div>
      <div class="kpi"><div class="lbl">قيد السحب</div><div class="val sm">${egp(pending)}</div></div>
      <div class="kpi"><div class="lbl">عمولة المنصة</div><div class="val sm">10%</div></div>
    </div>
    <div class="panel">
      <h2 style="font-size:15px;margin-bottom:10px">طلب سحب</h2>
      <div class="row2">
        <div class="field"><label>المبلغ (ج.م)</label><input class="input" id="w-amount" type="number" min="50" placeholder="100"></div>
        <div class="field"><label>الطريقة</label><select class="select" id="w-method"><option value="vodafone_cash">فودافون كاش</option><option value="instapay">إنستاباي</option></select></div>
      </div>
      <div class="field"><label>رقم المحفظة أو حساب إنستاباي</label><input class="input" id="w-dest" placeholder="01xxxxxxxxx أو handle@instapay"></div>
      <div class="actions"><button class="btn btn-gold" id="w-send">إرسال طلب السحب</button></div>
      <div class="hint">الحد الأدنى 50 ج.م. الطلب يظهر في لوحة الإدارة، والدفع يتم يدوياً عبر فودافون كاش أو إنستاباي. المنصة لا تحوّل أموالاً تلقائياً.</div>
      <div class="err" id="w-err"></div>
    </div>
    <div class="section-title"><h2>سجل الحركات</h2><span class="small muted">${(led||[]).length}</span></div>
    <div class="panel">${(led||[]).length ? led.map(l=>`<div class="ledger-row">
        <div><div style="font-size:13px;font-weight:700">${l.kind==='credit'?'أرباح طلب':l.kind==='payout'?'سحب مدفوع':'تسوية'}</div>
        <div class="small muted">${dstr(l.created_at)}${l.note?' · '+esc(l.note):''}</div></div>
        <div class="amt ${Number(l.amount_egp)>=0?'pos':'neg'}">${Number(l.amount_egp)>=0?'+':''}${egp(l.amount_egp)}</div>
      </div>`).join('') : '<div class="empty">لا حركات بعد.</div>'}</div>
    <div class="section-title"><h2>طلبات السحب</h2></div>
    <div class="panel">${(wds||[]).length ? wds.map(w=>`<div class="ledger-row">
        <div><div style="font-size:13px;font-weight:700">${egp(w.amount_egp)} · ${w.method==='vodafone_cash'?'فودافون كاش':'إنستاباي'}</div>
        <div class="small muted">${dstr(w.created_at)} · ${esc(w.destination)}</div></div>
        <span class="status ${w.status}">${STATUS_AR[w.status]||w.status}</span>
      </div>`).join('') : '<div class="empty">لا طلبات سحب.</div>'}</div>`;

  $('#w-send').onclick = async () => {
    const err = $('#w-err'); err.textContent = '';
    const amount = Number($('#w-amount').value), dest = $('#w-dest').value.trim();
    if(!(amount >= 50)) return err.textContent = 'الحد الأدنى 50 ج.م';
    if(!dest) return err.textContent = 'اكتب رقم المحفظة أو حساب إنستاباي';
    const b = $('#w-send'); b.disabled = true;
    const { error } = await sb.from('withdrawals').insert({ creator_id:uid, amount_egp:amount, method:$('#w-method').value, destination:dest });
    if(error){ b.disabled = false; err.textContent = error.message; return; }
    toast('تم إرسال طلب السحب'); router();
  };
});

/* ---------- admin ---------- */
const adminState = { tab:'orders' };
route('admin', async () => {
  if(!state.profile?.is_admin){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">هذه الصفحة للإدارة فقط.</div>'; return; }
  const { data: orders } = await sb.from('orders').select('*').order('created_at',{ascending:false});
  const { data: profs } = await sb.from('profiles').select('id,display_name,role,is_admin,created_at');
  const pm = {}; (profs||[]).forEach(p=>pm[p.id]=p);
  const works = await mapByIds('works', (orders||[]).map(o=>o.work_id), 'id,title');
  const { data: wds } = await sb.from('withdrawals').select('*').order('created_at',{ascending:false});
  const creators = (profs||[]).filter(p=>p.role==='creator');

  const gmv = (orders||[]).filter(o=>o.status==='completed').reduce((s,o)=>s+Number(o.budget_egp),0);
  const commission = (orders||[]).filter(o=>o.status==='completed').reduce((s,o)=>s+Number(o.commission_egp),0);
  const openOrders = (orders||[]).filter(o=>o.status!=='completed' && o.status!=='cancelled').length;
  const pendingWd = (wds||[]).filter(w=>w.status==='pending').length;

  let body = '';
  if(adminState.tab === 'orders'){
    body = (orders||[]).map(o => `<div class="row-item">
      <div class="top"><div style="flex:1">
        <div style="font-weight:800;font-size:13.5px">${esc(works[o.work_id]?.title || '—')}</div>
        <div class="small muted">${esc(pm[o.client_id]?.display_name||'—')} ← ${esc(pm[o.creator_id]?.display_name||'—')} · ${dstr(o.created_at)}</div>
      </div><span class="status ${o.status}">${STATUS_AR[o.status]||o.status}</span></div>
      <div class="row" style="display:flex;justify-content:space-between;margin-top:8px">
        <span class="small muted">البراند: ${esc(o.brand)}</span>
        <span class="small">${egp(o.budget_egp)}</span>
      </div>
      <div class="row" style="display:flex;justify-content:space-between;margin-top:4px">
        <span class="small muted">عمولة 10%</span><span class="gold" style="font-weight:800">${egp(o.commission_egp)}</span>
      </div>
      <div class="small muted" style="margin-top:6px;line-height:1.7">${esc(o.brief).slice(0,140)}</div>
    </div>`).join('') || '<div class="empty">لا طلبات بعد.</div>';
  } else if(adminState.tab === 'creators'){
    const rows = [];
    for(const c of creators){
      const st = (await sb.rpc('creator_stats', { p_creator: c.id })).data?.[0] || {};
      const bal = (await sb.rpc('creator_balance', { p_creator: c.id })).data ?? 0;
      rows.push(`<div class="row-item">
        <div class="top"><div style="flex:1">
          <a href="#/creator/${c.id}" style="font-weight:800;font-size:13.5px">${esc(c.display_name)}</a>
          <div class="small muted">${nf.format(st.works_count||0)} عمل · ${nf.format(st.sales_count||0)} مبيعة · تقييم ${st.avg_rating||'—'}</div>
        </div><span class="gold" style="font-weight:800">${egp(bal)}</span></div>
      </div>`);
    }
    body = rows.join('') || '<div class="empty">لا مبدعين بعد.</div>';
  } else {
    body = (wds||[]).map(w => `<div class="row-item">
      <div class="top"><div style="flex:1">
        <div style="font-weight:800;font-size:13.5px">${egp(w.amount_egp)} · ${w.method==='vodafone_cash'?'فودافون كاش':'إنستاباي'}</div>
        <div class="small muted">${esc(pm[w.creator_id]?.display_name||'—')} · ${esc(w.destination)} · ${dstr(w.created_at)}</div>
      </div><span class="status ${w.status}">${STATUS_AR[w.status]||w.status}</span></div>
      ${w.status==='pending' ? `<div class="actions" style="margin:10px 0 0">
        <button class="btn btn-sm btn-gold" data-wd="paid" data-id="${w.id}">تم الدفع</button>
        <button class="btn btn-sm btn-ghost" data-wd="rejected" data-id="${w.id}">رفض</button></div>` : ''}
    </div>`).join('') || '<div class="empty">لا طلبات سحب.</div>';
  }

  $('#app').innerHTML = topbar(meButton()) + `
    <h1 style="margin-bottom:12px">لوحة الإدارة</h1>
    <div class="kpi-grid">
      <div class="kpi"><div class="lbl">كل الطلبات</div><div class="val">${nf.format((orders||[]).length)}</div></div>
      <div class="kpi"><div class="lbl">طلبات مفتوحة</div><div class="val">${nf.format(openOrders)}</div></div>
      <div class="kpi"><div class="lbl">إجمالي المبيعات المكتملة</div><div class="val sm">${egp(gmv)}</div></div>
      <div class="kpi"><div class="lbl">عمولتي (10%)</div><div class="val">${egp(commission)}</div></div>
      <div class="kpi"><div class="lbl">المبدعون</div><div class="val">${nf.format(creators.length)}</div></div>
      <div class="kpi"><div class="lbl">طلبات سحب معلّقة</div><div class="val ${pendingWd?'':'sm'}">${nf.format(pendingWd)}</div></div>
    </div>
    <div class="seg">
      <button class="${adminState.tab==='orders'?'on':''}" data-atab="orders">الطلبات</button>
      <button class="${adminState.tab==='creators'?'on':''}" data-atab="creators">المبدعون</button>
      <button class="${adminState.tab==='withdrawals'?'on':''}" data-atab="withdrawals">السحب</button>
    </div>
    ${body}
    <div class="notice">العمولة 10% تُحتسب على كل طلب مكتمل وتُسجَّل في سجل المبدع. الدفع الفعلي يتم خارج المنصة.</div>`;

  $$('[data-atab]').forEach(b => b.onclick = () => { adminState.tab = b.dataset.atab; router(); });
  $$('[data-wd]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { error } = await sb.from('withdrawals').update({ status: b.dataset.wd }).eq('id', b.dataset.id);
    if(error){ b.disabled = false; return fail(error); }
    toast(b.dataset.wd==='paid' ? 'تم تعليم الطلب كمدفوع' : 'تم رفض الطلب'); router();
  });
});

/* ---------- request an ad like this one (open request → offers) ---------- */
function openOrderSheet(w, c){
  if(!state.session){ toast('سجّل الدخول لطلب إعلان'); go('#/auth'); return; }
  const isMine = state.profile && state.profile.id === w.creator_id;
  sheet(`
    <h2>اطلب إعلاناً مشابهاً</h2>
    <p class="sub" style="margin-bottom:12px">مرجعك: <b>${esc(w.title)}</b> — ${egp(w.price_egp)} · تسليم ${w.delivery_days} يوم</p>
    <div class="field"><label>اسم البراند / النشاط</label><input class="input" id="o-brand" placeholder="مثال: مقهى النخيل"></div>
    <div class="field"><label>احتياجك بالتفصيل</label><textarea class="textarea" id="o-brief" placeholder="المنتج، الجمهور، والمدة المطلوبة..."></textarea></div>
    <div class="row2">
      <div class="field"><label>ميزانيتك (ج.م)</label><input class="input" id="o-budget" type="number" min="0" value="${Math.round(w.price_egp)}"></div>
      <div class="field"><label>آخر موعد</label><input class="input" id="o-deadline" type="date"></div>
    </div>
    <div class="field"><label>صور المنتج أو فيديو مرجعي (اختياري، حتى 3)</label>
      <input class="input" type="file" id="o-files" accept="image/*,video/mp4,video/quicktime" multiple>
      <div class="hint" id="o-files-hint">تُرفع إلى مخزن المنصة وتظهر مع طلبك للمبدعين.</div>
    </div>
    <div class="notice">طلبك يُنشر للمبدعين، ويقدّم كل واحد منهم عرضه بالسعر والمدة. تختار العرض المناسب، وبعدها فقط يتكوّن الطلب. الدفع خارج المنصة عبر فودافون كاش أو إنستاباي، والمنصة تسجّل الطلب وعمولة 10%.</div>
    <div class="actions"><button class="btn btn-gold" id="o-send">انشر الطلب للمبدعين</button></div>
    <div class="err" id="o-err"></div>
    ${isMine ? `<p class="hint">هذا عملك أنت — يمكنك متابعة الطلب من صفحة الطلبات المخصصة.</p>` : ''}
  `);
  const files = $('#o-files');
  files.onchange = () => { $('#o-files-hint').textContent = files.files.length ? `${files.files.length} ملف جاهز للرفع` : 'لم يُختر ملف'; };
  $('#o-send').onclick = async () => {
    const brand = $('#o-brand').value.trim(), brief = $('#o-brief').value.trim();
    const budget = Number($('#o-budget').value), deadline = $('#o-deadline').value || null;
    const err = $('#o-err');
    if(!brand) return err.textContent = 'اكتب اسم البراند';
    if(brief.length < 10) return err.textContent = 'اشرح احتياجك بشكل أوضح (10 أحرف على الأقل)';
    if(!(budget > 0)) return err.textContent = 'اكتب ميزانية صحيحة';
    err.textContent = '';
    const btn = $('#o-send'); btn.disabled = true; btn.textContent = 'جارٍ النشر...';
    try {
      const attachments = [];
      const list = Array.from(files.files || []).slice(0, 3);
      for(let i = 0; i < list.length; i++){
        const f = list[i];
        if(f.size > 40 * 1024 * 1024) throw new Error('الملف ' + f.name + ' أكبر من 40 ميجا');
        const ext = (f.name.split('.').pop() || 'bin').toLowerCase();
        const path = `${state.session.user.id}/req-${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type || 'application/octet-stream' });
        if(up.error) throw up.error;
        attachments.push(fileUrl(path));
      }
      const { data, error } = await sb.from('ad_requests').insert({
        client_id: state.session.user.id,
        title: brand + ' — إعلان مشابه لـ ' + w.title,
        brief, category: w.category, budget_egp: budget, deadline,
        reference_work_id: w.id, attachments
      }).select().single();
      if(error) throw error;
      closeSheet();
      sheet(`<h2>طلبك اتنشر للمبدعين</h2>
        <p class="sub">المبدعون هيشوفوا طلبك ويبعتوا عروضهم بالسعر والمدة. تختار العرض اللي يناسبك ويتحول لطلب.</p>
        <div class="notice">مفيش دفع داخل المنصة. التحويل بيتم بينك وبين المبدع عبر فودافون كاش أو إنستاباي بعد ما تختار عرضه.</div>
        <div class="actions"><a class="btn btn-gold" href="#/request/${data.id}">متابعة العروض</a></div>`);
    } catch(e){
      console.error(e);
      btn.disabled = false; btn.textContent = 'انشر الطلب للمبدعين';
      err.textContent = 'فشل نشر الطلب: ' + (e.message || 'خطأ غير معروف');
    }
  };
}

/* ---------- custom requests list ---------- */
route('requests', async () => {
  const { data: reqs, error } = await sb.from('ad_requests').select('*').order('created_at', { ascending:false }).limit(60);
  if(error) throw error;
  const pm = await mapByIds('profiles', (reqs||[]).map(r => r.client_id), 'id,display_name');
  const works = await mapByIds('works', (reqs||[]).map(r => r.reference_work_id), 'id,title,poster_path');
  let counts = {};
  if((reqs||[]).length){
    const { data: rs } = await sb.from('ad_request_responses').select('request_id');
    (rs||[]).forEach(r => { counts[r.request_id] = (counts[r.request_id]||0) + 1; });
  }
  $('#app').innerHTML = topbar(meButton()) + `
    <h1 style="margin-bottom:4px">طلبات إعلانات مخصّصة</h1>
    <p class="sub" style="margin-bottom:12px">عميل ينشر احتياجه، والمبدعون يقدّمون عروضهم.</p>
    <div class="actions"><button class="btn btn-gold" id="req-new">اطلب إعلاناً مخصّصاً</button></div>
    ${(reqs||[]).map(r => {
      const w = works[r.reference_work_id];
      return `<a class="row-item" href="#/request/${r.id}" style="display:block">
        <div class="top"><div style="flex:1">
          <div style="font-weight:800;font-size:13.5px">${esc(r.title)}</div>
          <div class="small muted">${esc(pm[r.client_id]?.display_name||'عميل')} · ${esc(r.category||'')} · ${dstr(r.created_at)}</div>
        </div><span class="status ${r.status}">${STATUS_AR[r.status]||r.status}</span></div>
        ${w && w.poster_path ? `<div class="reqref"><img src="${fileUrl(w.poster_path)}"><span>مرجع: ${esc(w.title)}</span></div>` : ''}
        <div class="small" style="margin-top:8px;color:#ded8c9;line-height:1.7">${esc(r.brief).slice(0,120)}</div>
        <div class="row" style="display:flex;justify-content:space-between;margin-top:8px">
          <span class="price">${egp(r.budget_egp)}</span>
          <span class="small muted">${counts[r.id]||0} عرض</span>
        </div></a>`;
    }).join('') || '<div class="empty">لا طلبات مخصّصة بعد.</div>'}`;

  $('#req-new').onclick = () => {
    if(!state.session){ toast('سجّل الدخول أولاً'); go('#/auth'); return; }
    sheet(`<h2>طلب إعلان مخصّص</h2>
      <div class="field"><label>عنوان الطلب</label><input class="input" id="r-title" placeholder="مثال: إعلان افتتاح فرع جديد"></div>
      <div class="field"><label>احتياجك</label><textarea class="textarea" id="r-brief" placeholder="اكتب تفاصيل المشروع والجمهور والمدة المطلوبة"></textarea></div>
      <div class="row2">
        <div class="field"><label>الفئة</label><select class="select" id="r-cat">${CATEGORIES.map(c=>`<option>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>الميزانية (ج.م)</label><input class="input" id="r-budget" type="number" min="0"></div>
      </div>
      <div class="field"><label>آخر موعد</label><input class="input" id="r-deadline" type="date"></div>
      <div class="actions"><button class="btn btn-gold" id="r-send">نشر الطلب</button></div>
      <div class="err" id="r-err"></div>`);
    $('#r-send').onclick = async () => {
      const title = $('#r-title').value.trim(), brief = $('#r-brief').value.trim();
      if(!title) return $('#r-err').textContent = 'اكتب عنواناً';
      if(brief.length < 10) return $('#r-err').textContent = 'اكتب بريفاً أوضح';
      const { data, error } = await sb.from('ad_requests').insert({ client_id:state.session.user.id, title, brief, category:$('#r-cat').value, budget_egp:Number($('#r-budget').value)||0, deadline:$('#r-deadline').value||null }).select().single();
      if(error) return $('#r-err').textContent = error.message;
      closeSheet(); toast('تم نشر الطلب'); go('#/request/' + data.id);
    };
  };
});

/* ---------- request detail: offers + pick one ---------- */
route('request/:id', async ({id}) => {
  const { data: r } = await sb.from('ad_requests').select('*').eq('id', id).maybeSingle();
  if(!r){ $('#app').innerHTML = topbar(meButton()) + '<div class="empty">الطلب غير موجود</div>'; return; }
  const { data: resp } = await sb.from('ad_request_responses').select('*').eq('request_id', id).order('created_at', { ascending:false });
  const refWork = r.reference_work_id ? (await sb.from('works').select('id,title,poster_path,price_egp,delivery_days,creator_id').eq('id', r.reference_work_id).maybeSingle()).data : null;
  const pm = await mapByIds('profiles', [r.client_id, ...(resp||[]).map(x => x.creator_id)], 'id,display_name,avatar_url');
  const isOwner = state.profile && state.profile.id === r.client_id;
  const isCreator = state.profile && state.profile.role === 'creator';
  const mine = (resp||[]).find(x => state.profile && x.creator_id === state.profile.id);
  let myWorks = 0;
  if(isCreator && !mine && r.status === 'open'){
    const { count } = await sb.from('works').select('id', { count:'exact', head:true }).eq('creator_id', state.profile.id).eq('is_active', true);
    myWorks = count || 0;
  }
  const canOffer = isCreator && !mine && r.status === 'open' && myWorks > 0;

  $('#app').innerHTML = topbar(meButton()) + `
    <a class="back" href="#/requests">‹ الطلبات المخصّصة</a>
    <h1 style="margin-bottom:6px">${esc(r.title)}</h1>
    <p class="small muted">${esc(pm[r.client_id]?.display_name||'عميل')} · ${esc(r.category||'')} · ${dstr(r.created_at)} · <span class="status ${r.status}">${STATUS_AR[r.status]||r.status}</span></p>
    ${refWork ? `<a class="refcard" href="#/work/${refWork.id}">
        ${refWork.poster_path ? `<img src="${fileUrl(refWork.poster_path)}">` : ''}
        <div><div class="small muted">العمل المرجعي</div><div style="font-weight:800;font-size:13px">${esc(refWork.title)}</div>
        <div class="small gold">${egp(refWork.price_egp)} · تسليم ${refWork.delivery_days} يوم</div></div></a>` : ''}
    <div class="panel" style="margin-top:12px">
      <div class="small" style="line-height:1.9;color:#ded8c9">${esc(r.brief)}</div>
      <div class="kv"><div><div class="k">الميزانية</div><div class="v gold">${egp(r.budget_egp)}</div></div>
      <div><div class="k">آخر موعد</div><div class="v">${r.deadline?dstr(r.deadline):'—'}</div></div></div>
      ${(r.attachments||[]).length ? `<div class="pill-list">${r.attachments.map(u => `<a class="att" href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`).join('')}</div>` : ''}
    </div>
    ${isCreator && !mine && r.status === 'open' && myWorks === 0 ? `<div class="panel"><div class="small" style="line-height:1.9;color:#ded8c9">لسه مالكش عمل منشور على المنصة. انشر عمل واحد على الأقل، وبعد كده تقدر تقدّم عرضك على طلبات العملاء.</div>
      <div class="actions"><a class="btn btn-gold" href="#/upload">انشر عمل</a></div></div>` : ''}
    ${canOffer ? `<div class="panel"><h2 style="font-size:15px;margin-bottom:10px">قدّم عرضك</h2>
      <div class="field"><label>رسالتك</label><textarea class="textarea" id="x-msg" placeholder="اشرح أسلوبك وما ستقدمه"></textarea></div>
      <div class="field"><label>سعرك (ج.م)</label><input class="input" id="x-price" type="number" min="0"></div>
      <div class="actions"><button class="btn btn-gold" id="x-send">إرسال العرض</button></div>
      <div class="err" id="x-err"></div></div>` : ''}
    <div class="section-title"><h2>العروض</h2><span class="small muted">${(resp||[]).length}</span></div>
    ${(resp||[]).map(x => `<div class="row-item">
      <div class="top"><div style="flex:1;display:flex;gap:8px;align-items:center">
        <span class="wava" style="width:26px;height:26px;font-size:11px">${pm[x.creator_id]?.avatar_url ? `<img src="${esc(pm[x.creator_id].avatar_url)}">` : esc(initials(pm[x.creator_id]?.display_name))}</span>
        <div><a href="#/creator/${x.creator_id}" style="font-weight:800;font-size:13.5px">${esc(pm[x.creator_id]?.display_name||'مبدع')}</a>
        <div class="small muted">${dstr(x.created_at)}</div></div></div>
        <span class="price">${egp(x.price_egp)}</span></div>
      <div class="small" style="margin-top:8px;line-height:1.7;color:#ded8c9">${esc(x.message)}</div>
      ${isOwner && r.status === 'open' && x.status === 'pending' ? `<div class="actions" style="margin:10px 0 0"><button class="btn btn-sm btn-gold" data-accept="${x.id}" data-creator="${x.creator_id}" data-price="${x.price_egp}">اختر هذا العرض</button></div>` : ''}
      ${x.status !== 'pending' ? `<div class="small" style="margin-top:6px"><span class="status ${x.status==='accepted'?'completed':'cancelled'}">${x.status==='accepted'?'مقبول':'مرفوض'}</span></div>` : ''}
    </div>`).join('') || '<div class="empty">لا عروض بعد.</div>'}`;

  if($('#x-send')) $('#x-send').onclick = async () => {
    const msg = $('#x-msg').value.trim();
    if(!msg) return $('#x-err').textContent = 'اكتب رسالة';
    const { error } = await sb.from('ad_request_responses').insert({ request_id:id, creator_id:state.session.user.id, message:msg, price_egp:Number($('#x-price').value)||0 });
    if(error) return $('#x-err').textContent = error.message;
    toast('تم إرسال العرض'); router();
  };

  $$('[data-accept]').forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = 'جارٍ التحويل لطلب...';
    try {
      const creatorId = b.dataset.creator, price = Number(b.dataset.price);
      let workId = (r.reference_work_id && refWork && refWork.creator_id === creatorId) ? r.reference_work_id : null;
      if(!workId){
        const { data: cw } = await sb.from('works').select('id').eq('creator_id', creatorId).eq('is_active', true).order('created_at', { ascending:false }).limit(1);
        workId = cw && cw[0] ? cw[0].id : null;
      }
      if(!workId) throw new Error('هذا المبدع لا يملك عملاً منشوراً بعد، اختر عرضاً آخر أو اطلب منه النشر أولاً');
      const { data: order, error } = await sb.from('orders').insert({
        work_id: workId, client_id: state.session.user.id, brand: r.title,
        brief: r.brief, budget_egp: price, deadline: r.deadline
      }).select().single();
      if(error) throw error;
      await sb.from('ad_request_responses').update({ status:'accepted' }).eq('id', b.dataset.accept);
      const others = (resp||[]).filter(x => x.id !== b.dataset.accept && x.status === 'pending').map(x => x.id);
      for(const oid of others) await sb.from('ad_request_responses').update({ status:'declined' }).eq('id', oid);
      await sb.from('ad_requests').update({ status:'closed' }).eq('id', id);
      toast('تم اختيار العرض وتحويله إلى طلب');
      go('#/orders');
    } catch(e){ console.error(e); b.disabled = false; b.textContent = 'اختر هذا العرض'; toast(e.message || 'تعذّر إنشاء الطلب'); }
  });
});

/* ---------- auth ---------- */
let authMode = 'in';
route('auth', async () => {
  $('#app').innerHTML = topbar('') + `
    <div style="padding:10px 0 6px">
      <h1>${authMode==='in' ? 'تسجيل الدخول' : 'إنشاء حساب'}</h1>
      <p class="sub">AD MARKET — سوق إعلانات الفيديو. حساب واحد يفتح لك الطلب أو النشر.</p>
    </div>
    <div class="panel">
      ${authMode==='up' ? `
        <div class="field"><label>الاسم الظاهر</label><input class="input" id="a-name" placeholder="اسمك أو اسم الاستوديو"></div>
        <div class="field"><label>نوع الحساب</label><select class="select" id="a-role">
          <option value="client">عميل — أطلب إعلانات</option>
          <option value="creator">مبدع — أنشر أعمالي وأستلم طلبات</option></select></div>` : ''}
      <div class="field"><label>البريد الإلكتروني</label><input class="input" id="a-email" type="email" placeholder="you@example.com" autocomplete="email"></div>
      <div class="field"><label>كلمة المرور</label><input class="input" id="a-pass" type="password" placeholder="6 أحرف على الأقل" autocomplete="current-password"></div>
      <div class="actions"><button class="btn btn-gold" id="a-go">${authMode==='in' ? 'دخول' : 'إنشاء الحساب'}</button></div>
      <div class="err" id="a-err"></div>
      <div class="divider"></div>
      <p class="center small muted">${authMode==='in' ? 'ليس لديك حساب؟' : 'لديك حساب بالفعل؟'}
        <a class="link-gold" href="#" id="a-toggle">${authMode==='in' ? 'أنشئ حساباً' : 'سجّل الدخول'}</a></p>
    </div>`;
  $('#a-toggle').onclick = (e) => { e.preventDefault(); authMode = authMode==='in' ? 'up' : 'in'; router(); };
  $('#a-go').onclick = async () => {
    const email = $('#a-email').value.trim(), pass = $('#a-pass').value;
    const err = $('#a-err'); err.textContent = '';
    if(!email || !pass) return err.textContent = 'اكتب البريد وكلمة المرور';
    const b = $('#a-go'); b.disabled = true; b.textContent = 'لحظة...';
    try {
      if(authMode === 'up'){
        const name = $('#a-name').value.trim() || email.split('@')[0];
        const role = $('#a-role').value;
        const { data, error } = await sb.auth.signUp({ email, password: pass, options: { data: { display_name: name, role } } });
        if(error) throw error;
        if(!data.session){
          err.className = 'okmsg';
          err.textContent = 'تم إنشاء الحساب. تحقّق من بريدك لتأكيد الحساب ثم سجّل الدخول.';
          b.disabled = false; b.textContent = 'إنشاء الحساب';
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password: pass });
        if(error) throw error;
      }
      await loadProfile(); await loadSaved();
      toast('أهلاً بك');
      go('#/');
      router();
    } catch(e){
      b.disabled = false; b.textContent = authMode==='in' ? 'دخول' : 'إنشاء الحساب';
      err.className = 'err';
      const m = e.message || '';
      err.textContent = /Invalid login/i.test(m) ? 'البريد أو كلمة المرور غير صحيحة'
        : /already registered/i.test(m) ? 'هذا البريد مسجّل بالفعل، سجّل الدخول'
        : /at least 6/i.test(m) ? 'كلمة المرور قصيرة (6 أحرف على الأقل)'
        : m;
    }
  };
});

/* ---------- profile ---------- */
route('me', async () => {
  if(!state.session){ go('#/auth'); return; }
  const p = state.profile || {};
  const st = (await sb.rpc('creator_stats', { p_creator: state.session.user.id })).data?.[0] || {};
  $('#app').innerHTML = topbar('') + `
    <div class="panel" style="text-align:center">
      <div class="avatar lg" style="margin:0 auto 10px" id="me-avatar">${p.avatar_url ? `<img src="${esc(p.avatar_url)}">` : esc(initials(p.display_name))}</div>
      <div style="font-weight:800;font-size:16px">${esc(p.display_name||'')}</div>
      <div class="small muted">${ROLE_AR[p.role]||''}${p.is_admin?' · إدارة':''} · ${esc(state.session.user.email||'')}</div>
      <div class="actions" style="margin-top:12px">
        ${p.role==='creator' ? `<a class="btn btn-ghost btn-sm" href="#/creator/${p.id}">متجري</a><a class="btn btn-ghost btn-sm" href="#/earnings">أرباحي</a>` : ''}
        <a class="btn btn-ghost btn-sm" href="#/saved">محفوظاتي</a>
      </div>
    </div>
    <div class="panel">
      <h2 style="font-size:15px;margin-bottom:12px">بيانات الحساب</h2>
      <div class="field"><label>الاسم الظاهر</label><input class="input" id="p-name" value="${esc(p.display_name||'')}"></div>
      <div class="field"><label>نبذة</label><textarea class="textarea" id="p-bio" placeholder="عرّف بنفسك وبأسلوبك">${esc(p.bio||'')}</textarea></div>
      <div class="field"><label>نوع الحساب</label><select class="select" id="p-role">
        <option value="client" ${p.role==='client'?'selected':''}>عميل — أطلب إعلانات</option>
        <option value="creator" ${p.role==='creator'?'selected':''}>مبدع — أنشر أعمالي</option></select></div>
      <div class="field"><label>صورة الحساب</label><input class="input" type="file" id="p-avatar" accept="image/*">
        <div class="hint" id="p-avatar-hint">صورة مربعة أفضل. تُرفع إلى مخزن المنصة.</div></div>
      <div class="actions"><button class="btn btn-gold" id="p-save">حفظ</button></div>
      <div class="err" id="p-err"></div>
    </div>
    ${p.role==='creator' ? `<div class="kpi-grid">
      <div class="kpi"><div class="lbl">أعمالي</div><div class="val">${nf.format(st.works_count||0)}</div></div>
      <div class="kpi"><div class="lbl">مبيعاتي</div><div class="val">${nf.format(st.sales_count||0)}</div></div></div>
      <div class="actions"><a class="btn btn-gold" href="#/upload">رفع عمل جديد</a></div>` : ''}
    <div class="actions" style="margin-top:18px"><button class="btn btn-danger" id="p-out">تسجيل الخروج</button></div>`;

  let avatarPath = null;
  $('#p-avatar').onchange = async (e) => {
    const f = e.target.files[0]; if(!f) return;
    const path = `${state.session.user.id}/avatar-${crypto.randomUUID()}.${(f.name.split('.').pop()||'jpg')}`;
    $('#p-avatar-hint').textContent = 'جارٍ الرفع...';
    const up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type });
    if(up.error){ $('#p-avatar-hint').textContent = 'فشل الرفع: ' + up.error.message; return; }
    avatarPath = path;
    $('#p-avatar-hint').textContent = 'تم الرفع — اضغط حفظ';
    $('#me-avatar').innerHTML = `<img src="${fileUrl(path)}">`;
  };
  $('#p-save').onclick = async () => {
    const b = $('#p-save'); b.disabled = true;
    const patch = { display_name: $('#p-name').value.trim(), bio: $('#p-bio').value.trim(), role: $('#p-role').value };
    if(avatarPath) patch.avatar_url = fileUrl(avatarPath);
    const { error } = await sb.from('profiles').update(patch).eq('id', state.session.user.id);
    b.disabled = false;
    if(error) return $('#p-err').textContent = error.message;
    await loadProfile(); toast('تم الحفظ'); router();
  };
  $('#p-out').onclick = async () => { await sb.auth.signOut(); state.profile = null; state.session = null; go('#/'); router(); };
});
