/* ====== PIANO: caricato da un file JSON nel formato "dieta-plan" (vedi docs/formato-piano.md) ======
   Dentro l'app ogni opzione resta un array [nome, quantità, unità, acquisti?] e ogni componente {t, label, opts, ...} */
import * as CERCA from'./cerca.js';
import * as MARCA from'./marca.js';
import{initMisure}from'./misure.js';
import{initReport}from'./resoconto.js';
import{loadActivePlan,loadPrefs,isExample,planErrors,readPlans,writePlans,newPlanId,writePrefs,readLocalPrefs,clearPrefs,today,bootDone,planAt,periods,setStart,calOf}from'./store.js';
const {st:PLANS,rec:PLAN_REC}=await loadActivePlan(), {prefs:PREFS,local:PREFS_LOCAL}=await loadPrefs();
const PLAN=PLAN_REC.plan;
const fromJSON=o=>{const a=[o.name,o.qty,o.unit];if(o.buy)a.push(o.buy.map(b=>b.cat?[b.name,b.qty,b.unit,b.cat]:[b.name,b.qty,b.unit]));return a;};
const buildDays=P=>P.days.map(d=>({k:String(d.key),n:d.name,idea:d.idea||'',meals:Object.fromEntries(Object.entries(d.meals).map(([mk,cs])=>[mk,cs.map(({type,label,options,...x})=>({t:type,label,opts:options.map(fromJSON),...x}))]))}));
const DAYS=buildDays(PLAN);
/* pasti: quelli del piano in uso, più eventuali pasti che esistono solo nei piani in archivio */
const MEALS=PLAN.meals.map(m=>[m.key,m.name,m.icon]);
PLANS.list.forEach(r=>((r.plan||{}).meals||[]).forEach(m=>{if(!MEALS.some(x=>x[0]===m.key))MEALS.push([m.key,m.name,m.icon]);}));
const SHOP_CAT={verdure:'Frutta e verdura',frutta:'Frutta e verdura',fruttaoleosa:'Frutta e verdura',insalatone:'Carne e salumi',bosco:'Frutta e verdura',patate:'Frutta e verdura',minestra:'Frutta e verdura',
 carne:'Carne e salumi',salume:'Carne e salumi',pesce:'Pesce',pescecons:'Pesce',latte:'Latte, yogurt e uova',yogurt:'Latte, yogurt e uova',yogurtpro:'Latte, yogurt e uova',uova:'Latte, yogurt e uova',
 formaggio:'Formaggi e tofu',tofu:'Formaggi e tofu',pane:'Pane e prodotti da forno',piadina:'Pane e prodotti da forno',crackers:'Pane e prodotti da forno',
 cerealicol:'Colazione e dolci',creme:'Colazione e dolci',marmellata:'Colazione e dolci',primo:'Pasta, riso e legumi',legumi:'Pasta, riso e legumi',piattounico:'Pasta, riso e legumi',
 condimento:'Condimenti',bevanda:'Colazione e dolci',
 piselli:'Surgelati',fruttasecca:'Frutta secca',snack:'Snack e dolci',dolce:'Snack e dolci',olio:'Condimenti',soia:'Condimenti'};
const CAT_ORDER=['Frutta e verdura','Carne e salumi','Pesce','Latte, yogurt e uova','Formaggi e tofu','Pane e prodotti da forno','Colazione e dolci','Pasta, riso e legumi','Surgelati','Frutta secca','Snack e dolci','Condimenti','Altro'];
const CAT_ICON={'Frutta e verdura':'🥬','Carne e salumi':'🥩','Pesce':'🐟','Latte, yogurt e uova':'🥛','Formaggi e tofu':'🧀','Pane e prodotti da forno':'🥖','Colazione e dolci':'🍯','Pasta, riso e legumi':'🍝','Surgelati':'❄️','Frutta secca':'🌰','Snack e dolci':'🍫','Condimenti':'🫒','Altro':'🛒'};
/* ====== STATO (salvato nel browser) ====== */
const LS='dietaApp.v1';
const S=Object.assign({picks:{},shopDays:[],checked:{},hidden:{},custom:[],tab:'piano',day:null,diary:{},customFoods:[],brandFoods:[],conv:null,swap:{},dplan:{},ui:{},shopLog:{}},JSON.parse(localStorage.getItem(LS)||'{}'));
const save=()=>{if(window.dietaFrozen)return;localStorage.setItem(LS,JSON.stringify(S));window.dispatchEvent(new Event('dieta:changed'));};
S.dplanned=S.dplanned||{};
S.pantry=S.pantry||{};S.shopSel=S.shopSel||{};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const unitFmt=(q,u)=>{if(!u)return'';if(u==='g')return`${q} g`;if(u==='pz')return q===1?'1 pz':`${q} pz`;
 if(u==='cucchiaini')return q===1?'1 cucchiaino':`${q} cucchiaini`;if(u==='vasetto')return q===1?'1 vasetto':`${q} vasetti`;if(u==='porzione')return q===1?'1 porzione':`${q} porzioni`;return`${q} ${u}`;};
const optDetail=(c,o)=>{if(c.detail)return c.detail;if(c.odet&&c.odet[o[0]])return c.odet[o[0]];if(o[3]&&!(o[3].length===1&&o[3][0][0]===o[0]))return o[3].map(b=>`${b[0]} ${unitFmt(b[1],b[2])}`).join(' + ');return unitFmt(o[1],o[2]);};
const pkey=(d,m,i)=>`${d}|${m}|${i}`;
const isSel=v=>v!=null&&v!=='';
const todayIdx=()=>(new Date().getDay()+6)%7;
S.shopDays=S.shopDays.filter(k=>DAYS.some(d=>d.k===k));
if(!S.shopDays.length)S.shopDays=DAYS.filter(d=>d.k!=='').map(d=>d.k);
Object.keys(S.swap).forEach(k=>{if(!DAYS.some(d=>d.k===k)||!DAYS.some(d=>d.k===S.swap[k]))S.swap={};});
Object.keys(S.dplan).forEach(iso=>{if(!DAYS.some(d=>d.k===S.dplan[iso]))delete S.dplan[iso];});

/* ====== PIANO ====== */
function renderDays(){const t=todayIso(), ws=wkIsos(S.day), f=x=>dateOf(x).toLocaleDateString('it-IT',{day:'numeric',month:'short'});
 $('#wkLbl').textContent=ws[0]===wkStart(t)?'Questa settimana':ws[0]===wkStart(addDays(t,7))?'Settimana prossima':ws[0]===wkStart(addDays(t,-7))?'Settimana scorsa':`${f(ws[0])} – ${f(ws[6])}`;
 $('#goToday').hidden=S.day===t;
 $('#days').innerHTML=ws.map(iso=>{const wd=wdOf(iso),pk=dPlanK(iso),reg=iso<=t&&dLog(iso).some(e=>!e.x);return`<button class="chip ${S.day===iso?'on':''}${iso===t?' td':''}${iso>t?' fut':''}" data-day="${iso}"><span class="wd">${esc(wd.n.slice(0,3))}</span><b class="dn">${dateOf(iso).getDate()}</b>${pk!==wd.k?`<small>⇄ ${esc(dayOf(iso).n.slice(0,3))}</small>`:''}${iso===t?'<i class="dot"></i>':reg?'<i class="dot reg"></i>':''}</button>`;}).join('');
}
/* ====== CALORIE (kcal per 100 g, oppure [kcal, unità] per pezzo/porzione). Valori medi indicativi ====== */
const KCAL={
'Latte parzialmente scremato di vacca':46,'Pane bianco':275,'Pane integrale':243,'Crema di nocciole e cacao':540,'Burro di arachidi cremoso':588,'Crema di anacardi':590,'Crema di mandorle':615,
'Frutta fresca di stagione':[70,'porzione'],'Misto di verdure cotte':[50,'porzione'],'Misto di verdure crude':[40,'porzione'],'Misto di verdure cotte (per minestra)':25,
'Olio extra vergine di oliva':[45,'cucchiaini'],'Olio di oliva':[45,'cucchiaini'],'Snack di parmigiano':392,'Crackers integrali':410,'Triangolini di mais':480,
'Ceci secchi':334,'Fagioli secchi':291,'Lenticchie secche':291,'Misto legumi secchi':305,'Uova di gallina':[75,'pz'],
'Noci secche':689,'Mandorle':603,'Nocciole':655,'Noci pecan':691,'Pinoli':595,
'Cavallo':133,'Coscia di pollo':120,'Coscia di tacchino':115,'Hamburger di manzo':200,'Hamburger di pollo':150,'Maiale magro':140,'Manzo magro':130,'Petto di pollo':100,'Petto di tacchino':107,'Vitello magro':92,
'Calamari':68,'Cozze':84,'Dentice':101,'Gamberi':71,'Merluzzo o Nasello':71,'Orata':121,'Palombo':80,'Pesce San Pietro':81,'Pesce spada':109,'Platessa':83,'Polpo':57,'Salmone fresco':185,'Sarago':100,'Sardine':129,'Seppie':72,'Sgombro':170,'Sogliola':83,'Spigola':82,'Tonno fresco':159,'Trota':86,'Vongole':72,
'Salmone affumicato':147,'Tonno al naturale':103,
'Amaranto':371,'Couscous':360,'Gnocchi di patate':150,'Grano saraceno':343,'Orzo':319,'Pasta di mais':360,'Pasta di semola':353,'Pasta integrale':324,'Polenta':362,'Quinoa':368,'Riso':332,'Riso integrale':337,'Riso selvatico':357,'Farro':335,
'Feta':250,'Feta o Brie':285,'Fiocchi di formaggio magro':100,'Formaggio cremoso light':150,'Galbanino':290,'Gorgonzola':324,'Mozzarella light':[200,'pz'],'Parmigiano':392,'Primosale':260,'Provolone':374,'Ricotta di vacca':146,'Robiola':300,'Scamorza':334,'Taleggio':315,
'Bresaola':151,'Fesa di pollo arrosto':100,'Fesa di tacchino arrosto':110,'Prosciutto cotto':215,'Prosciutto crudo magro':160,'Speck':303,
'Biscotti integrali':440,'Biscotti secchi':416,'Farro soffiato':370,'Fette biscottate':410,'Fette biscottate integrali':400,"Fiocchi d'avena":368,'Fiocchi di farro':340,'Fiocchi di mais':375,'Muesli':365,'Orzo soffiato':365,'Riso soffiato':380,
'Yogurt greco da latte scremato (150 g)':[86,'vasetto'],'Barretta proteica Enervit (40 g)':[150,'pz'],'Pancarrè':270,'Sottilette':[55,'pz'],'Piadina':300,'Tofu fresco':130,
'Yogurt da bere proteico':[170,'pz'],'Yogurt proteico Danone':56,'Ricotta di vacca (30 g)':146,'Marmellata':[22,'cucchiaini'],'Marmellata a ridotto tenore di zucchero':[14,'cucchiaini'],'Miele':[21,'cucchiaini'],
'Cioccolato fondente':515,'Patate':85,'Patate dolci':86,'Mirtilli':45,'Lamponi':40,'More':40,'Piselli surgelati':70,'Salsa di soia':60
};
/* pochi alimenti che la banca dati BDA non ha (tutti gli altri fuori piano vengono da data/alimenti.json) */
const EXTRA={
'Pane e cereali':{'Fregola sarda':360,'Malloreddus (gnocchetti sardi)':350},
'Verdura':{'Funghi champignon':22},
'Condimenti':{'Hummus di ceci':200,'Ketchup':112}
};
const kTab=()=>Object.assign({},KCAL,...Object.values(EXTRA),Object.fromEntries((S.brandFoods||[]).map(f=>[f.n,f.k])),Object.fromEntries((S.customFoods||[]).map(f=>[f.n,f.k])));
/* prodotti di marca salvati (Open Food Facts) per nome */
const brandOf=n=>(S.brandFoods||[]).find(f=>f.n===n);
function kcalOf(n,q,u,buy){
 if(buy)return buy.reduce((a,b)=>{const k=kcalOf(b[0],b[1],b[2]);return a==null||k==null?null:a+k;},0);
 const e=kGet(n);if(e==null)return null;
 if(typeof e==='number')return u==='g'||u==='ml'?q*e/100:null;/* per 100 g o 100 ml */
 return u===e[1]?q*e[0]:null;
}
const kFmt=k=>k==null?'':`${Math.round(k)} kcal`;

/* ====== BANCA DATI ALIMENTI (BDA IEO, oltre 1.100 alimenti, caricata a parte) e ricerca tollerante ====== */
let BDA=null,bix=null,fix=null,fixKey='';const BDAM=new Map();
fetch('data/alimenti.json').then(r=>r.json()).then(d=>{BDA=d.alimenti.map(r=>({n:r[0],k:r[1],p:r[2],g:r[3],c:r[4],f:r[5],cat:d.categorie[r[6]],u:r[7]||'g',alias:r[8]||'',src:'bda'}));
 BDA.forEach(e=>BDAM.set(e.n,e));if(S.tab==='calorie')renderCalorie();}).catch(e=>console.warn('Banca dati alimenti non caricata',e));
/* kcal di un nome esatto: piano, aggiunte e tuoi alimenti, poi banca dati */
function kGet(n){const e=kTab()[n];if(e!=null)return e;const b=BDAM.get(n);return b?b.k:null;}
const bdaIx=()=>bix||(BDA?bix=CERCA.index(BDA):[]);
function foodIx(){const cf=S.customFoods||[],bf=S.brandFoods||[],key=(BDA?BDA.length:0)+'|'+cf.map(f=>f.n+':'+f.k).join(',')+'|'+bf.map(f=>f.code+':'+f.n).join(',');if(fix&&key===fixKey)return fix;fixKey=key;
 const own=new Set(cf.map(f=>f.n)),ex=new Set(Object.values(EXTRA).flatMap(Object.keys)),tab=kTab(),br=new Map(bf.map(f=>[f.n,f]));
 fix=CERCA.index([...Object.entries(tab).map(([n,k])=>own.has(n)?{n,k,u:'g',src:'tuo',pri:2}:br.has(n)?{...br.get(n),alias:br.get(n).b,src:'marca',pri:1}:{n,k,u:'g',src:ex.has(n)?'extra':'piano',pri:ex.has(n)?0.5:1.5}),...(BDA||[]).filter(b=>tab[b.n]==null)]);return fix;}
/* salva un prodotto di Open Food Facts tra i tuoi (una volta sola per codice a barre) e ne restituisce il nome usato nell'app */
function saveBrand(e){const bf=S.brandFoods=S.brandFoods||[];const old=bf.find(f=>e.code&&f.code===e.code);if(old)return old.n;
 let n=e.n;if(kTab()[n]!=null||BDAM.has(n))n=`${n} · ${e.code.slice(-4)}`;
 bf.push({n,nm:e.nm,b:e.b,k:e.k,p:e.p,g:e.g,c:e.c,f:e.f,u:e.u,code:e.code});save();renderFoodList();return n;}
/* prodotti di marca trovati online, senza quelli già nell'app (banca dati IEO, piano, tuoi, già salvati) */
function offClean(list){const gen=[...(BDA||[]),...Object.entries(kTab()).map(([n,k])=>({n,k}))],codes=new Set((S.brandFoods||[]).map(f=>f.code));return MARCA.dedupe(list,gen,codes);}
const offMsg=e=>!navigator.onLine?'Senza connessione non posso cercare i prodotti di marca.':e&&e.busy?'Open Food Facts è molto occupato in questo momento: riprova tra un minuto.':'Non sono riuscito a cercare i prodotti di marca, riprova tra poco.';
const foodSearch=(q,l)=>CERCA.search(foodIx(),q,l), foodBest=q=>CERCA.best(foodIx(),q);
const nFmt=x=>String(x).replace('.',',');
const macros=e=>e.p==null?'':`proteine ${nFmt(e.p)} · grassi ${nFmt(e.g??'–')} · carboidrati ${nFmt(e.c??'–')}${e.f!=null?' · fibra '+nFmt(e.f):''} g`;
const perE=e=>Array.isArray(e.k)?`${e.k[0]} kcal / ${unitFmt(1,e.k[1])}`:`${e.k} kcal / 100 ${e.u==='ml'?'ml':'g'}`;

/* ====== ALTERNATIVE FISSE AI PASTI (preferenze: breakfastExtras; meal = pasto, se manca è la colazione), con quantità a parità di kcal medie ====== */
const XTRA=PREFS.breakfastExtras||[];
XTRA.forEach(x=>{if(x.kcal100!=null)KCAL[x.name]=x.kcal100;});
/* kcal scritte nel piano (facoltative): valgono più della tabella interna; quelle dei piani non in uso non cambiano quelle del piano in uso */
const planKcal=(P,over)=>P.days.forEach(d=>Object.values(d.meals).forEach(cs=>cs.forEach(c=>c.options.forEach(o=>{if(!over&&KCAL[o.name]!=null)return;if(o.kcal100!=null)KCAL[o.name]=o.kcal100;else if(o.kcalUnit!=null)KCAL[o.name]=[o.kcalUnit,o.unit];}))));
planKcal(PLAN,true);
const optK=o=>kcalOf(o[0],o[1],o[2],o[3]);
const avgK=c=>{const ks=c.opts.map(optK).filter(k=>k!=null);return ks.reduce((a,b)=>a+b,0)/ks.length;};
const round=(x,s)=>Math.max(s,Math.round(x/s)*s);
/* tipo "effettivo" di un'opzione (serve alle ricette quando scegli un'alternativa fissa al posto di altro) */
const XT={},XALL=[];
function addXtra(days,xtra){
 days.forEach(d=>{
  xtra.forEach(x=>{const col=d.meals[x.meal||'col']||[];
   if(x.skipIfMealHas&&col.some(c=>c.t===x.skipIfMealHas))return;
   const c=x.addTo.map(t=>col.find(c=>c.t===t)).find(Boolean), per100=typeof KCAL[x.name]==='number'?KCAL[x.name]:null;
   if(!c||!per100)return;
   const q=round(avgK(c)/per100*100,x.round||5);
   if(c.detail){c.odet=Object.fromEntries(c.opts.map(o=>[o[0],c.detail]));c.detail=null;}
   const u=x.kcalBase==='ml'?'ml':'g';c.opts.push([x.name,q,u,[[x.name,q,u,x.cat||'Altro']]]);c.label+=x.labelSuffix||'';
  });
 });
 xtra.forEach(x=>{XALL.push(x);if(x.recipeType&&!XT[x.name])XT[x.name]=x.recipeType;});
}
addXtra(DAYS,XTRA);
const xShort=n=>(XALL.find(x=>x.name===n)||{}).short||n;
const effT=(c,o)=>XT[o[0]]&&c.t!==XT[o[0]]?XT[o[0]]:c.t;

/* ====== PIANO IN VIGORE PER DATA (calendario dei piani) ======
   Ogni data usa il piano iniziato per ultimo entro quel giorno, con le preferenze che quel piano aveva l'ultima volta */
const shopP=P=>({FIX:(P.shopping||{}).fixed||{},ROT:(P.shopping||{}).rotate||{}});
const CTX={[PLAN_REC.id]:{id:PLAN_REC.id,rec:PLAN_REC,plan:PLAN,DAYS,XTRA,...shopP(PREFS)}};
function ctxOf(id){if(CTX[id])return CTX[id];const rec=PLANS.list.find(r=>r.id===id);if(!rec)return CTX[PLAN_REC.id];
 const pr=(rec.state&&rec.state.prefs)||PREFS, xtra=pr.breakfastExtras||[], days=buildDays(rec.plan);
 xtra.forEach(x=>{if(x.kcal100!=null&&KCAL[x.name]==null)KCAL[x.name]=x.kcal100;});planKcal(rec.plan,false);addXtra(days,xtra);
 return CTX[id]={id,rec,plan:rec.plan,DAYS:days,XTRA:xtra,...shopP(pr)};}
const _pAt={};
const planIdAt=iso=>_pAt[iso]||(_pAt[iso]=planAt(PLANS,iso));
const ctxAt=iso=>ctxOf(planIdAt(iso));
const PERIODS=periods(PLANS);
const periodAt=iso=>{let p=null;PERIODS.forEach(e=>{if(e.from<=iso)p=e;});return p||PERIODS[0]||null;};

/* ====== DATE ====== */
const isoOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dateOf=s=>{const [y,m,dd]=s.split('-').map(Number);return new Date(y,m-1,dd);};
const cap=s=>s.replace(/(^|\s)(\S)/g,(m,a,b)=>a+b.toUpperCase());
const longDate=d=>cap(d.toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
const dayIdxOf=d=>(d.getDay()+6)%7;
/* ====== PIANO SEGUITO: S.dplan = {data: giorno del piano}; S.swap (versioni precedenti, per giorno della settimana) viene convertito qui sotto ====== */
const planK=k=>S.swap[k]||k;
const wdOf=iso=>ctxAt(iso).DAYS[dayIdxOf(dateOf(iso))];
const dPlanK=iso=>S.dplan[iso]||planK(wdOf(iso).k);
const dPlan=()=>dayOf(diaryDate);
const del=k=>(k==='dom'?'della ':'del ')+(DAYS.find(x=>x.k===k)||{n:k}).n.toLowerCase();
/* ====== GIORNI PER DATA: le scelte valgono per una data precisa (chiave "AAAA-MM-GG|pasto|n"); il piano è la settimana tipo ====== */
const todayIso=()=>isoOf(new Date());
const addDays=(iso,n)=>{const t=dateOf(iso);t.setDate(t.getDate()+n);return isoOf(t);};
const wkStart=iso=>addDays(iso,-dayIdxOf(dateOf(iso)));
const wkIsos=iso=>{const s=wkStart(iso);return[0,1,2,3,4,5,6].map(i=>addDays(s,i));};
const dayOf=iso=>{const D=ctxAt(iso).DAYS;return D.find(x=>x.k===dPlanK(iso))||D[dayIdxOf(dateOf(iso))];};
const isIso=k=>/^\d{4}-\d\d-\d\d$/.test(k);
/* versioni precedenti: scelte e scambi per giorno della settimana -> valgono per questa settimana e la prossima */
{const ws=wkStart(todayIso()), dates=[...Array(14)].map((_,i)=>addDays(ws,i));
 if(Object.keys(S.swap).length)dates.forEach(iso=>{const pk=planK(wdOf(iso).k);if(!S.dplan[iso]&&pk!==wdOf(iso).k)S.dplan[iso]=pk;});
 Object.keys(S.picks).forEach(k=>{const [dk,mk,i]=k.split('|');if(isIso(dk))return;dates.forEach(iso=>{if(dPlanK(iso)===dk&&!isSel(S.picks[pkey(iso,mk,i)]))S.picks[pkey(iso,mk,i)]=S.picks[k];});delete S.picks[k];});
 S.swap={};
 /* scelte non valide o di giorni passati da più di 3 settimane */
 const old=addDays(todayIso(),-21);
 Object.keys(S.picks).forEach(k=>{const [iso,mk,i]=k.split('|'),d=isIso(iso)&&iso>=old&&dayOf(iso),c=d&&d.meals[mk]&&d.meals[mk][+i];if(!c||!(+S.picks[k]<c.opts.length))delete S.picks[k];});}
/* il diario non si riempie più da solo: tolgo i pasti messi in automatico e le vecchie voci "tolte" */
if(S.autoDay){const a=S.autoDay;if(S.diary[a])S.diary[a]=S.diary[a].filter(e=>!e.pl);delete S.autoDay;}
Object.keys(S.diary).forEach(iso=>{S.diary[iso]=(S.diary[iso]||[]).filter(e=>!e.x);if(!S.diary[iso].length)delete S.diary[iso];});
S.day=todayIso();
const swapOpts=(sel,own,iso)=>ctxAt(iso).DAYS.map(d=>`<option value="${esc(d.k)}" ${d.k===sel?'selected':''}>${esc(d.n)}${d.k===own?' (il suo)':''}</option>`).join('');

/* ====== PIANO (tutti gli alimenti visibili, si spunta quello scelto) ====== */
const compK=(c,sel)=>{const ks=(sel!=null&&sel!==''&&c.opts[+sel]?[c.opts[+sel]]:c.opts).map(optK).filter(k=>k!=null);return ks.length?[Math.min(...ks),Math.max(...ks)]:[0,0];};
const rFmt=([a,b])=>Math.round(a)===Math.round(b)?`${Math.round(a)} kcal`:`${Math.round(a)}–${Math.round(b)} kcal`;
/* ====== PASTO LIBERO: stima delle kcal con piatti tipici (valori medi per porzione da pizzeria, fast food o ristorante) ======
   S.freeSel["data|pasto"] = [{n, k}] = cosa pensi di mangiare; se non scegli niente vale FREE_DEF */
const FREE_MENU=[
 ['🍕 Pizze',[['Pizza margherita',800],['Pizza patate e salsiccia',1000],['Pizza canadese (würstel e patatine)',1050],['Pizza diavola',900],['Pizza capricciosa',950],['Pizza quattro formaggi',1000],['Calzone',1000],['Pizza al taglio (2 tranci)',600]]],
 ['🍔 Panini e fast food',[['Panino hamburger + patatine',950],['Hamburger doppio',750],['Patatine fritte (porzione media)',350],['Kebab',800],['Piadina crudo e squacquerone',650],['Hot dog',400],['Fritto misto (antipasto)',500]]],
 ['🍝 Ristorante',[['Sushi (circa 20 pezzi)',900],['Poke bowl',650],['Pasta alla carbonara',750],['Lasagne',650],['Risotto',600],['Bistecca con contorno',800],['Fritto misto di pesce',700],['Pane e coperto',200]]],
 ['🥤 Bevande',[['Coca Cola Zero (33 cl)',1],['Coca Cola (33 cl)',140],['Birra media (40 cl)',170],['Birra piccola (20 cl)',85],['Calice di vino',100],['Spritz',160],['Succo di frutta',120]]],
 ['🍰 Dolci',[['Tiramisù',350],['Gelato (2 gusti)',250],['Panna cotta',300],['Cheesecake',400],['Torta al cioccolato',400]]]];
const FREE_DEF={n:'Pasto libero (stima: pizza e bibita zero)',k:1000};
S.freeSel=S.freeSel||{};
const fkey=(iso,mk)=>iso+'|'+mk;
const freeSel=(iso,mk)=>S.freeSel[fkey(iso,mk)]||[];
/* kcal del pasto libero: quelle segnate nel diario, altrimenti la tua scelta, altrimenti la stima */
function freeK(iso,mk){const l=dLog(iso).filter(e=>e.m===mk&&!e.skip);if(l.length)return l.reduce((a,e)=>a+(+e.k||0),0);if(l.length===0&&dLog(iso).some(e=>e.m===mk&&e.skip))return 0;
 const sel=freeSel(iso,mk);return sel.length?sel.reduce((a,x)=>a+(+x.k||0),0):FREE_DEF.k;}
function freeRow(iso,mk,fut){const sel=freeSel(iso,mk),eaten=dLog(iso).some(e=>e.m===mk&&!e.skip),tot=sel.reduce((a,x)=>a+(+x.k||0),0),has=new Set((eaten?dLog(iso).filter(e=>e.m===mk&&!e.skip):sel).map(x=>x.n));
 return`<div class="row free" data-fiso="${iso}" data-fmk="${mk}"><p>Pasto libero, goditelo 🙂 ${eaten?'Nel diario c\'è quello che hai segnato qui sotto: tocca un piatto del menu per aggiungerlo o toglierlo.':!fut&&!sel.length?'Tocca qui sotto quello che hai mangiato: entra subito nel diario e nel totale della giornata.':sel.length?`Previsto: <b>≈ ${Math.round(tot)} kcal</b>.`:`Per il conto della giornata conto <b>≈ ${FREE_DEF.k} kcal</b> (una pizza e una bibita zero): scegli qui sotto cosa pensi di mangiare.`}</p>
  ${sel.length?`<ul class="log fsel">${sel.map((x,i)=>`<li><span>${esc(x.n)}</span><b>${Math.round(x.k)} kcal</b><button class="x" data-fdel="${i}" aria-label="Togli">×</button></li>`).join('')}</ul>`:''}
  <details class="fmenu"${sel.length||eaten?'':' open'}><summary>🍽️ Scegli dal menu</summary>${FREE_MENU.map(([g,l])=>`<div class="fg"><small>${g}</small><div class="alts">${l.map(([n,k])=>`<button class="pill${has.has(n)?' on':''}" data-fadd="${esc(n)}" data-fk="${k}">${esc(n)}<small>${k}</small></button>`).join('')}</div></div>`).join('')}
   <div class="dadd fown"><input data-fn placeholder="Altro piatto (es. Tagliata al ristorante)" autocomplete="off"><input type="number" inputmode="decimal" min="0" step="any" data-fkc placeholder="kcal"><button class="btn sm" data-fown>+</button></div><small class="hint">Se non sai le kcal di un piatto del ristorante, scrivi il nome: se lo trovo nella banca dati le metto io (per 100 g ne conto 300 g).</small></details>
  ${fut||eaten?'':`<button class="btn ${sel.length?'':'line '}sm" data-freg>✓ ${sel.length?'L\'ho mangiato: segna nel diario':'Segna nel diario la stima'}</button>`}</div>`;}
function dayRange(d,iso){let t=[0,0];MEALS.forEach(([mk])=>(d.meals[mk]||[]).forEach((c,i)=>{if(c.free){const k=freeK(iso,mk);t[0]+=k;t[1]+=k;return;}const k=compK(c,S.picks[pkey(iso,mk,i)]);t[0]+=k[0];t[1]+=k[1];}));return t;}
const CKS='<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>';
function renderPlan(){
 const iso=S.day, wd=wdOf(iso), d=dayOf(iso), AP=autoPicks(iso), t=todayIso(), fut=iso>t, past=iso<t;
 $('#dayTitle').textContent=`${wd.n} ${dateOf(iso).toLocaleDateString('it-IT',{day:'numeric',month:'long'})}`+(iso===t?' · oggi':iso===addDays(t,-1)?' · ieri':iso===addDays(t,1)?' · domani':'');
 $('#daySwap').innerHTML=swapOpts(d.k,wd.k,iso);perNote('#dayPer',iso);$('#daySwap').classList.toggle('alt',d.k!==wd.k);
 $('#dayIdea').innerHTML=d.idea?`<span>💡 Idee della nutrizionista:</span> ${esc(d.idea)}`:'';
 $('#dayIdea').hidden=!d.idea;
 const hasFree=MEALS.some(([mk])=>(d.meals[mk]||[]).some(c=>c.free)&&!freeSel(iso,mk).length&&!dLog(iso).some(e=>e.m===mk));
 const dr=dayRange(d,iso), log=dLog(iso), got=Math.round(log.reduce((s,x)=>s+(+x.k||0),0)), mid=(dr[0]+dr[1])/2, pct=mid?Math.min(100,Math.round(got/mid*100)):0;
 $('#dayKcal').innerHTML=`<b>≈ ${rFmt(dr)}</b><small>previste${hasFree?', con il pasto libero stimato':''}</small>`;
 const rg=$('#dayRing');rg.dataset.wgo=iso;rg.style.setProperty('--p',fut?0:pct);rg.innerHTML=`<i>${fut||!got?'<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/></svg>':pct+'%'}</i>`;
 $('#dayDiary').textContent=fut?(got?`Fuori piano: ${got} kcal`:'Giorno futuro: le scelte servono per la spesa'):got?`Nel diario: ${got} kcal`:log.some(e=>e.skip)?'Nel diario: pasti saltati':'Diario: niente segnato';
 $('#planLead').textContent=fut?'Giorno futuro: tocca un alimento per sceglierlo, o un\'alternativa sotto per cambiarlo. Il cerchio tratteggiato è il suggerito, quello che usano ricetta e spesa finché non scegli.':'Spunta gli alimenti che hai mangiato: tocca quello sopra, oppure un\'alternativa se hai mangiato quella. Toccalo di nuovo per toglierlo. Quello che non spunti non entra nel diario.';
 $('#meals').innerHTML=MEALS.map(([mk,mn,ic])=>{
  const comps=d.meals[mk]||[];
  if(!comps.length)return'';
  const free=comps[0].free;let mK=[0,0],sK=0;const nAlt=comps.filter(c=>!c.free&&c.opts.length>1).length,nIt=comps.filter(c=>!c.free).length;
  const rows=comps.map((c,i)=>{
   if(c.free)return freeRow(iso,mk,fut);
   /* oggi e giorni passati: la spunta = l'hai mangiato (voce nel diario); giorni futuri: la spunta = scelto per la spesa */
   const key=pkey(iso,mk,i), sel=S.picks[key], ate=fut?null:log.find(e=>e.pl===`${mk}|${i}`&&!e.skip), sug=isSel(sel)?-1:(AP[key]??-1);
   let sh=ate?(ate.j!=null?+ate.j:pickOf(key,c,AP)):(isSel(sel)?+sel:sug);if(sh>=0&&!c.opts[sh])sh=sug>=0&&c.opts[sug]?sug:0; /* voce del diario segnata con un altro piano */
   const ck=compK(c,ate?sh:sel);mK[0]+=ck[0];mK[1]+=ck[1];
   if(fut){const jj=c.opts.length===1?0:sh;if(jj>=0&&c.opts[jj])sK+=optK(c.opts[jj])||0;}else if(ate)sK+=+ate.k||0;
   const tip=on=>fut?'':` title="${on?'Mangiato: tocca per toglierlo dal diario':'Tocca se l\'hai mangiato'}"`;
   const inner=(o,tag)=>{const k=optK(o);return`<span class="on1">${esc(o[0])}${tag||''}</span><span class="od">${esc(optDetail(c,o))}${k!=null?` · ${Math.round(k)}`:''}</span>`;};
   if(c.opts.length===1){const o=c.opts[0],nt=c.note?`<small>${esc(c.note)}</small>`:'';
    return`<div class="row" title="${esc(c.label)}">${fut?`<div class="opt main fixed fx"><i class="ck"></i>${inner(o,nt)}</div>`:`<button class="opt main fixed ${ate?'on':''}" data-pick="${key}" data-j="0" aria-pressed="${!!ate}"${tip(ate)}><i class="ck">${ate?CKS:''}</i>${inner(o,nt)}</button>`}</div>`;}
   const on=fut?String(sel)===String(sh):!!ate;
   const main=sh>=0&&c.opts[sh]?`<button class="opt main ${on?'on':''}${sh===sug&&!on?' sug':''}" ${fut&&sh===sug?'title="Suggerito: è quello che trovi nella lista della spesa. Toccalo per confermarlo."':tip(on)} data-pick="${key}" data-j="${sh}" aria-pressed="${on}"><i class="ck">${on?CKS:''}</i>${inner(c.opts[sh],c.list?` <em class="tag">${esc(c.list)}</em>`:'')}</button>`:'';
   return`<div class="row" title="${esc(c.label)}">${main}<div class="alts">${c.opts.map((o,j)=>{if(j===sh)return'';const k=optK(o);return`<button class="pill" data-pick="${key}" data-j="${j}" aria-pressed="false" title="${fut?'':'L\'ho mangiato al posto di quello sopra · '}${esc(optDetail(c,o))}${k!=null?` · ${Math.round(k)} kcal`:''}">${esc(o[0])}${k!=null?`<small>${Math.round(k)}</small>`:''}</button>`;}).join('')}</div></div>`;
  }).join('');
  /* totale del pasto con quello che hai scelto o spuntato, più gli alimenti segnati a mano (fuori piano) */
  const xE=log.filter(e=>e.m===mk&&!e.pl&&!e.skip),xK=xE.reduce((a,e)=>a+(+e.k||0),0),oK=xE.filter(e=>e.off).reduce((a,e)=>a+(+e.k||0),0),skp=log.some(e=>e.m===mk&&e.skip);
  const tot=!skp&&(sK||xK)?`<small class="mtot">${fut?'Con le tue scelte':'Mangiato'}: <b>${Math.round(sK+xK)} kcal</b>${oK?` (${Math.round(oK)} fuori piano)`:''}</small>`:'';
  return`<article class="meal ${free?'is-free':''}"><header><div><h3><span>${esc(ic||'')}</span>${esc(mn)}</h3>${free?'':`<small class="mk">${rFmt(mK)} · ${nAlt?'scegli 1 per voce':nIt===1?'1 alimento':nIt+' alimenti'}</small>`}${tot}</div>${free?'':`<button class="btn ghost sm" data-recipe="${mk}">✨ Ricetta</button>`}</header>${rows}${mealLog(iso,mk,free,log,fut)}</article>`;
 }).join('');
}

/* piede del pasto nel Piano: stato nel diario, alimenti fuori piano */
function mealLog(iso,mk,free,log,fut){
 const ents=log.map((e,i)=>({...e,i})).filter(e=>e.m===mk&&!e.pl&&!e.skip), eat=log.filter(e=>e.m===mk&&e.pl&&!e.skip), pk=eat.reduce((a,e)=>a+(+e.k||0),0), skip=log.some(e=>e.m===mk&&e.skip), nr=(dayOf(iso).meals[mk]||[]).filter(c=>!c.free).length;
 const head=fut?'':free?(ents.length?`<span class="ok">✓ Nel diario · ${Math.round(ents.reduce((a,e)=>a+(+e.k||0),0))} kcal</span><button class="btn line sm" data-mclr="${mk}">Togli tutto</button>`:''):skip?`<span class="sk">Pasto saltato: non conta nel diario</span><button class="btn line sm" data-mclr="${mk}">Annulla</button>`
  :eat.length?`<span class="ok">✓ ${eat.length} di ${nr} nel diario · ${Math.round(pk)} kcal</span>${eat.length<nr?`<button class="btn line sm" data-mplan="${mk}">Spunta tutto</button>`:''}<button class="btn line sm" data-mclr="${mk}">Togli tutto</button>`
  :`<span class="no">${ents.length?'Segnato a mano':'Niente spuntato'}</span><button class="btn line sm" data-mplan="${mk}">✓ Tutto il pasto</button><button class="btn line sm" data-mskip="${mk}">Saltato</button>`;
 return`<div class="mlog">${head?`<div class="mst">${head}</div>`:''}
  ${ents.length?`<ul class="log">${ents.map(e=>`<li><span>${esc(e.n)}${e.off?' <em class="tag off">fuori piano</em>':''}</span><b>${e.u?esc(unitFmt(+e.q,e.u))+' · ':''}${Math.round(e.k||0)} kcal</b><button class="x" data-ldel="${e.i}" aria-label="Elimina">×</button></li>`).join('')}</ul>`:''}
  <details class="off"><summary>＋ Alimento fuori piano</summary><div class="dadd" data-meal="${mk}" data-iso="${iso}"><input data-on data-sug placeholder="Nome (es. Pizza margherita)" autocomplete="off"><input type="number" inputmode="decimal" min="0" step="any" data-oq placeholder="g"><input type="number" inputmode="decimal" min="0" step="any" data-ok placeholder="kcal"><button class="btn sm" data-oadd="${mk}">+</button></div><small class="hint" data-oh>${OH0}</small><button class="lnk" data-oscan>📷 Leggi il codice a barre</button></details></div>`;
}
/* ====== DIARIO COLLEGATO AL PIANO ======
   Nel diario gli alimenti del piano hanno pl:"pasto|n" (rigenerati quando cambi scelta), skip:1 = pasto saltato.
   Ogni alimento entra solo se lo spunti tu (oggi o giorni passati); i giorni futuri mai. j = alternativa mangiata. */
const dLog=iso=>S.diary[iso]||[];
const mealState=(iso,mk)=>{const l=dLog(iso).filter(e=>e.m===mk);return l.some(e=>e.skip)?'skip':l.some(e=>e.pl)?'plan':'none';};
function planEntries(iso,mk){const d=dayOf(iso),ap=autoPicks(iso),l=dLog(iso);
 return(d.meals[mk]||[]).map((c,ci)=>{if(c.free)return null;const j=pickOf(pkey(iso,mk,ci),c,ap),pl=`${mk}|${ci}`;
  return Object.assign(planEntry(d,mk,ci,j),{pl,j});}).filter(Boolean);}
/* on: true = come da piano, 'skip' = saltato, false = niente */
function regMeal(iso,mk,on){const d=dayOf(iso),ap=autoPicks(iso);
 if(on===true)(d.meals[mk]||[]).forEach((c,ci)=>{const key=pkey(iso,mk,ci);if(!c.free&&c.opts.length>1&&!isSel(S.picks[key]))S.picks[key]=String(pickOf(key,c,ap));});
 const add=on===true?planEntries(iso,mk):on==='skip'?[{m:mk,skip:1,n:'Pasto saltato',k:0}]:[];
 const l=dLog(iso).filter(e=>e.m!==mk||!(e.pl||e.skip)).concat(add);
 if(l.length)S.diary[iso]=l;else delete S.diary[iso];snapDay(iso);}
function setDayPlan(iso,k){const had=dLog(iso).some(e=>e.pl);
 if(k===wdOf(iso).k)delete S.dplan[iso];else S.dplan[iso]=k;
 Object.keys(S.picks).forEach(x=>{if(x.startsWith(iso+'|'))delete S.picks[x];});
 const l=dLog(iso).filter(e=>!e.pl);if(l.length)S.diary[iso]=l;else delete S.diary[iso];
 snapDay(iso);if(had)toast('Ho tolto le spunte di questo giorno: segna di nuovo quello che hai mangiato');}
const rerender=()=>{renderDays();renderPlan();if(!$('#diario').hidden)renderDiary();};

/* ====== DIARIO ====== */
const OH0='Scrivi il nome e la quantità: le kcal si calcolano da sole dalla banca dati (oltre 1.100 alimenti) o dai prodotti di marca. Se non lo trova, scrivile tu.';
let diaryDate=isoOf(new Date());
const foodNames=()=>Object.keys(kTab()).sort((a,b)=>a.localeCompare(b,'it'));
function renderFoodList(){$('#foodList').innerHTML=foodNames().map(n=>`<option value="${esc(n)}">`).join('');}
function unitOfFood(n){const e=kGet(n),bf=brandOf(n);return Array.isArray(e)?e[1]:bf?bf.u||'g':kTab()[n]==null&&BDAM.has(n)?BDAM.get(n).u:'g';}
function renderDiary(){
 const dt=dateOf(diaryDate), d=dPlan(), log=S.diary[diaryDate]||[];
 $('#dDate').value=diaryDate;
 $('#dSwap').innerHTML=swapOpts(d.k,wdOf(diaryDate).k,diaryDate);perNote('#dPer',diaryDate);$('#dFut').hidden=diaryDate<=todayIso();$('#dSwap').classList.toggle('alt',d.k!==wdOf(diaryDate).k);
 $('#dTitle').textContent=longDate(dt)+(diaryDate===isoOf(new Date())?' · oggi':'');
 const tot=log.reduce((a,e)=>a+(+e.k||0),0), plan=dayRange(d,diaryDate);
 $('#dTot').innerHTML=`<b>${Math.round(tot)} kcal</b> mangiate · piano ${del(d.k)} ≈ ${rFmt(plan)}`;
 $('#dBar').style.width=`${Math.min(100,tot/(plan[1]||1)*100)}%`;
 const sp=S.dplanned[diaryDate],cid=ctxAt(diaryDate).id;$('#dOld').hidden=!(sp&&sp.plan!==cid);
 if(sp&&sp.plan!==cid)$('#dOld').innerHTML=`Questo giorno è stato registrato con il piano <b>${esc(planTitle(sp.plan))}</b> (previste ≈ ${Math.round(sp.t)} kcal${sp.free?' con il pasto libero':''}). Gli alimenti segnati restano quelli; i menu qui sotto sono del piano in vigore quel giorno.`;
 $('#dMeals').innerHTML=MEALS.map(([mk,mn,ic])=>{
  const comps=d.meals[mk]||[], free=comps[0]&&comps[0].free;
  const ents=log.map((e,i)=>({...e,i})).filter(e=>e.m===mk&&!e.x), mt=ents.reduce((a,e)=>a+(+e.k||0),0);
  const groups=comps.map((c,ci)=>c.free?'':`<optgroup label="${esc(c.label)}">${c.opts.map((o,j)=>`<option value="${ci}:${j}">${esc(o[0])} · ${esc(optDetail(c,o))}</option>`).join('')}</optgroup>`).join('');
  return`<article class="meal ${free?'is-free':''}"><header><div><h3><span>${esc(ic||'')}</span>${esc(mn)}</h3><small class="mk">${ents.some(e=>e.skip)?'pasto saltato':ents.length?Math.round(mt)+' kcal':free?'pasto libero':comps.length?'nessun alimento segnato':'non previsto dal piano'}</small></div>${groups&&mealState(diaryDate,mk)==='none'?`<button class="btn ghost sm" data-asplan="${mk}">✓ Come da piano</button>`:''}</header>
   ${ents.length?`<ul class="log">${ents.map(e=>`<li><span>${esc(e.n)}${e.off?' <em class="tag off">fuori piano</em>':e.pl?' <em class="tag">dal piano</em>':''}</span><b>${e.skip?'':`${e.u?esc(unitFmt(+e.q,e.u))+' · ':''}${Math.round(e.k||0)} kcal`}</b><button class="x" data-del="${e.i}" aria-label="${e.skip?'Annulla':'Elimina'}">×</button></li>`).join('')}</ul>`:''}
   ${groups?`<div class="dadd" data-meal="${mk}"><select data-dsel><option value="">Alimento del piano…</option>${groups}</select><input type="number" inputmode="decimal" min="0" step="any" data-dq placeholder="q.tà"><span class="u" data-du></span><button class="btn sm" data-dadd="${mk}">+</button></div>`:''}
   <details class="off"><summary>＋ Alimento fuori piano</summary><div class="dadd" data-meal="${mk}"><input data-on data-sug placeholder="Nome (es. Pizza margherita)" autocomplete="off"><input type="number" inputmode="decimal" min="0" step="any" data-oq placeholder="g"><input type="number" inputmode="decimal" min="0" step="any" data-ok placeholder="kcal"><button class="btn sm" data-oadd="${mk}">+</button></div><small class="hint" data-oh>${OH0}</small><button class="lnk" data-oscan>📷 Leggi il codice a barre</button></details></article>`;
 }).join('');
 const days=Object.keys(S.diary).filter(k=>k<=todayIso()&&S.diary[k].some(e=>!e.x)).sort().reverse().slice(0,14);
 $('#dHist').innerHTML=days.length?days.map(k=>`<button class="chip ${k===diaryDate?'on':''}" data-dgo="${k}">${dateOf(k).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'})} · ${Math.round(S.diary[k].reduce((a,e)=>a+(+e.k||0),0))}</button>`).join(''):'<span class="hint">Ancora nessun giorno registrato.</span>';
}
function diaryAdd(e,iso=diaryDate){(S.diary[iso]=S.diary[iso]||[]).push(e);snapDay(iso);save();rerender();}
/* il diario conserva cosa hai mangiato (nome, quantità, kcal) e le kcal previste quel giorno con il piano di allora:
   così cambiare piano non cambia il passato */
function snapDay(iso){const o=S.dplanned[iso],id=ctxAt(iso).id;if(o&&o.plan!==id&&S.diary[iso]&&S.diary[iso].length)return;if(S.diary[iso]&&S.diary[iso].length)S.dplanned[iso]=Object.assign(dayPlanned(iso),{plan:id,day:dPlanK(iso)});else delete S.dplanned[iso];}
const plannedOf=iso=>{const x=S.dplanned[iso];return x&&x.plan!==ctxAt(iso).id?x:dayPlanned(iso);};
/* avviso nel Piano e nel Diario quando la data usa un piano diverso da quello di oggi */
const fshort=x=>dateOf(x).toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'});
const perRange=p=>p?(p.to===p.from?`il ${fshort(p.from)}`:p.to?`dal ${fshort(p.from)} al ${fshort(p.to)}`:`dal ${fshort(p.from)}`):'';
function perNote(sel,iso){const el=$(sel);if(!el)return;const c=ctxAt(iso),on=c.id!==PLAN_REC.id;el.hidden=!on;if(!on)return;const p=periodAt(iso);
 el.innerHTML=`📋 Piano di questo giorno: <b>${esc(nameOf(c.rec))}</b> · ${perRange(p)}${p&&p.from>todayIso()?' · partirà da solo':''}`;}
/* nome mostrato: «Piano alimentare» + mese e anno di emissione (inizio di validità del piano, altrimenti il suo primo giorno in calendario) */
const MESI=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
function nameOf(r){if(!r)return'';if(isExample(r))return r.title;
 const c=(PLANS.cal||[]).filter(e=>e.plan===r.id).map(e=>e.from).sort()[0], d=(r.plan&&r.plan.validFrom)||c||r.from||r.added;
 return /^\d{4}-\d\d/.test(d||'')?`Piano alimentare ${MESI[+d.slice(5,7)-1]} ${d.slice(0,4)}`:r.title;}
const planTitle=id=>{const r=PLANS.list.find(x=>x.id===id);return r?nameOf(r):'un piano eliminato';};
function planEntry(d,mk,ci,j,q){const c=d.meals[mk][ci],o=c.opts[j],base=optK(o);q=q==null||q===''?o[1]:+q;return{m:mk,n:o[0],q,u:o[2],k:base==null?0:base*q/o[1]};}

/* ====== CALORIE E CONVERSIONI ====== */
function planFoods(){
 const m=new Map();
 DAYS.forEach(d=>MEALS.forEach(([mk])=>(d.meals[mk]||[]).forEach(c=>{if(c.free)return;c.opts.forEach(o=>{
  (o[3]||[[o[0],o[1],o[2]]]).forEach(b=>{
   const n=b[0];if(kGet(n)==null)return;const e=m.get(n)||{n,qs:new Set(),u:b[2],cat:b[3]||SHOP_CAT[c.t]||'Altro'};e.qs.add(b[1]);m.set(n,e);});
 });})));
 return[...m.values()].sort((a,b)=>CAT_ORDER.indexOf(a.cat)-CAT_ORDER.indexOf(b.cat)||a.n.localeCompare(b.n,'it'));
}
const per=n=>{const e=kGet(n);return e==null?'':Array.isArray(e)?`${e[0]} kcal / ${unitFmt(1,e[1])}`:`${e} kcal / 100 ${unitOfFood(n)==='ml'?'ml':'g'}`;};
const qRange=e=>{const a=[...e.qs].sort((x,y)=>x-y);return a.length>1?`${a[0]}–${a.at(-1)}`:`${a[0]}`;};
function renderConvFrom(){
 const fq=($('#cFromQ').value||'').trim(), all=planFoods(), fz=!!fq&&!all.some(f=>CERCA.matches(f.n,fq)), pf=fq?all.filter(f=>CERCA.matches(f.n,fq,fz)):all;
 $('#cFromN').textContent=fq?(pf.length?`${pf.length} di ${all.length}`:'nessuno'):'';
 if(!pf.length){$('#cFrom').innerHTML='<option value="">Nessun alimento del piano con questo nome</option>';return;}
 $('#cFrom').innerHTML=CAT_ORDER.map(cat=>{const its=pf.filter(f=>f.cat===cat);return its.length?`<optgroup label="${esc(cat)}">${its.map(f=>`<option value="${esc(f.n)}" data-q="${Math.max(...f.qs)}">${esc(f.n)}</option>`).join('')}</optgroup>`:'';}).join('');
 const keep=S.conv&&S.conv.from&&pf.some(f=>f.n===S.conv.from);if(keep)$('#cFrom').value=S.conv.from;
 $('#cQ').value=keep&&S.conv.q?S.conv.q:($('#cFrom').selectedOptions[0]||{dataset:{q:100}}).dataset.q;
 $('#cTo').value=S.conv&&S.conv.to||'';
}
function convert(){
 if(!$('#cFrom').value){$('#cRes').innerHTML='';return;}
 const from=$('#cFrom').value, q=+$('#cQ').value, to=$('#cTo').value.trim(), tab=kTab();
 S.conv={from,q,to};save();
 const u=unitOfFood(from);$('#cU').textContent=u==='g'?'g':unitFmt(2,u).replace(/^2 /,'');
 const k=kcalOf(from,q,u);
 let html=k==null?'':`<p><b>${esc(unitFmt(q,u))}</b> di ${esc(lc(from))} = <b>${Math.round(k)} kcal</b></p>`;
 if(to&&k!=null){let tn=to,e=kGet(to),m=null;if(e==null&&to.length>=3){m=foodBest(to);if(m){tn=m.n;e=kGet(tn);}}
  if(e==null)html+=`<p class="hint">"${esc(to)}" non l'ho trovato nella banca dati: se è un prodotto di marca, aggiungilo qui sotto con le kcal dell'etichetta.</p>`;
  else if(!e)html+=`<p class="hint">${esc(tn)} non ha calorie.</p>`;
  else{const amt=Array.isArray(e)?k/e[0]:k/e*100, uu=Array.isArray(e)?e[1]:unitOfFood(tn)==='ml'?'ml':'g';
   html+=`<p class="big">≈ <b>${esc(uu==='ml'?Math.round(amt)+' ml':unitFmt(Array.isArray(e)?Math.round(amt*10)/10:Math.round(amt),uu))}</b> di ${esc(lc(tn))}</p><p class="hint">stesse calorie (${per(tn)})${m?' · trovato cercando "'+esc(to)+'"':''}</p>`;}
 }
 const pf=planFoods(), me=pf.find(f=>f.n===from);
 if(me&&k){const alt=pf.filter(f=>f.cat===me.cat&&f.n!==from&&!Array.isArray(tab[f.n])).slice(0,40);
  if(alt.length)html+=`<h5>Equivalenti nella stessa categoria</h5><ul class="eq">${alt.map(f=>`<li><span>${esc(f.n)}</span><b>${Math.round(k/tab[f.n]*100)} g</b></li>`).join('')}</ul>`;}
 $('#cRes').innerHTML=html;
}
function renderKTable(){
 const q=($('#kSearch').value||'').trim(), allN=()=>planFoods().map(f=>f.n).concat(...Object.values(EXTRA).map(Object.keys),(S.customFoods||[]).map(f=>f.n));
 /* errori di battitura solo se niente corrisponde scritto giusto */
 const fz=!!q&&!allN().some(n=>CERCA.matches(n,q))&&!CERCA.search(bdaIx(),q,1).some(e=>e.score>=6.5), full=q?CERCA.fullFor([...bdaIx(),...CERCA.index(allN().map(n=>({n})))],q):null, hit=n=>!q||CERCA.matches(n,q,fz,full);
 const pf=planFoods().filter(f=>hit(f.n));
 let html=CAT_ORDER.map(cat=>{const its=pf.filter(f=>f.cat===cat);return its.length?`<section class="cat"><h4>${CAT_ICON[cat]} ${cat}</h4>${its.map(f=>{const k=kcalOf(f.n,Math.max(...f.qs),f.u);return`<div class="krow"><span>${esc(f.n)}<small>in dieta: ${esc(qRange(f))} ${f.u==='g'?'g':esc(unitFmt(Math.max(...f.qs),f.u).replace(/^\S+ /,''))}${f.qs.size===1&&k!=null?` = ${Math.round(k)} kcal`:''}</small></span><b>${per(f.n)}</b></div>`;}).join('')}</section>`:'';}).join('');
 const ex=Object.entries(EXTRA).map(([cat,o])=>{const its=Object.keys(o).filter(hit);return its.length?`<section class="cat"><h4>➕ ${cat} <span class="hint">· fuori piano</span></h4>${its.map(n=>`<div class="krow"><span>${esc(n)}</span><b>${per(n)}</b></div>`).join('')}</section>`:'';}).join('');
 const cu=(S.customFoods||[]).map((f,i)=>({...f,i})).filter(f=>hit(f.n));
 const cuh=cu.length?`<section class="cat"><h4>⭐ I tuoi alimenti</h4>${cu.map(f=>`<div class="krow"><span>${esc(f.n)}</span><b>${f.k} kcal / 100 g</b><button class="x" data-cfdel="${f.i}" aria-label="Elimina">×</button></div>`).join('')}</section>`:'';
 const bfl=(S.brandFoods||[]).map((f,i)=>({...f,i})).filter(f=>!q||CERCA.matches(f.n+' '+(f.b||''),q,fz,full));
 const bfh=bfl.length?`<section class="cat"><h4>🏷️ I tuoi prodotti di marca</h4>${bfl.map(f=>`<div class="krow"><span>${esc(f.n)}<small>${esc(macros(f))}</small></span><b>${esc(perE(f))}</b><button class="x" data-bfdel="${f.i}" aria-label="Togli dai tuoi prodotti">×</button></div>`).join('')}</section>`:'';
 const bd=q?CERCA.search(bdaIx(),q,40):[];
 const bdh=bd.length?`<section class="cat"><h4>📚 Banca dati alimenti <span class="hint">· ${bd.length===40?'i 40 più simili':bd.length+(bd.length===1?' risultato':' risultati')}</span></h4>${bd.map(e=>`<div class="krow"><span>${esc(e.n)}<small>${esc(macros(e))}</small></span><b>${esc(perE(e))}</b></div>`).join('')}</section>`:'';
 const tip=!q&&BDA?`<p class="hint ktip">Cerca qui sopra per vedere anche gli oltre ${BDA.length>=1000?Math.floor(BDA.length/100)*100:BDA.length} alimenti della banca dati, con proteine, grassi e carboidrati.</p>`:'';
 const offh=q.length>=3?'<section class="cat" id="kOff"><h4>🏷️ Prodotti di marca <span class="hint">· Open Food Facts</span></h4><p class="hint">Cerco tra i prodotti di marca…</p></section>':'';
 $('#kTable').innerHTML=(cuh+bfh+html+ex+bdh)||offh?cuh+bfh+html+ex+bdh+offh+tip:'<p class="empty">Nessun alimento trovato.</p>';
 kOffLoad(q);
}
/* prodotti di marca nella tabella: cerco quando hai smesso di scrivere (il servizio accetta poche ricerche al minuto) */
let kOffT=null,kOffR=[];
function kOffLoad(q){clearTimeout(kOffT);if(q.length<3)return;
 kOffT=setTimeout(()=>MARCA.search(q).then(r=>{if(($('#kSearch').value||'').trim()!==q)return;kOffR=offClean(r).slice(0,30);kOffShow();},e=>{const x=$('#kOff');if(x&&($('#kSearch').value||'').trim()===q)$('p',x).textContent=offMsg(e);}),700);}
function kOffShow(){const x=$('#kOff');if(!x)return;
 x.innerHTML=`<h4>🏷️ Prodotti di marca <span class="hint">· Open Food Facts${kOffR.length?' · '+kOffR.length+(kOffR.length===1?' risultato':' risultati'):''}</span></h4>`+(kOffR.length?kOffR.map((e,j)=>`<div class="krow"><span>${esc(e.n)}<small>${esc(macros(e))}</small></span><b>${esc(perE(e))}</b><button class="btn line sm" data-offsave="${j}" aria-label="Salva tra i tuoi prodotti">＋</button></div>`).join('')+'<p class="hint">Con ＋ lo salvi tra i tuoi prodotti: poi lo trovi nel diario, nel convertitore e anche offline. I dati sono inseriti dagli utenti di Open Food Facts: se l\'etichetta dice altro, vale l\'etichetta.</p>':'<p class="hint">Nessun prodotto di marca diverso da quelli già in elenco.</p>');}
function renderCalorie(){renderWeek();renderFoodList();renderConvFrom();convert();renderKTable();}

/* ====== RICETTE ====== */
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const pick=(a,r)=>a[Math.floor(r()*a.length)];
const lc=s=>s.charAt(0).toLowerCase()+s.slice(1);
const COOK={'Amaranto':'Sciacqualo e cuocilo in acqua (2,5 volte il suo volume) per circa 20 minuti','Couscous':'Mettilo in una ciotola, coprilo con acqua bollente salata (stesso peso), copri e lascia riposare 5 minuti; sgranalo con una forchetta',
 'Gnocchi di patate':'Cuocili in acqua salata bollente e scolali appena salgono a galla (2-3 minuti)','Grano saraceno':'Tostalo 1 minuto in padella asciutta, poi cuocilo in acqua salata per 15-20 minuti',
 'Orzo':"Sciacqualo e cuocilo in acqua salata per 25-30 minuti (se perlato)",'Pasta di mais':'Cuocila in abbondante acqua salata per il tempo indicato (circa 9-10 minuti), senza scuocerla','Pasta di semola':'Cuocila in abbondante acqua salata al dente (circa 10 minuti)',
 'Pasta integrale':'Cuocila in abbondante acqua salata al dente (circa 11 minuti)','Polenta':"Porta a bollore l'acqua salata (circa 4 volte il peso), versa la farina a pioggia mescolando e cuoci 8-10 minuti se istantanea",
 'Quinoa':'Sciacquala bene sotto acqua corrente e cuocila in acqua (il doppio del volume) per 12-15 minuti','Riso':'Cuocilo in acqua salata per 15-18 minuti (o tostalo e cuocilo come risotto)','Riso integrale':'Cuocilo in acqua salata per 35-40 minuti',
 'Riso selvatico':'Cuocilo in acqua salata per 40-45 minuti','Farro':'Sciacqualo e cuocilo in acqua salata per 25-30 minuti (perlato)'};
const LEGCOOK={'Ceci secchi':'Metti i ceci in ammollo per 12 ore, poi cuocili in acqua non salata per 1,5-2 ore (o 25 minuti in pentola a pressione)','Fagioli secchi':'Metti i fagioli in ammollo per 8-12 ore, poi cuocili per circa 1-1,5 ore (o 20 minuti in pentola a pressione)',
 'Lenticchie secche':'Sciacqua le lenticchie e cuocile senza ammollo per 25-30 minuti','Misto legumi secchi':'Metti il misto in ammollo per 12 ore e cuocilo per circa 1 ora'};
const FISH_KIND=n=>/Cozze|Vongole/.test(n)?'bivalvi':/Polpo/.test(n)?'polpo':/Calamari|Seppie/.test(n)?'molluschi':/Gamberi/.test(n)?'gamberi':'pesce';
/* ====== MOTORE RICETTE: metodo di cottura x stile aromatico x preparazione della base ====== */
const STYLES=[
 {t:'alla mediterranea',a:'origano, basilico e qualche pomodorino preso dalla porzione di verdure'},
 {t:'alle erbe aromatiche',a:'rosmarino, timo e salvia tritati finemente'},
 {t:'al limone e pepe nero',a:'scorza e succo di limone con pepe nero macinato al momento'},
 {t:'alla paprika affumicata',a:'paprika affumicata e un pizzico di aglio in polvere'},
 {t:'al curry leggero',a:'curry, curcuma e un pizzico di zenzero'},
 {t:'alla sarda',a:'zafferano, semi di finocchio (o finocchietto selvatico) e aglio'},
 {t:"all'aceto balsamico",a:'un filo di aceto balsamico e rosmarino'},
 {t:'con aglio e peperoncino',a:'aglio a fettine sottili e peperoncino'},
 {t:'alla menta',a:'menta fresca spezzettata e scorza di limone'},
 {t:'allo zenzero',a:'zenzero fresco grattugiato e aglio'},
 {t:'al cumino',a:'cumino, coriandolo in polvere e un pizzico di pepe'},
 {t:'alla gremolada',a:'prezzemolo, aglio e scorza di limone tritati insieme'}
];
const T=(t,s)=>({t,s});
const isBurger=n=>/Hamburger/.test(n);
const shortMeat=n=>lc(n.replace(/^(Hamburger|Petto|Coscia) di /,'').replace(' magro',''));
const S_BIV=p=>`Lascia ${lc(p.n)} in acqua fredda per 30 minuti per eliminare la sabbia; scarta quelli rotti o aperti.`;
const S_POL=`Cuoci il polpo in acqua bollente per 40-50 minuti (deve essere tenero) e lascialo intiepidire nella sua acqua.`;
const S_GAM=`Sguscia i gamberi ed elimina il filo nero.`;
const FISH_M={
 pesce:[
  (p,a)=>T(`${p.n} al cartoccio`,[`Accendi il forno a 190 °C.`,`Disponi ${lc(p.n)} su un foglio di carta forno con fettine di limone e ${a}.`,`Chiudi bene il cartoccio e cuoci 15-20 minuti (20-25 se il pesce è intero).`]),
  (p,a)=>T(`${p.n} in padella`,[`Scalda una padella antiaderente con uno spicchio d'aglio in camicia.`,`Adagia ${lc(p.n)} (in filetti o a tranci), sala poco e cuoci coperto 8-12 minuti, girandolo a metà.`,`A fuoco spento insaporisci con ${a}.`]),
  (p,a)=>T(`${p.n} in crosta di erbe`,[`Accendi il forno a 200 °C.`,`Trita finemente del prezzemolo con ${a}.`,`Copri la parte superiore di ${lc(p.n)} con il trito e cuoci su carta forno 12-18 minuti.`]),
  (p,a)=>T(`${p.n} al vapore`,[`Cuoci ${lc(p.n)} nel cestello per la cottura a vapore per 10-15 minuti, finché si sfalda facilmente.`,`Condisci subito con ${a}.`]),
  (p,a)=>T(`${p.n} alla griglia`,[`Marina ${lc(p.n)} per 10 minuti con succo di limone e ${a}.`,`Cuoci su una griglia o piastra ben calda 3-5 minuti per lato, senza muoverlo troppo.`]),
  (p,a)=>T(`${p.n} in guazzetto`,[`In una padella fai appassire uno spicchio d'aglio con qualche pomodorino tagliato e mezzo bicchiere d'acqua.`,`Adagia ${lc(p.n)}, copri e cuoci a fuoco medio 10-12 minuti.`,`Completa con ${a}.`]),
  (p,a)=>T(`Spiedini di ${lc(p.n)}`,[`Taglia ${lc(p.n)} a cubotti e infilzali su spiedini alternandoli con pezzi di verdura.`,`Condisci con ${a}.`,`Cuoci in forno a 200 °C per 12-15 minuti o sulla piastra 2-3 minuti per lato.`]),
  (p,a)=>T(`${p.n} al forno in teglia`,[`Accendi il forno a 180 °C.`,`Metti ${lc(p.n)} in una teglia con un dito d'acqua, fettine di limone e ${a}.`,`Cuoci 18-22 minuti, bagnandolo a metà con il fondo di cottura.`])],
 bivalvi:[
  (p,a)=>T(`${p.n} alla marinara`,[S_BIV(p),`In una padella ampia scalda uno spicchio d'aglio con qualche pomodorino, aggiungi ${lc(p.n)}, copri e cuoci a fuoco vivace 4-5 minuti finché si aprono.`,`Completa con ${a}.`]),
  (p,a)=>T(`Impepata di ${lc(p.n)}`,[S_BIV(p),`Mettili in una pentola calda con abbondante pepe nero, copri e cuoci 4-5 minuti finché si aprono.`,`Servi con il loro liquido filtrato, spicchi di limone e ${a}.`]),
  (p,a)=>T(`${p.n} al vapore`,[S_BIV(p),`Cuocili coperti in pentola con un dito d'acqua e una fetta di limone per 4-5 minuti.`,`Sgusciane metà e condisci con ${a}.`]),
  (p,a)=>T(`${p.n} in guazzetto di pomodorini`,[S_BIV(p),`Prepara un guazzetto con pomodorini tagliati, aglio e mezzo bicchiere d'acqua (5 minuti).`,`Aggiungi ${lc(p.n)}, copri, cuoci finché si aprono e completa con ${a}.`])],
 polpo:[
  (p,a)=>T(`Insalata tiepida di polpo`,[S_POL,`Taglialo a pezzi e condiscilo con limone e ${a}.`]),
  (p,a)=>T(`Polpo alla griglia`,[S_POL,`Separa i tentacoli e falli abbrustolire su una griglia molto calda 3-4 minuti per lato.`,`Condisci con ${a}.`]),
  (p,a)=>T(`Polpo in umido`,[`Metti il polpo pulito in una pentola con pomodorini, aglio e ${a}, senza aggiungere acqua.`,`Copri e cuoci a fuoco basso 45-50 minuti: il polpo rilascerà il suo liquido.`]),
  (p,a)=>T(`Polpo alla piastra`,[S_POL,`Taglialo a pezzi e scottalo in padella antiaderente rovente 3-4 minuti finché è croccante.`,`Completa con ${a}.`])],
 molluschi:[
  (p,a)=>T(`${p.n} in umido`,[`Pulisci e taglia ${lc(p.n)} ad anelli o a listarelle.`,`Rosola uno spicchio d'aglio, aggiungi pomodorini tagliati e ${lc(p.n)} e cuoci coperto 15-20 minuti a fuoco medio.`,`Profuma con ${a}.`]),
  (p,a)=>T(`${p.n} alla griglia`,[`Pulisci ${lc(p.n)} lasciandoli interi e incidili leggermente.`,`Cuocili sulla piastra rovente 2-3 minuti per lato (oltre diventano gommosi).`,`Condisci con ${a}.`]),
  (p,a)=>T(`${p.n} saltati in padella`,[`Taglia ${lc(p.n)} ad anelli o a listarelle sottili.`,`Saltali in padella antiaderente a fuoco vivace 3-4 minuti con uno spicchio d'aglio.`,`Completa con ${a}.`]),
  (p,a)=>T(`${p.n} al forno`,[`Accendi il forno a 200 °C.`,`Disponi ${lc(p.n)} a pezzi in una teglia con carta forno e ${a}.`,`Cuoci 12-15 minuti.`])],
 gamberi:[
  (p,a)=>T(`Gamberi saltati in padella`,[S_GAM,`Saltali in padella antiaderente 2-3 minuti con uno spicchio d'aglio.`,`Spegni con succo di limone e completa con ${a}.`]),
  (p,a)=>T(`Spiedini di gamberi`,[S_GAM,`Infilzali su spiedini e condiscili con ${a}.`,`Cuocili sulla piastra calda 1-2 minuti per lato.`]),
  (p,a)=>T(`Gamberi al vapore`,[S_GAM,`Cuocili a vapore 3-4 minuti.`,`Condisci con ${a}.`]),
  (p,a)=>T(`Gamberi al forno`,[`Accendi il forno a 200 °C.`,S_GAM,`Disponili su carta forno con ${a} e cuoci 6-8 minuti.`]),
  (p,a)=>T(`Gamberi in guazzetto`,[S_GAM,`Prepara un guazzetto con pomodorini, aglio e mezzo bicchiere d'acqua (5 minuti).`,`Aggiungi i gamberi, cuoci 3 minuti e completa con ${a}.`])]
};
const CARNE_M=[
 [n=>true,(p,a)=>T(`${p.n} alla piastra`,[`Fai scaldare bene una piastra o una padella antiaderente.`,`Cuoci ${lc(p.n)} ${isBurger(p.n)?'4-5 minuti per lato':'3-6 minuti per lato a seconda dello spessore'}, senza bucarla.`,`Lascia riposare 2 minuti e completa con un pizzico di sale e ${a}.`])],
 [n=>!isBurger(n),(p,a)=>T(`Straccetti di ${shortMeat(p.n)}`,[`Taglia ${lc(p.n)} a listarelle sottili.`,`Salta le verdure in padella 5-6 minuti con un goccio d'acqua, poi aggiungi la carne e cuoci 4-5 minuti a fuoco vivace.`,`Profuma con ${a}.`])],
 [n=>true,(p,a)=>T(`${p.n} al forno`,[`Accendi il forno a 200 °C.`,`Condisci ${lc(p.n)} con ${a} e disponila su carta forno (insieme a patate o verdure se previste).`,`Cuoci ${isBurger(p.n)?'12-15':'20-30'} minuti, girandola a metà cottura.`])],
 [n=>!isBurger(n)&&!/Coscia/.test(n),(p,a)=>T(`Scaloppine di ${shortMeat(p.n)}`,[`Batti ${lc(p.n)} a fette sottili.`,`Cuocile in padella antiaderente calda 1-2 minuti per lato.`,`Sfuma con 2-3 cucchiai d'acqua e succo di limone, poi aggiungi ${a}.`])],
 [n=>true,(p,a)=>T(`Spiedini di ${shortMeat(p.n)}`,[`Taglia ${lc(p.n)} a cubetti${isBurger(p.n)?' (o forma delle piccole polpette)':''} e infilzali su spiedini alternandoli con pezzi di verdura.`,`Condisci con ${a}.`,`Cuoci sulla piastra o in forno a 200 °C per 12-15 minuti, girandoli.`])],
 [n=>!isBurger(n)&&!/Coscia/.test(n),(p,a)=>T(`Involtini di ${shortMeat(p.n)} con verdure`,[`Batti ${lc(p.n)} a fette sottili e condiscile con ${a}.`,`Arrotola ogni fetta attorno a bastoncini di verdura e chiudila con uno stecchino.`,`Cuoci in padella coperta 10-12 minuti con un goccio d'acqua.`])],
 [n=>true,(p,a)=>T(isBurger(p.n)?`Polpette di ${shortMeat(p.n)} al sugo`:`Spezzatino di ${shortMeat(p.n)}`,[isBurger(p.n)?`Sbriciola l'hamburger, condiscilo con ${a} e forma 5-6 polpette.`:`Taglia ${lc(p.n)} a bocconcini e condiscili con ${a}.`,`Rosolali 3 minuti in padella antiaderente, poi aggiungi qualche pomodorino (dalla porzione di verdure) e mezzo bicchiere d'acqua.`,`Cuoci coperto a fuoco basso 15-25 minuti.`])],
 [n=>true,(p,a)=>T(`${p.n} al cartoccio`,[`Accendi il forno a 190 °C.`,`Chiudi ${lc(p.n)} in un cartoccio di carta forno con ${a} e qualche verdura a pezzi.`,`Cuoci 20-25 minuti e apri il cartoccio solo al momento di servire.`])]
];
const UOVA_M=[
 (p,a)=>T(`Frittata al forno con verdure`,[`Accendi il forno a 180 °C.`,`Sbatti ${p.q} uova con un pizzico di sale e ${a}; unisci parte delle verdure tagliate piccole.`,`Versa in una teglia piccola con carta forno e cuoci 15-20 minuti.`]),
 (p,a)=>T(`Uova in purgatorio`,[`Cuoci in padella pomodorini a pezzi con aglio e ${a} per 8-10 minuti.`,`Apri ${p.q} uova sul sugo, copri e cuoci 4-6 minuti finché l'albume è rappreso.`]),
 (p,a)=>T(`Uova sode in insalata`,[`Cuoci ${p.q} uova in acqua bollente per 9 minuti, poi raffreddale in acqua fredda.`,`Sgusciale, tagliale a spicchi e condiscile con ${a}.`]),
 (p,a)=>T(`Omelette ripiena di verdure`,[`Sbatti ${p.q} uova con ${a}.`,`Versale in una padella antiaderente calda, cuoci 2 minuti, distribuisci metà delle verdure su un lato e chiudi a mezzaluna.`,`Cuoci ancora 1-2 minuti.`]),
 (p,a)=>T(`Uova strapazzate`,[`Sbatti ${p.q} uova con un cucchiaio d'acqua e ${a}.`,`Cuocile in padella antiaderente a fuoco basso, mescolando con una spatola, per 2-3 minuti: devono restare cremose.`]),
 (p,a)=>T(`Uova in camicia`,[`Porta a leggero bollore un pentolino d'acqua con un cucchiaio di aceto.`,`Crea un vortice e fai scivolare un uovo alla volta: cuoci 3 minuti e scola con la schiumarola (ripeti per ${p.q} uova).`,`Completa con ${a}.`]),
 (p,a)=>T(`Uova al tegamino`,[`Scalda una padella antiaderente con coperchio.`,`Apri ${p.q} uova, aggiungi un cucchiaio d'acqua, copri e cuoci 4-5 minuti senza grassi.`,`Completa con ${a}.`]),
 (p,a)=>T(`Rotolo di frittata`,[`Accendi il forno a 200 °C.`,`Sbatti ${p.q} uova con ${a} e stendile sottili su una teglia con carta forno; cuoci 8-10 minuti.`,`Farcisci con parte delle verdure, arrotola e taglia a fette.`])
];
const TOFU_M=[
 (p,a)=>T(`Tofu saltato con verdure`,[`Asciuga il tofu con carta da cucina e taglialo a cubetti.`,`Rosolalo in padella antiaderente 6-8 minuti finché è dorato, poi aggiungi le verdure${p.soia?', la salsa di soia':''} e ${a}.`]),
 (p,a)=>T(`Tofu croccante al forno`,[`Accendi il forno a 200 °C.`,`Taglia il tofu a cubetti e condiscilo con ${a}${p.soia?' e la salsa di soia':''}.`,`Cuoci 20-25 minuti su carta forno, girandolo a metà.`]),
 (p,a)=>T(`Tofu marinato alla piastra`,[`Taglia il tofu a fette spesse 1 cm e marinale 20 minuti con succo di limone, ${a}${p.soia?' e la salsa di soia':''}.`,`Cuocile sulla piastra ben calda 3-4 minuti per lato.`]),
 (p,a)=>T(`Tofu strapazzato`,[`Sbriciola il tofu con una forchetta.`,`Cuocilo in padella antiaderente 5 minuti con un pizzico di curcuma e ${a}${p.soia?', poi sfuma con la salsa di soia':''}.`]),
 (p,a)=>T(`Spiedini di tofu e verdure`,[`Taglia il tofu a cubotti e alternalo su spiedini con pezzi di verdura.`,`Condisci con ${a}${p.soia?' e la salsa di soia':''} e cuoci sulla piastra 8-10 minuti, girandoli.`]),
 (p,a)=>T(`Tofu in umido`,[`Fai appassire aglio e pomodorini in padella con mezzo bicchiere d'acqua.`,`Aggiungi il tofu a cubetti e ${a}${p.soia?' e la salsa di soia':''}; cuoci coperto 10 minuti.`])
];
const PCONS_M=[
 (p,a)=>T(`Bowl fredda con ${lc(p.n)}`,[`Sgocciola ${lc(p.n)} e spezzettalo.`,`Unisci le verdure crude tagliate e condisci con ${a}.`]),
 (p,a)=>T(`${p.n} con verdure saltate`,[`Salta le verdure in padella con un goccio d'acqua per 5-6 minuti.`,`A fuoco spento aggiungi ${lc(p.n)} a pezzetti e ${a}.`]),
 (p,a)=>T(`Insalata tiepida con ${lc(p.n)}`,[`Cuoci le verdure al vapore 6-8 minuti e lasciale intiepidire.`,`Condiscile con ${lc(p.n)} spezzettato e ${a}.`]),
 (p,a)=>/Salmone/.test(p.n)?T(`Rotolini di salmone affumicato`,[`Stendi le fette di salmone e farciscile con bastoncini di verdura cruda.`,`Arrotolale e completa con ${a}.`]):T(`Crema di tonno al limone`,[`Frulla il tonno sgocciolato con succo di limone, un cucchiaio d'acqua e ${a}.`,`Servila con le verdure crude da intingere.`])
];
const SALUME_M=[
 (p,a)=>T(`Piatto freddo con ${lc(p.n)}`,[`Disponi ${lc(p.n)} su un piatto con le verdure crude condite.`,`Completa con ${a}.`]),
 (p,a)=>T(`Involtini di ${lc(p.n)}`,[`Stendi le fette di ${lc(p.n)}.`,`Farciscile con verdure tagliate sottili${p.form?' e il formaggio':''}, aggiungi ${a} e arrotolale.`]),
 (p,a)=>T(`${p.n} con verdure grigliate`,[`Griglia le verdure a fette sulla piastra 3-4 minuti per lato.`,`Servile tiepide con ${lc(p.n)} e ${a}.`]),
 (p,a)=>T(`Insalata con ${lc(p.n)}`,[`Taglia ${lc(p.n)} a striscioline.`,`Mescolalo con le verdure crude e condisci con ${a}.`])
];
const FORM_M=[
 (p,a)=>T(`Crema di ${lc(p.n)}`,[`Sciogli ${lc(p.n)} a fuoco dolcissimo con 2-3 cucchiai d'acqua.`,`Aggiungi ${a} e servila con le verdure.`]),
 (p,a)=>T(`Verdure gratinate con ${lc(p.n)}`,[`Disponi le verdure a fette in una pirofila e copri con ${lc(p.n)} a pezzetti e ${a}.`,`Gratina in forno a 200 °C per 12-15 minuti.`]),
 (p,a)=>T(`Insalata con ${lc(p.n)}`,[`Taglia ${lc(p.n)} a cubetti.`,`Uniscilo alle verdure e condisci con ${a}.`])
];
function protMethods(p){
 if(p.t==='pesce')return FISH_M[FISH_KIND(p.n)];
 if(p.t==='carne')return CARNE_M.filter(([ok])=>ok(p.n)).map(x=>x[1]);
 return{uova:UOVA_M,tofu:TOFU_M,pescecons:PCONS_M,salume:SALUME_M,formaggio:FORM_M}[p.t]||[];
}
const PRIMO_M=[
 {t:'in padella',s:(x,a)=>`A cottura ultimata scola (conserva un po' di acqua di cottura) e manteca in padella con ${x} e ${a}.`},
 {t:'al forno',s:(x,a)=>`Scola al dente, mescola con ${x} e ${a}, trasferisci in una piccola pirofila e gratina in forno a 200 °C per 10 minuti.`},
 {t:'in insalata fredda',s:(x,a)=>`Scola, raffredda sotto l'acqua corrente e condisci con ${x} e ${a}; lascia riposare 10 minuti in frigo prima di servire.`,no:/Polenta|Gnocchi/},
 {t:'con crema di verdure',s:(x,a)=>`Frulla metà delle verdure cotte con 2-3 cucchiai di acqua di cottura e ${a}; scola e condisci con la crema e ${x}.`}
];
const PU_M=[
 {t:'in minestra',s:a=>`Unisci cereale e legumi in pentola con un mestolo della loro acqua di cottura, aggiungi ${a} e lascia insaporire 5 minuti.`},
 {t:'in insalata tiepida',s:a=>`Scola cereale e legumi, uniscili in una ciotola con le verdure tagliate e condisci con ${a}.`},
 {t:'saltati in padella',s:a=>`Salta cereale e legumi in padella antiaderente 3-4 minuti con un goccio d'acqua e ${a}, finché si asciugano.`}
];
const LEG_M=[
 {t:'in insalata',s:a=>`Scola i legumi e condiscili ancora tiepidi con ${a}.`},
 {t:'stufati',s:a=>`Ripassa i legumi cotti in padella 10 minuti con pomodorini, un goccio d'acqua e ${a}.`},
 {t:'in vellutata',s:a=>`Frulla i legumi cotti con un po' della loro acqua e ${a} fino a ottenere una crema.`}
];
const PAT_M=[
 {t:'al forno',s:p=>`Taglia le ${lc(p.n)} (${p.q} g) a spicchi e cuocile al forno a 200 °C per 30-35 minuti.`},
 {t:'al vapore',s:p=>`Taglia le ${lc(p.n)} (${p.q} g) a tocchetti e cuocile al vapore per 18-20 minuti.`},
 {t:'schiacciate',s:p=>`Lessa le ${lc(p.n)} (${p.q} g) per 20 minuti, poi schiacciale grossolanamente con una forchetta e un pizzico di sale.`}
];
const legShort=n=>({'Ceci secchi':'ceci','Fagioli secchi':'fagioli','Lenticchie secche':'lenticchie','Misto legumi secchi':'legumi misti'}[n]||lc(n));
const listIt=a=>a.length>1?a.slice(0,-1).join(', ')+' e '+a.at(-1):a[0];
function mainRecipe(items,r){
 const by=t=>items.find(i=>i.t===t);
 const base=['primo','piattounico','legumi','minestra','piadina','pane','patate'].map(by).find(Boolean);
 const prot=['pesce','carne','uova','tofu','pescecons','salume','formaggio'].map(by).find(Boolean);
 const form=by('formaggio'), sal=by('salume'), veg=by('verdure'), olio=by('olio'), soia=by('soia'), pis=by('piselli'), noci=by('fruttasecca'), fr=by('frutta');
 const st=pick(STYLES,r), a=st.a;
 let n=STYLES.length, title='', steps=[];
 /* base */
 let bm=null;
 if(base){
  if(base.t==='primo')steps.push(`${base.n} (${unitFmt(base.q,base.u)}): ${lc(COOK[base.n]||'cuocilo secondo le indicazioni della confezione')}.`);
  if(base.t==='piattounico'){const [c,l]=base.buy;steps.push(`${l[0]} (${l[1]} g): ${lc(LEGCOOK[l[0]])}.`);steps.push(`${c[0]} (${c[1]} g): ${lc(COOK[c[0]])}.`);}
  if(base.t==='legumi'){const l=base.buy?base.buy[0][0]:base.n;steps.push(`${LEGCOOK[l]||LEGCOOK['Misto legumi secchi']} (${base.q} g da secchi).`);if(/Passato/.test(base.n))steps.push(`Frulla i legumi cotti con un po' della loro acqua fino a ottenere una crema; regola di sale.`);}
  if(base.t==='minestra')steps.push(`Cuoci ${base.q} g di verdure miste a pezzi in acqua o brodo vegetale per 25-30 minuti${/Passato/.test(base.n)?', poi frullale fino a ottenere una vellutata':''}.`);
  if(base.t==='piadina')steps.push(`Scalda la piadina (${base.q} g) in padella 1 minuto per lato.`);
  if(base.t==='pane')steps.push(`Tosta leggermente il ${lc(base.n)} (${base.q} g).`);
  if(base.t==='patate'){bm=pick(PAT_M,r);n*=PAT_M.length;steps.push(bm.s(base));}
 }
 const primoDish=base&&base.t==='primo'&&prot&&['formaggio','salume','pescecons','tofu'].includes(prot.t);
 if(primoDish){
  const ms=PRIMO_M.filter(m=>!(m.no&&m.no.test(base.n)));n*=ms.length;const m=pick(ms,r);
  if(prot.t==='tofu'){const tp=pick(TOFU_M,r)({...prot,soia},a);n*=TOFU_M.length;steps.push(...tp.s);}
  const parts=[prot,form,sal].filter((x,i,arr)=>x&&arr.indexOf(x)===i);
  const names=parts.map(x=>lc(x.n));if(soia)names.push('salsa di soia');if(veg)names.push('verdure');
  if(veg)steps.push(veg.n.includes('crude')?`Lava le verdure crude e tagliale a julienne o a cubetti.`:`Cuoci le verdure al vapore o in padella con un goccio d'acqua per 8-10 minuti.`);
  steps.push(m.s(listIt(parts.map(x=>`${lc(x.n)} (${unitFmt(x.q,x.u)})`).concat(soia?[`la salsa di soia (${soia.q} g)`]:[]).concat(veg?['le verdure']:[])),a));
  title=`${base.n} con ${listIt(names)} ${m.t}, ${st.t}`;
 } else if(prot){
  const ms=protMethods(prot);n*=ms.length;const tp=pick(ms,r)({...prot,soia,form},a);
  if(base&&base.t==='piattounico'){
   const m=pick(PU_M,r);n*=PU_M.length;
   steps.push(m.s(a),`Servi con ${lc(prot.n)} (${unitFmt(prot.q,prot.u)}) spezzettato sopra.`);
   title=`${base.n} ${m.t} con ${lc(prot.n)}, ${st.t}`;
  } else {
   steps.push(...tp.s);
   const core=`${tp.t} ${st.t}`;
   if(!base)title=core;
   else if(base.t==='legumi'){if(/Passato/.test(base.n))title=`${core} con ${lc(base.n)}`;else{const m=pick(LEG_M,r);n*=LEG_M.length;steps.push(m.s(a));title=`${core} con ${legShort(base.n)} ${m.t}`;}}
   else if(base.t==='minestra')title=`${core} e ${lc(base.n)}`;
   else if(base.t==='piadina'){title=`Piadina con ${lc(core)}${form&&form!==prot?' e formaggio cremoso':''}`;steps.push(`Spalma il formaggio sulla piadina, aggiungi la farcitura e le verdure e chiudila a metà.`);}
   else if(base.t==='pane')title=`${core} con pane`;
   else if(base.t==='patate')title=`${core} con ${lc(base.n)} ${bm.t}`;
   else title=`${core} con ${lc(base.n)}`;
  }
  if(veg&&!(base&&base.t==='piattounico')){
   if(/verdur/.test(tp.s.join(' ')))steps.push(`Usa la porzione di verdure del pasto per la preparazione: quelle che avanzano servile come contorno.`);
   else steps.push(veg.n.includes('crude')?`Prepara il contorno: lava le verdure crude e tagliale a julienne o a cubetti.`:`Prepara il contorno: cuoci le verdure al vapore o in padella con un goccio d'acqua per 8-10 minuti.`);
  } else if(veg)steps.push(`Aggiungi le verdure, crude a cubetti o appena scottate.`);
 }
 if(!title)title=base?base.n:'Il tuo piatto';
 if(pis){steps.push(`Cuoci i piselli surgelati (${pis.q} g) in padella con un goccio d'acqua per 8 minuti.`);title+=' e piselli';}
 if(!primoDish){
  if(form&&prot&&prot!==form&&base&&base.t!=='piadina')steps.push(`Aggiungi ${lc(form.n)} (${unitFmt(form.q,form.u)}) a cubetti o a scaglie prima di servire.`);
  if(sal&&prot!==sal)steps.push(`Servi accanto ${lc(sal.n)} (${unitFmt(sal.q,sal.u)}).`);
 }
 if(noci)steps.push(`Spezzetta le noci (${noci.q} g) e aggiungile come guarnizione croccante.`);
 if(soia&&!/soia/.test(steps.join(' ')))steps.push(`Condisci con la salsa di soia (${soia.q} g).`);
 if(olio)steps.push(`Condisci con ${olio.q} cucchiaini di ${lc(olio.n)} a crudo, a fine cottura: è la dose per tutto il pasto.`);
 if(fr)steps.push(`Chiudi il pasto con una porzione di frutta fresca di stagione.`);
 title=title.charAt(0).toUpperCase()+title.slice(1);
 return{title,steps,n};
}
function snackRecipe(items,r,meal){
 const by=t=>items.find(i=>i.t===t);
 const sv=by('savoiardi');
 if(sv){const la2=by('latte'),rest=items.filter(i=>i!==sv&&i!==la2);return{title:`${xShort(sv.n).split(' ')[0]}${la2?' inzuppati nel latte':''}${rest.length?' con '+listIt(rest.map(i=>lc(i.n.replace(/ \(.*\)/,'')))):''}`,steps:[la2?`Scalda il latte (${unitFmt(la2.q,la2.u)}) o servilo freddo${pick([' con un pizzico di cannella',' con un cucchiaino di cacao amaro',''],r)}.`:'',`Pesa i ${xShort(sv.n)} (${sv.q} g)${la2?' e inzuppali nel latte':''}.`,...rest.map(i=>`Accompagna con ${lc(i.n)} (${i.detail}).`)].filter(Boolean)};}
 const y=by('yogurt'),fs=by('fruttasecca'),fr=by('frutta'),la=by('latte'),dc=by('cerealicol'),pa=by('pane'),cr=by('creme'),bo=by('bosco'),ft=by('frenchtoast'),to=by('toast'),fo=by('formaggio'),ma=by('marmellata'),ci=by('dolce');
 if(ft)return{title:'French toast ai frutti di bosco',steps:[`Sbatti il latte (${la?la.q:100} g) con un pizzico di cannella e scorza di limone.`,`Immergi il pane integrale (50 g) a fette per qualche secondo per lato.`,`Cuoci in padella antiaderente calda 2-3 minuti per lato, senza grassi.`,`Servi con il miele (1 cucchiaino), il cioccolato fondente a scaglie (10 g)${bo?' e i '+lc(bo.n)+' ('+bo.q+' g)':''}.`]};
 if(to)return{title:'Toast prosciutto e sottiletta',steps:['Farcisci il pancarrè (50 g) con la sottiletta e il prosciutto cotto (10 g).','Cuocilo nel tostapane o in padella antiaderente 2-3 minuti per lato, finché è dorato.']};
 if(pa&&fo&&ma)return{title:`Pane tostato con ricotta, marmellata e cioccolato`,steps:[`Tosta il ${lc(pa.n)} (${pa.q} g).`,`Spalma la ricotta (${fo.q} g) e poi la ${lc(ma.n)} (${unitFmt(ma.q,ma.u)}).`,ci?`Completa con il cioccolato fondente (${ci.q} g) a scaglie.`:''].filter(Boolean)};
 if(y&&(fs||fr||dc))return{title:`Bowl di yogurt greco${fs?' con '+lc(fs.n):''}${fr?' e frutta':''}`,steps:[`Versa lo yogurt greco in una ciotola.`,fr?`Aggiungi la frutta fresca a pezzetti${pick([' con un pizzico di cannella',' e scorza di limone',''],r)}.`:'',dc?`Unisci ${lc(dc.n)} (${dc.q} g).`:'',fs?`Completa con ${lc(fs.n)} (${fs.q} g) tritati grossolanamente, appena tostati in padella per più profumo.`:''].filter(Boolean)};
 if(la&&dc){const porr=/avena|farro/i.test(dc.n);return porr?{title:`Porridge di ${lc(dc.n.replace('Fiocchi ',''))}${fr?' con frutta':''}`,steps:[`Scalda il latte (${la.q} g) in un pentolino con ${lc(dc.n)} (${dc.q} g) e un pizzico di cannella.`,`Cuoci 4-5 minuti mescolando finché si addensa.`,fr?`Completa con la frutta fresca a pezzi.`:''].filter(Boolean)}:{title:`Tazza di latte con ${lc(dc.n)}${fr?' e frutta':''}`,steps:[`Scalda o servi freddo il latte (${la.q} g).`,`Accompagnalo con ${lc(dc.n)} (${dc.q} g).`,fr?`Aggiungi la frutta fresca a pezzi oppure mangiala a parte.`:''].filter(Boolean)};}
 if(pa&&cr)return{title:`Tartine con ${lc(cr.n)}${bo?' e '+lc(bo.n):''}`,steps:[la?`Prepara il latte (${la.q} g), caldo o freddo.`:'',`Tosta il ${lc(pa.n)} (${pa.q} g) e spalma ${lc(cr.n)} (${cr.q} g).`,bo?`Completa con ${lc(bo.n)} (${bo.q} g) schiacciati leggermente.`:'',fr?`Accompagna con la frutta fresca.`:'',y?`Servi accanto lo yogurt greco.`:''].filter(Boolean)};
 return{title:items.length===1?items[0].n:items.map(i=>i.n).join(' + '),steps:[`${items.map(i=>`${i.n}${i.u&&i.u!=='porzione'?' ('+unitFmt(i.q,i.u)+')':''}`).join(', ')}.`,pick(['Ideale da portare con sé: prepara tutto la sera prima.','Mangialo con calma, lontano dallo schermo.','Accompagna con un bicchiere d\'acqua o una tisana senza zucchero.'],r)]};
}
let recipeCtx=null;
function genRecipe(dk,mk,seed){
 const d=dayOf(dk), comps=d.meals[mk], r=rng(seed);
 const items=comps.map((c,i)=>{const sel=S.picks[pkey(dk,mk,i)], auto=!isSel(sel);const o=c.opts[pickOf(pkey(dk,mk,i),c)];
  return{t:effT(c,o),label:c.label,n:o[0],q:o[1],u:o[2],buy:o[3],auto:auto&&c.opts.length>1,detail:optDetail(c,o)};});
 const rec=['pra','cen'].includes(mk)?mainRecipe(items,r):snackRecipe(items,r);
 return{d,items,rec};
}
function openRecipe(mk){
 let g,tries=0;
 do{g=genRecipe(S.day,mk,Date.now()+tries*7919);tries++;}while(recipeCtx&&recipeCtx.mk===mk&&recipeCtx.day===g.d.n&&g.rec.title===recipeCtx.rec.title&&tries<15);
 const {d,items,rec}=g, meal=MEALS.find(m=>m[0]===mk)[1];
 recipeCtx={mk,items,rec,meal,day:d.n};
 $('#rTitle').textContent=rec.title;
 $('#rMeta').textContent=`${d.n} · ${meal}${rec.n>1?` · ${rec.n.toLocaleString('it-IT')} varianti con questi ingredienti`:''}`;
 $('#rIng').innerHTML=items.map(i=>`<li><span>${esc(i.n)}</span><b>${esc(i.detail)}</b>${i.auto?'<em title="Non spuntato nel piano: è il suggerito della lista della spesa">suggerito</em>':''}</li>`).join('');
 $('#rSteps').innerHTML=rec.steps.map(s=>`<li>${esc(s)}</li>`).join('');
 $('#rAuto').hidden=!items.some(i=>i.auto);
 if(!$('#recipe').open)$('#recipe').showModal();
}
function aiPrompt(){const c=recipeCtx;return`Sono a dieta. Crea una ricetta per il mio ${c.meal.toLowerCase()} (${c.day}) usando ESATTAMENTE questi ingredienti e quantità, senza aggiungere grassi o altri alimenti calorici (posso usare solo spezie, erbe aromatiche, aglio, cipolla, limone, aceto, sale con moderazione):\n${c.items.map(i=>`- ${i.n}: ${i.detail}`).join('\n')}\nDammi titolo, tempi, passaggi numerati e un consiglio per servirla.`;}

/* ====== SCELTE SUGGERITE: per ogni alimento non spuntato propone un prodotto preciso, uguale per tutta la settimana
   (dispensa) o a rotazione su pochi prodotti (carne, pesce, ecc.), così la spesa ha pochi prodotti e nessun "a scelta" ====== */
/* preferenze della spesa (per piano): fixed {tipo: nome}; rotate: {tipo:{options:[nomi in ordine di preferenza] (facoltativo, se manca: tutte nell'ordine del piano), max: prodotti diversi a settimana}} */
const buyOf=o=>(o[3]||[[o[0],o[1],o[2]]]).map(b=>b[0]);
const _autoMemo={};
/* suggeriti per la settimana (lun-dom) che contiene la data */
function autoPicks(iso){
 const isos=wkIsos(iso||S.day), ws=isos[0], sig=JSON.stringify([isos.map(dPlanK),Object.entries(S.picks).filter(([k])=>k>=ws&&k<=isos[6]+'~')]);
 if(_autoMemo[ws]&&_autoMemo[ws].sig===sig)return _autoMemo[ws].a;
 const a={}, used={}, have=new Set(), later=[];
 const note=(t,o)=>{const u=used[t]=used[t]||{};u[o[0]]=(u[o[0]]||0)+1;buyOf(o).forEach(n=>have.add(n));};
 const all=[];isos.forEach(x=>{const d=dayOf(x);MEALS.forEach(([mk])=>(d.meals[mk]||[]).forEach((c,i)=>{if(!c.free)all.push([x,mk,c,i]);}));});
 all.forEach(([d,mk,c,i])=>{const s=S.picks[pkey(d,mk,i)];if(c.opts.length===1)note(c.t,c.opts[0]);else if(isSel(s)&&c.opts[+s])note(c.t,c.opts[+s]);});
 all.forEach(([d,mk,c,i])=>{const key=pkey(d,mk,i);
  if(c.opts.length<2||isSel(S.picks[key]))return;
  if(c.t==='piattounico'){later.push([key,c]);return;}
  let j=0;const {FIX,ROT}=ctxAt(d);
  if(FIX[c.t]){const f=c.opts.findIndex(o=>o[0]===FIX[c.t]);if(f>=0)j=f;}
  else if(ROT[c.t]){const {options:list,max=99}=ROT[c.t], u=used[c.t]||{};
   let cand=list?list.map(n=>c.opts.findIndex(o=>o[0]===n)).filter(x=>x>=0):c.opts.map((o,x)=>x);
   const chosen=cand.filter(x=>u[c.opts[x][0]]);if(chosen.length>=max)cand=chosen;
   if(cand.length){j=cand[0];cand.forEach(x=>{if((u[c.opts[x][0]]||0)<(u[c.opts[j][0]]||0))j=x;});}}
  else{const f=c.opts.findIndex(o=>buyOf(o).every(n=>have.has(n)));if(f>=0)j=f;}
  a[key]=j;note(c.t,c.opts[j]);});
 /* piatto unico: prima le combinazioni con ingredienti già in lista, poi la meno usata */
 later.forEach(([key,c])=>{const u=used[c.t]||{};let j=0,best=-1;
  c.opts.forEach((o,x)=>{const sc=buyOf(o).filter(n=>have.has(n)).length*10-(u[o[0]]||0);if(sc>best){best=sc;j=x;}});
  a[key]=j;note(c.t,c.opts[j]);});
 _autoMemo[ws]={sig,a};return a;
}
/* indice effettivo: spunta vera, altrimenti suggerito */
const pickOf=(key,c,ap)=>c.opts.length===1?0:isSel(S.picks[key])?+S.picks[key]:(ap||autoPicks(key.slice(0,10)))[key]??0;
/* vecchie chiavi della spesa "nome|unità" -> "nome" */
['checked','hidden'].forEach(f=>Object.keys(S[f]||{}).forEach(k=>{if(k.includes('|')&&!k.startsWith('custom|')){const n=k.split('|')[0];S[f][n]=S[f][k];delete S[f][k];}}));

/* ====== REPARTI (ordine del supermercato) e DISPENSA ====== */
const catOrd=()=>{const o=(S.catOrder||[]).filter(c=>CAT_ORDER.includes(c));return[...o,...CAT_ORDER.filter(c=>!o.includes(c))];};
function moveCat(c,dir){const o=catOrd(),i=o.indexOf(c),j=i+dir;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];S.catOrder=o;save();renderShop();}
function renderCatEdit(){const o=catOrd();$('#catEdit').innerHTML=`<p class="hint">Metti i reparti nell'ordine in cui li trovi al supermercato.</p><ol class="catl">${o.map((c,i)=>`<li><span>${CAT_ICON[c]} ${c}</span><button class="btn line sm" data-cmv="${esc(c)}" data-dir="-1" ${i?'':'disabled'} aria-label="Su">▲</button><button class="btn line sm" data-cmv="${esc(c)}" data-dir="1" ${i<o.length-1?'':'disabled'} aria-label="Giù">▼</button></li>`).join('')}</ol><div class="tools"><button class="btn line sm" id="catReset">Ordine predefinito</button><button class="btn sm" id="catDone">Fatto</button></div>`;}
/* la dispensa vale solo per la spesa del giorno in cui la segni */
const inPantry=i=>i.custom==null&&S.pantry&&S.pantry[i.key]===shopDate;

/* ====== RIEPILOGO SETTIMANALE ====== */
let wkOff=0;
function dayPlanned(iso){const d=dayOf(iso),ap=autoPicks(iso);let t=0,free=false;
 MEALS.forEach(([mk])=>(d.meals[mk]||[]).forEach((c,i)=>{if(c.free){free=true;t+=freeK(iso,mk);return;}const k=optK(c.opts[pickOf(pkey(iso,mk,i),c,ap)]);if(k!=null)t+=k;}));return{t,free};}
function renderWeek(){
 const end=new Date();end.setDate(end.getDate()-7*wkOff);const isos=[];
 for(let i=6;i>=0;i--){const x=new Date(end);x.setDate(end.getDate()-i);isos.push(isoOf(x));}
 const rows=isos.map(iso=>{const e=(S.diary[iso]||[]).filter(x=>!x.x);return{iso,n:e.length,k:e.reduce((s,x)=>s+(+x.k||0),0),off:e.filter(x=>x.off).length,p:plannedOf(iso)};});
 const max=Math.max(...rows.map(r=>Math.max(r.k,r.p.t)),1), reg=rows.filter(r=>r.n);
 const fd=s=>dateOf(s).toLocaleDateString('it-IT',{day:'numeric',month:'short'});
 const avg=a=>a.length?Math.round(a.reduce((s,x)=>s+x,0)/a.length):0;
 $('#wkTitle').textContent=wkOff?`${fd(isos[0])} – ${fd(isos[6])}`:'Ultimi 7 giorni';
 $('#wkNext').disabled=!wkOff;
 const offN=reg.reduce((s,r)=>s+r.off,0);
 $('#wkSum').innerHTML=reg.length?`<div><b>${avg(reg.map(r=>r.k))}</b><small>kcal medie registrate</small></div><div><b>${avg(reg.map(r=>r.p.t))}</b><small>kcal medie previste</small></div><div><b>${reg.length}/7</b><small>giorni nel diario</small></div><div><b>${offN}</b><small>alimenti fuori piano</small></div>`:'<p class="empty">Nessun giorno registrato nel diario in questa settimana.</p>';
 $('#wkBars').innerHTML=rows.map(r=>{const wd=dateOf(r.iso).toLocaleDateString('it-IT',{weekday:'short'}).replace('.','');const diff=r.k-r.p.t;
  return`<button class="wk ${r.n?'':'none'}" data-wgo="${r.iso}" title="Apri il diario di questo giorno"><span class="wd">${wd} ${dateOf(r.iso).getDate()}</span><span class="bar"><i style="width:${r.k/max*100}%" class="${r.n&&diff>150?'over':''}"></i><em style="left:${r.p.t/max*100}%"></em></span><span class="val">${r.n?`${Math.round(r.k)} <small>/ ${Math.round(r.p.t)}${r.p.free?' con libero':''}</small>`:'<small>non registrato</small>'}${r.off?`<small class="offn">${r.off} fuori piano</small>`:''}</span></button>`;}).join('');
}

/* ====== PIANI ====== */
const fdate=iso=>iso?dateOf(iso).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'';
function renderPlans(){
 const a=PLAN_REC, t=todayIso(), cur=periodAt(t), nextP=PERIODS.find(e=>e.from>t), vt=PLAN.validTo;
 const tit=id=>{const r=PLANS.list.find(x=>x.id===id);return r?nameOf(r):'?';};
 $('#planCur').innerHTML=`<div class="plancur">In uso oggi: <b>${esc(nameOf(a))}</b>${a.author?` · ${esc(a.author)}`:''}<br><small>${DAYS.length} giorni · ${cur?perRange(cur):''}${isExample(a)?' · piano di esempio':''}</small>${vt&&!nextP?`<small class="pvt">Il piano indicava fino al ${fdate(vt)}: quando ricevi il nuovo, caricalo.</small>`:''}<div class="acts"><button class="btn line sm" data-cedit="${cur?cur.from:''}">📅 Cambia la data di inizio</button><button class="btn line sm" data-pview="${esc(a.id)}">👁 Sfoglia</button></div></div>${PLAN.notes?`<details class="pnotes"><summary>📝 Note del nutrizionista</summary><p>${esc(PLAN.notes)}</p></details>`:''}`;
 const cal=PERIODS.slice().reverse().map(e=>{const now=e.from<=t&&(!e.to||e.to>=t),fut=e.from>t;
  return`<div class="planrow calrow${now?' now':''}"><span>${esc(tit(e.plan))}<small>${perRange(e)}${now?' · in uso':fut?' · programmato':''}</small></span><span class="acts"><button class="btn line sm" data-cedit="${e.from}" aria-label="Cambia la data di inizio">📅</button>${PERIODS.length>1?`<button class="btn line sm" data-cdel="${e.from}" aria-label="Togli dal calendario">✕</button>`:''}</span></div>`;}).join('');
 const used=id=>PERIODS.filter(e=>e.plan===id);
 const arch=PLANS.list.slice().sort((x,y)=>{const ux=used(x.id),uy=used(y.id),kx=ux.length?ux[ux.length-1].from:x.added,ky=uy.length?uy[uy.length-1].from:y.added;return ky.localeCompare(kx);}).map(x=>{const u=used(x.id);
  return`<div class="planrow"><span>${esc(nameOf(x))}${x.author?` · ${esc(x.author)}`:''}<small>${u.length?u.map(perRange).join('; '):'caricato il '+fdate(x.added)+', non è nel calendario'}</small></span><span class="acts"><button class="btn line sm" data-pview="${esc(x.id)}">👁 Sfoglia</button>${x.id===a.id&&!nextP?'':`<button class="btn ghost sm" data-pres="${esc(x.id)}">▶ Riprendi dal… al…</button>`}${x.id===a.id?'':`<button class="btn line sm" data-pdel="${esc(x.id)}" aria-label="Elimina">🗑️</button>`}</span></div>`;}).join('');
 $('#planList').innerHTML=`<h4 class="sub">Calendario</h4><p class="hint">Ogni piano vale dalla sua data di inizio fino al giorno prima del successivo. Piano, Diario e Spesa usano da soli il piano di quel giorno.</p>${cal}<h4 class="sub">Archivio</h4>${arch}`;
}
/* finestra per la data di inizio: restituisce la data scelta o null */
function askStart({title,plan,def,old,range}){return new Promise(res=>{const dl=$('#calDlg'),inp=$('#cdDate'),to=$('#cdTo');
 $('#cdT').textContent=title;inp.value=def||todayIso();to.value='';$('#cdToRow').hidden=!range;
 $('#cdHint').textContent=range?'La data di fine è facoltativa: senza, il piano vale finché non ne inizia un altro. Con la fine, dal giorno dopo torna il piano che c\'era.':'Non serve una data di fine: il piano vale finché non ne inizia un altro.';
 const info=()=>{const d=inp.value;if(!d){$('#cdInfo').textContent='';return;}
  if(range&&to.value){if(to.value<d){$('#cdInfo').textContent='La fine deve venire dopo l\'inizio.';return;}const aft=planAt(PLANS,addDays(to.value,1));
   $('#cdInfo').textContent=`Dal ${fshort(d)} al ${fshort(to.value)} vale «${planTitle(plan)}»`+(aft!==plan?`, poi dal ${fshort(addDays(to.value,1))} torna «${planTitle(aft)}».`:'.');return;}
  const nx=PERIODS.find(e=>e.from>d&&e.from!==old), same=PERIODS.find(e=>e.from===d&&e.from!==old), prev=planAt(PLANS,addDays(d,-1)), first=PERIODS.length&&PERIODS[0].from<d;
  $('#cdInfo').textContent=`Dal ${fshort(d)}${nx?` al ${fshort(addDays(nx.from,-1))}`:' in poi'} vale «${planTitle(plan)}».`+(same?` Sostituisce l'inizio di «${planTitle(same.plan)}» di quel giorno.`:'')+(first&&prev!==plan?` «${planTitle(prev)}» si ferma il ${fshort(addDays(d,-1))}.`:'');};
 info();inp.oninput=info;to.oninput=info;
 dl.onclick=e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.cdq!=null){inp.value=addDays(todayIso(),+b.dataset.cdq);info();return;}
  if(b.id==='cdToX'){to.value='';info();return;}
  if(b.id==='cdOk'){if(!/^\d{4}-\d\d-\d\d$/.test(inp.value)){inp.focus();return;}if(range&&to.value&&to.value<inp.value){to.focus();return;}dl.close();res(range?{from:inp.value,to:to.value||null}:inp.value);}
  if(b.id==='cdNo'){dl.close();res(null);}};
 dl.oncancel=()=>res(null);
 dl.showModal();});}
/* salva il calendario e riapre l'app (i piani in vigore per data cambiano) */
function applyCal(st,msg){try{writePlans(st);}catch(e){alert('Spazio esaurito nella memoria del browser: elimina dall\'archivio i piani che non usi e riprova.');return;}
 Object.keys(S.diary).forEach(iso=>{if(!S.dplanned[iso])snapDay(iso);});save();
 if(msg)sessionStorage.setItem('dietaApp.flash',msg);reloadNoPrefs();}
async function resumePlan(id){const x=PLANS.list.find(r=>r.id===id);if(!x)return;
 const r=await askStart({title:`Quando usare «${nameOf(x)}»?`,plan:id,def:todayIso(),range:true});if(!r)return;
 const st=JSON.parse(JSON.stringify(readPlans()||PLANS)),{from,to}=r;
 if(!to){applyCal(setStart(st,id,from),`«${nameOf(x)}» in calendario dal ${fshort(from)}`);return;}
 /* periodo chiuso: il piano che valeva il giorno dopo la fine riparte da lì; gli inizi dentro il periodo spariscono */
 const nx=addDays(to,1),aft=planAt(st,nx);
 st.cal=(st.cal||[]).filter(e=>!(e.from>from&&e.from<=to));setStart(st,id,from);
 if(aft!==id&&!st.cal.some(e=>e.from===nx))setStart(st,aft,nx);
 applyCal(st,`«${nameOf(x)}» in calendario dal ${fshort(from)} al ${fshort(to)}`);}
/* compatibilità (prove): usa un piano da oggi */
function activatePlan(id){applyCal(setStart(JSON.parse(JSON.stringify(readPlans()||PLANS)),id,todayIso()));}
async function editStart(from){const e=PERIODS.find(x=>x.from===from);if(!e)return;
 const d=await askStart({title:`Nuova data di inizio di «${planTitle(e.plan)}»`,plan:e.plan,def:from,old:from});if(!d||d===from)return;
 applyCal(setStart(JSON.parse(JSON.stringify(readPlans()||PLANS)),e.plan,d,from),`Data di inizio cambiata: ${fshort(d)}`);}
function delStart(from){const e=PERIODS.find(x=>x.from===from);if(!e||PERIODS.length<2)return;const i=PERIODS.indexOf(e),prev=PERIODS[i-1];
 if(!confirm(`Togliere dal calendario «${planTitle(e.plan)}» ${perRange(e)}?\n\n${prev?`Quei giorni useranno «${planTitle(prev.plan)}».`:`Quei giorni useranno «${planTitle(PERIODS[1].plan)}».`} Il piano resta in archivio e il diario non cambia.`))return;
 const st=JSON.parse(JSON.stringify(readPlans()||PLANS));st.cal=calOf(st).filter(x=>x.from!==from);st.cal=calOf(st);applyCal(st,'Tolto dal calendario');}
function freeAct(b){const w=b.closest('[data-fiso]'),iso=w.dataset.fiso,mk=w.dataset.fmk,k=fkey(iso,mk),sel=(S.freeSel[k]=S.freeSel[k]||[]);
 const eaten=dLog(iso).some(e=>e.m===mk&&!e.skip);
 /* già nel diario: il menu aggiunge direttamente lì (al posto della stima generica) */
 /* oggi e giorni passati: il menu va direttamente nel diario (tocca di nuovo per togliere); giorni futuri: è una previsione */
 const now=iso<=todayIso();
 const toDiary=(x,tog)=>{const l=dLog(iso),i=tog?l.findIndex(e=>e.m===mk&&e.lib&&e.n===x.n):-1;
  const nl=i>=0?l.filter((_,j)=>j!==i):l.filter(e=>!(e.m===mk&&e.n===FREE_DEF.n)).concat([{m:mk,n:x.n,k:x.k,lib:1}]);
  if(nl.length)S.diary[iso]=nl;else delete S.diary[iso];snapDay(iso);save();const op=$('.fmenu',w)&&$('.fmenu',w).open;rerender();if(op){const nw=$(`[data-fiso="${iso}"][data-fmk="${mk}"] .fmenu`);if(nw)nw.open=true;}toast(i>=0?'Tolto dal diario':'Aggiunto al diario');};
 if((eaten||now&&!sel.length)&&b.dataset.fadd!=null){if(!sel.length)delete S.freeSel[k];toDiary({n:b.dataset.fadd,k:+b.dataset.fk},true);return;}
 if(b.dataset.fadd!=null){const i=sel.findIndex(x=>x.n===b.dataset.fadd);if(i>=0)sel.splice(i,1);else sel.push({n:b.dataset.fadd,k:+b.dataset.fk});}
 if(b.dataset.fdel!=null)sel.splice(+b.dataset.fdel,1);
 if(b.dataset.fown!=null){const n=$('[data-fn]',w).value.trim();let kc=parseFloat(String($('[data-fkc]',w).value).replace(',','.'));if(!n){$('[data-fn]',w).focus();return;}
  if(!(kc>=0)){const e=foodBest(n);const per=e&&typeof e.k==='number'?e.k:null;if(per==null){toast('Non conosco questo piatto: scrivi le kcal');$('[data-fkc]',w).focus();return;}kc=Math.round(per*3);}
  if(eaten||now&&!sel.length){if(!sel.length)delete S.freeSel[k];toDiary({n,k:kc});return;}sel.push({n,k:kc});}
 if(b.dataset.freg!=null){const add=(sel.length?sel:[FREE_DEF]).map(x=>({m:mk,n:x.n,k:x.k,lib:1}));S.diary[iso]=dLog(iso).filter(e=>e.m!==mk||e.pl).concat(add);snapDay(iso);toast('Pasto libero segnato nel diario');}
 if(!sel.length)delete S.freeSel[k];
 if(b.dataset.fadd==null&&b.dataset.fdel==null&&b.dataset.freg==null&&b.dataset.fown==null)return;
 snapDay(iso);save();const op=$('.fmenu',w)&&$('.fmenu',w).open;rerender();if(op){const nw=$(`[data-fiso="${iso}"][data-fmk="${mk}"] .fmenu`);if(nw)nw.open=true;}}
/* ====== SFOGLIA: un piano dell'archivio, solo da guardare ====== */
let pvId=null,pvDay=0;
function renderPV(){const c=ctxOf(pvId),r=c.rec,D=c.DAYS,d=D[pvDay]||D[0],u=PERIODS.filter(e=>e.plan===r.id);
 $('#pvBody').innerHTML=`<h3>👁 ${esc(nameOf(r))}</h3><p class="hint">Solo da guardare${u.length?' · '+u.map(perRange).join('; '):''}${r.id===PLAN_REC.id?' · in uso oggi':''}.</p>
  <nav class="chips">${D.map((x,i)=>`<button class="chip ${x===d?'on':''}" data-pvd="${i}">${esc(x.n.slice(0,3))}</button>`).join('')}</nav>
  ${d.idea?`<p class="idea"><span>💡</span> ${esc(d.idea)}</p>`:''}
  ${MEALS.map(([mk,mn,ic])=>{const cs=d.meals[mk]||[];if(!cs.length)return'';
   return`<article class="meal pv"><header><h3><span>${esc(ic||'')}</span>${esc(mn)}</h3></header>${cs.map(c=>c.free?'<div class="row free">Pasto libero</div>':`<div class="pvrow"><small>${esc(c.label)}</small><span>${c.opts.map(o=>`${esc(o[0])} <i>${esc(optDetail(c,o))}</i>`).join(' · ')}</span></div>`).join('')}</article>`;}).join('')}
  <div class="tools"><button class="btn sm" id="pvClose">Torna al piano attuale</button></div>`;}
function importPlan(file){const fr=new FileReader();fr.onload=()=>{let j;try{j=JSON.parse(fr.result);}catch(e){alert('Il file non è un JSON valido.');return;}
 const err=planErrors(j);if(err.length){alert('Questo file non è un piano valido:\n\n• '+err.join('\n• '));return;}
 addPlan(j,j.title||file.name.replace(/\.json$/i,''));};fr.readAsText(file);}
/* aggiunge un piano valido all'archivio e chiede da quando vale; false se non c'è spazio */
function addPlan(j,title){const st=readPlans()||PLANS, id=newPlanId();
 st.list.push({id,title:String(title),author:String(j.author||''),added:today(),plan:j});try{writePlans(st);}catch(e){alert('Spazio esaurito nella memoria del browser: elimina dall\'archivio i piani che non usi e riprova.');return false;}
 PLANS.list=st.list;
 const vf=typeof j.validFrom==='string'&&/^\d{4}-\d\d-\d\d$/.test(j.validFrom)?j.validFrom:null;
 askStart({title:`Piano «${title}» caricato (${j.days.length} giorni). Da quando inizia?`,plan:id,def:vf||todayIso()}).then(d=>{
  if(d)applyCal(setStart(JSON.parse(JSON.stringify(readPlans()||PLANS)),id,d),`«${title}» in calendario dal ${fshort(d)}`);
  else{renderPlans();toast('Piano in archivio: «Riprendi dal… al…» per metterlo in calendario');}});
 return true;}
function exportPlan(){const name=`piano-${String(PLAN_REC.title||'dieta').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}.json`;
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(PLAN,null,1)],{type:'application/json'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function deletePlan(id){const st=JSON.parse(JSON.stringify(readPlans()||PLANS)), x=st.list.find(y=>y.id===id);if(!x||id===st.active)return;
 const n=PERIODS.filter(e=>e.plan===id).length;
 if(!confirm(`Eliminare il piano «${nameOf(x)}» dall'archivio?${n?' Esce anche dal calendario: quei giorni useranno il piano precedente.':''} Il diario resta com'è.`))return;
 st.list=st.list.filter(y=>y.id!==id);st.cal=calOf(st);applyCal(st,'Piano eliminato');}

/* ====== IMPORT DA PDF (Gemini) ======
   PI = bozza in revisione {raw, map, title, author, notes, file}; resta salvata finché non la salvi o la scarti */
let PI=null, PM=null;const PI_KEY='dietaApp.pdfDraft', piOpen=new Set([0]);
const piSave=()=>{try{const{raw,map,title,author,notes,file}=PI;localStorage.setItem(PI_KEY,JSON.stringify({raw,map,title,author,notes,file}));}catch(e){}};
const piDraft=()=>{try{return JSON.parse(localStorage.getItem(PI_KEY));}catch(e){return null;}};
async function pdfClick(){
 const d=piDraft();
 if(d&&d.raw){if(confirm(`Hai una revisione in sospeso del PDF «${d.file}».\n\nRiprenderla? (Annulla = la scarti e converti un altro PDF)`)){PM=PM||await import('./pdfimport.js');PI=d;piOpen.clear();piOpen.add(0);$('#pdfImp').showModal();renderPI();return;}
  localStorage.removeItem(PI_KEY);}
 PM=PM||await import('./pdfimport.js');PI=null;
 $('#piBody').innerHTML=`<h3>📄 Converti il PDF del piano</h3>
 <p class="hint">Un'AI trascrive il PDF del nutrizionista nel formato dell'app. Usa la tua ChatGPT o Gemini: le istruzioni sono già pronte.</p>
 <h4 class="sub">1 · Apri l'AI e allega il PDF</h4>
 <div class="bkrow"><button class="btn sm" data-xai="gpt">💬 Apri ChatGPT</button><button class="btn sm" data-xai="gem">✨ Apri Gemini</button><button class="btn line sm" data-xai="copy">📋 Copia le istruzioni</button></div>
 <p class="hint">ChatGPT si apre con le istruzioni già scritte: allega il PDF e invia. Su Gemini le istruzioni sono già copiate: tieni premuto nella casella, «Incolla», allega il PDF e invia.</p>
 <details class="xp"><summary>Vedi le istruzioni</summary><pre>${esc(PM.EXT_PROMPT)}</pre></details>
 <h4 class="sub">2 · Incolla qui la risposta</h4>
 <textarea id="piPaste" rows="5" placeholder="Copia la risposta dell'AI (il blocco di codice) e incollala qui"></textarea>
 <p class="hint" id="piErr" hidden></p>
 <div class="pbar"><button class="btn" id="piCheck">Controlla e continua</button><button class="btn line sm" id="piStop">Chiudi</button></div>
 <p class="hint xin">Oppure <button class="lnk" id="piInt">usa l'AI dell'app</button> (serve l'accesso con Google; poche letture al giorno).</p>`;
 $('#pdfImp').showModal();
}
/* apre ChatGPT (istruzioni nel link) o Gemini (istruzioni negli appunti) */
function xaiOpen(k){const p=PM.EXT_PROMPT;try{navigator.clipboard.writeText(p).catch(()=>{});}catch(e){}
 if(k==='gpt')window.open('https://chatgpt.com/?q='+encodeURIComponent(p),'_blank','noopener');
 else if(k==='gem')window.open('https://gemini.google.com/app','_blank','noopener');
 toast(k==='gpt'?'Allega il PDF e invia':k==='gem'?'Istruzioni copiate: incollale in Gemini e allega il PDF':'Istruzioni copiate');}
function piCheck(){const t=$('#piPaste').value,er=$('#piErr'),bad=m=>{er.innerHTML=m;er.hidden=false;};
 if(!t.trim())return bad('Incolla prima la risposta dell\'AI.');
 const j=PM.parsePasted(t);
 if(!j)return bad(/\{/.test(t)?'La risposta sembra interrotta a metà. Scrivi all\'AI <b>«continua»</b> e incolla qui anche il seguito, tutto insieme; oppure chiedile <b>«Rimandami il JSON completo in un unico blocco di codice»</b>.':'Non trovo il JSON nella risposta: copia il blocco di codice che ha scritto l\'AI.');
 if(j.format==='dieta-plan'){const e=planErrors(j);if(e.length)return bad('Questo piano ha dei problemi:<br>• '+e.map(esc).join('<br>• '));$('#pdfImp').close();addPlan(j,j.title||'Piano');return;}
 const raw=PM.clean(j);
 if(!raw.days.length)return bad('Nella risposta non trovo giorni con pasti e alimenti. Chiedi all\'AI di <b>«seguire esattamente la struttura indicata nelle istruzioni»</b>.');
 PI={raw,map:PM.defaultMap(raw),title:(raw.title&&!/^piano alimentare( personalizzato)?$/i.test(raw.title)?raw.title:(raw.author?'Piano '+raw.author.replace(/^dott\.?(ssa)?\s*/i,''):'Piano alimentare'))+(raw.date?' · '+raw.date:''),author:raw.author,notes:raw.notes,file:'risposta dell\'AI'};
 piOpen.clear();piOpen.add(0);piSave();renderPI();}
async function pdfStart(file){
 PM=PM||await import('./pdfimport.js');
 if(file.size>PM.MAX_MB*1024*1024){alert(`Il PDF è troppo grande (massimo ${PM.MAX_MB} MB).`);return;}
 const dlg=$('#pdfImp'), t0=Date.now(), job={stop:false};PI=job;
 $('#piBody').innerHTML=`<h3>📄 Leggo il PDF</h3><p><b>${esc(file.name)}</b></p><p class="hint">L'AI sta trascrivendo il piano, con tutte le alternative e le calorie stimate. Di solito ci vuole un minuto o due: puoi lasciare aperta questa finestra.</p><p class="pitime"><span class="spin"></span> <span id="piTime">0 s</span> <span id="piProg" class="hint"></span></p><div class="pbar"><button class="btn line sm" id="piStop">Annulla</button></div>`;
 dlg.showModal();
 const tick=setInterval(()=>{const e=$('#piTime');if(e)e.textContent=Math.round((Date.now()-t0)/1000)+' s';},1000);
 const prog=t=>{const n=(t.match(/"qty"/g)||[]).length,e=$('#piProg');if(e&&n)e.textContent=`· ${n} alimenti letti`;};
 try{const raw=await PM.extract(file,{onText:prog});if(job.stop)return;if(!raw.days.length)throw new Error('vuoto');
  PI={raw,map:PM.defaultMap(raw),title:(raw.title&&!/^piano alimentare( personalizzato)?$/i.test(raw.title)?raw.title:(raw.author?'Piano '+raw.author.replace(/^dott\.?(ssa)?\s*/i,''):file.name.replace(/\.pdf$/i,'')))+(raw.date?' · '+raw.date:''),author:raw.author,notes:raw.notes,file:file.name};
  piOpen.clear();piOpen.add(0);piSave();renderPI();}
 catch(e){if(job.stop)return;console.warn(e);dlg.close();PI=null;
  if(e.message==='vuoto')alert('Non ho trovato un piano alimentare in questo PDF.');
  else{const ai=await import('./ai.js');alert(ai.errText(e,'riprova più tardi o carica il piano come file'));}}
 finally{clearInterval(tick);}
}
const piKcalMiss=()=>PI.raw.days.reduce((a,d)=>a+d.meals.reduce((b,m)=>b+m.items.reduce((c,x)=>c+(x.free?0:x.options.filter(o=>o.kcal==null).length),0),0),0);
function renderPI(){
 const r=PI.raw, W=PM.WD, tpl=r.days.length!==7||r.days.some(d=>d.weekdays.length!==1)||new Set(PI.map).size!==7;
 const usedBy=i=>{const w=W.filter((x,j)=>PI.map[j]===i).map(x=>x[1].slice(0,3));return w.length?w.join(', '):'non usata';};
 const uOpt=u=>PM.UNITS.map(x=>`<option ${x===u?'selected':''}>${x}</option>`).join('');
 const miss=piKcalMiss(), box=$('#pdfImp'), top=box.scrollTop;
 $('#piBody').innerHTML=`<h3>📄 Controlla il piano</h3>
  <p class="hint">Letto da «${esc(PI.file)}». L'AI può sbagliare: controlla alimenti, quantità e calorie prima di salvare.${tpl?' Ogni giornata vale per tutti i giorni a cui la abbini: se la correggi, cambia in tutti.':''}</p>
  <div class="setrow"><label for="piT">Titolo</label><input id="piT" data-pif="title" maxlength="80" value="${esc(PI.title||'')}"></div>
  <div class="setrow"><label for="piA">Nutrizionista</label><input id="piA" data-pif="author" maxlength="80" value="${esc(PI.author||'')}"></div>
  ${tpl?`<h4 class="sub">📅 Che giornata fai ogni giorno</h4><p class="hint">Il PDF non è una settimana fissa: scegli quale giornata usare per ciascun giorno. Potrai sempre scambiare i giorni dal Piano.</p>
  <div class="pimap">${W.map((w,j)=>`<label><span>${w[1]}</span><select data-pimap="${j}">${r.days.map((d,i)=>`<option value="${i}" ${PI.map[j]===i?'selected':''}>${esc(d.name)}</option>`).join('')}</select></label>`).join('')}</div>`:''}
  <h4 class="sub">🍽️ ${tpl?'Giornate':'Giorni'}</h4>
  ${miss?`<p class="hint warnk">⚠️ ${miss} ${miss===1?'alimento è':'alimenti sono'} senza calorie (campo evidenziato): puoi scriverle o lasciarle vuote.</p>`:''}
  ${r.days.map((d,i)=>`<details class="ped pid" data-pid="${i}" ${piOpen.has(i)?'open':''}><summary><span>${esc(d.name)}</span><small>${tpl?usedBy(i)+' · ':''}${d.meals.length} pasti</small></summary>
   ${d.note?`<p class="hint">${esc(d.note)}</p>`:''}
   ${d.meals.map((m,mi)=>`<h5 class="pimeal">${esc(m.meal)}</h5>${m.items.map((c,ci)=>{const id=`${i}.${mi}.${ci}`;return`<div class="piitem"><div class="pihead"><b>${esc(c.label)}</b>${c.free?'<small>pasto libero</small>':c.options.length>1?`<small>${c.options.length} alternative</small>`:''}<button type="button" class="btn ghost sm" data-pidel="${id}" aria-label="Togli la voce">🗑️</button></div>
    ${c.free?'':c.options.map((o,oi)=>`<div class="piopt" data-po="${id}.${oi}"><input data-pk="name" value="${esc(o.name)}" aria-label="Alimento"><input data-pk="qty" type="number" min="0" step="any" value="${o.qty}" aria-label="Quantità"><select data-pk="unit" aria-label="Unità">${uOpt(o.unit)}</select><input data-pk="kcal" type="number" min="0" max="1500" class="${o.kcal==null?'miss':''}" value="${o.kcal==null?'':o.kcal}" placeholder="kcal" title="${o.unit==='g'||o.unit==='ml'?'kcal per 100 '+o.unit:'kcal per 1 '+o.unit}" aria-label="Calorie"><button type="button" class="btn ghost sm" data-podel aria-label="Togli l'alternativa">✕</button></div>`).join('')}
    ${c.note?`<p class="hint">${esc(c.note)}</p>`:''}</div>`;}).join('')}`).join('')}
  </details>`).join('')}
  <p class="hint">Calorie: per 100 g o 100 ml se l'unità è g o ml, altrimenti per 1 unità (pezzo, vasetto…).</p>
  <h4 class="sub">📝 Note del nutrizionista</h4><textarea data-pif="notes" rows="4" placeholder="facoltative">${esc(PI.notes||'')}</textarea>
  <div class="pbar"><button class="btn" id="piOk">💾 Salva il piano</button><button class="btn line sm" id="piLater">Continua dopo</button><button class="btn ghost sm" id="piDrop">Scarta</button></div>`;
 box.scrollTop=top;
}
const piAt=s=>{const [i,mi,ci,oi]=s.split('.').map(Number),m=PI.raw.days[i].meals[mi];return{m,c:m.items[ci],ci,oi,d:PI.raw.days[i],mi};};
const piPrune=({d,m,mi})=>{if(!m.items.length)d.meals.splice(mi,1);};
$('#shopList').addEventListener('toggle',e=>{if(e.target.id==='shopAlts')altOpen=e.target.open;},true);
$('#pdfImp').addEventListener('toggle',e=>{const d=e.target.closest&&e.target.closest('details.pid');if(d){const i=+d.dataset.pid;if(d.open)piOpen.add(i);else piOpen.delete(i);}},true);
$('#pdfImp').addEventListener('input',e=>{const el=e.target;if(!PI||!PI.raw)return;
 if(el.dataset.pif){PI[el.dataset.pif]=el.value;piSave();return;}
 const po=el.closest('[data-po]');if(!po||!el.dataset.pk)return;const{c,oi}=piAt(po.dataset.po),o=c.options[oi],k=el.dataset.pk;
 if(k==='name')o.name=el.value;
 if(k==='qty'&&+el.value>0)o.qty=+el.value;
 if(k==='kcal'){if(el.value===''||!(+el.value>=0))delete o.kcal;else o.kcal=Math.round(+el.value);el.classList.toggle('miss',o.kcal==null);}
 piSave();});
$('#pdfImp').addEventListener('change',e=>{const el=e.target;if(!PI||!PI.raw)return;
 if(el.dataset.pimap){PI.map[+el.dataset.pimap]=+el.value;piSave();renderPI();return;}
 const po=el.closest('[data-po]');if(po&&el.dataset.pk==='unit'){const{c,oi}=piAt(po.dataset.po);c.options[oi].unit=el.value;piSave();renderPI();}
 if(po&&el.dataset.pk==='name'&&!el.value.trim()){toast('Il nome non può restare vuoto');}});
$('#pdfImp').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.xai)xaiOpen(b.dataset.xai);
 if(b.id==='piCheck')piCheck();
 if(b.id==='piInt'){if(!SY||!SY.signedIn()){toast('Per l\'AI dell\'app accedi con Google (Impostazioni → Account)');return;}$('#pdfImp').close();$('#pdfFile').click();return;}
 if(b.id==='piStop'){if(PI)PI.stop=true;PI=null;$('#pdfImp').close();return;}
 if(!PI||!PI.raw)return;
 if(b.dataset.pidel!=null){const x=piAt(b.dataset.pidel);x.m.items.splice(x.ci,1);piPrune(x);piSave();renderPI();}
 if(b.dataset.podel!=null){const x=piAt(b.closest('[data-po]').dataset.po);x.c.options.splice(x.oi,1);if(!x.c.options.length){x.m.items.splice(x.ci,1);piPrune(x);}piSave();renderPI();}
 if(b.id==='piLater'){$('#pdfImp').close();toast('La ritrovi premendo di nuovo «Converti PDF»');}
 if(b.id==='piDrop'&&confirm('Scartare questo piano letto dal PDF?')){localStorage.removeItem(PI_KEY);PI=null;$('#pdfImp').close();}
 if(b.id==='piOk'){
  if(PI.raw.days.some(d=>d.meals.some(m=>m.items.some(c=>c.options.some(o=>!o.name.trim()))))){alert('C\'è un alimento senza nome: scrivilo o togli quella riga.');return;}
  const plan=PM.toPlan(PI.raw,PI.map,{title:(PI.title||'').trim(),author:(PI.author||'').trim(),notes:(PI.notes||'').trim()});
  const err=planErrors(plan);if(err.length){alert('Il piano non è ancora valido:\n\n• '+err.slice(0,8).join('\n• '));return;}
  $('#pdfImp').close();if(addPlan(plan,plan.title)){localStorage.removeItem(PI_KEY);PI=null;}}
});

/* ====== CONTROLLO PREFERENZE ↔ PIANO ======
   Le preferenze citano tipi e nomi di alimenti del piano: se il piano cambia, qui si vede cosa non combacia più */
function planTypes(){const m={},xn=new Set(XTRA.map(x=>x.name));DAYS.forEach(d=>Object.values(d.meals).forEach(cs=>cs.forEach(c=>{if(c.free)return;const t=m[c.t]=m[c.t]||{label:c.label,names:new Set()};c.opts.forEach(o=>{if(!xn.has(o[0]))t.names.add(o[0]);});})));return m;}
function checkPrefs(){
 const T=planTypes(), iss=[], sh=PREFS.shopping||{};
 Object.entries(sh.fixed||{}).forEach(([t,n])=>{if(!T[t])iss.push({k:'fixT',t,n});else if(!T[t].names.has(n))iss.push({k:'fixN',t,n,lab:T[t].label,ch:[...T[t].names]});});
 Object.entries(sh.rotate||{}).forEach(([t,r])=>{if(!T[t]){iss.push({k:'rotT',t});return;}if(!r.options)return;const miss=r.options.filter(n=>!T[t].names.has(n)),ch=[...T[t].names].filter(n=>!r.options.includes(n));if(miss.length)iss.push({k:'rotN',t,miss,ch,lab:T[t].label});});
 (PREFS.breakfastExtras||[]).forEach((x,i)=>{if(!(x.addTo||[]).some(t=>T[t]))iss.push({k:'xtra',i,n:x.name});});
 const noK=new Set();DAYS.forEach(d=>Object.values(d.meals).forEach(cs=>cs.forEach(c=>{if(!c.free)c.opts.forEach(o=>{if(optK(o)==null)noK.add(o[0]);});})));
 if(noK.size)iss.push({k:'noK',names:[...noK]});
 return iss;
}
const ISS_MAIN=i=>i.k==='fixN'||i.k==='rotN'||i.k==='xtra';
function renderPrefCheck(){
 const iss=checkPrefs(), q=s=>`«${esc(s)}»`;
 $('#prefCheck').innerHTML=(iss.some(ISS_MAIN)?'':`<p class="okline">✅ Le preferenze combaciano con il piano attivo.</p>`)+iss.map((i,n)=>{
  if(i.k==='fixN')return`<div class="issue"><p>🛒 Nella spesa ${q(i.lab.toLowerCase())} è sempre ${q(i.n)}, ma il piano non lo prevede più.</p><div class="acts"><select data-fixsel="${esc(i.t)}"><option value="">Nessuno fisso: ruota tra le opzioni</option>${i.ch.map(c=>`<option>${esc(c)}</option>`).join('')}</select><button class="btn sm" data-fixapply="${esc(i.t)}">Applica</button></div></div>`;
  if(i.k==='rotN')return`<div class="issue"><p>🔄 Nella rotazione di ${q(i.lab.toLowerCase())} ci sono alimenti che il piano non prevede più. Scegli con cosa sostituirli:</p>${i.miss.map(m=>`<div class="acts"><span>${q(m)} →</span><select data-rotsel="${esc(i.t)}" data-old="${esc(m)}"><option value="">Nessuno (toglilo)</option>${i.ch.map(c=>`<option>${esc(c)}</option>`).join('')}</select></div>`).join('')}<div class="acts" style="margin-top:6px"><button class="btn sm" data-rotfix="${esc(i.t)}">Applica</button></div></div>`;
  if(i.k==='xtra')return`<div class="issue"><p>☕ L'aggiunta a colazione ${q(i.n)} non ha dove andare in questo piano.</p><div class="acts"><button class="btn sm" data-xdel="${i.i}">Toglila</button></div></div>`;
  if(i.k==='fixT')return`<div class="issue info"><p>Preferenza per un tipo di alimento che questo piano non ha (${esc(i.t)}: ${q(i.n)}). Non fa nulla.</p><div class="acts"><button class="btn line sm" data-tdel="fixed|${esc(i.t)}">Rimuovi</button></div></div>`;
  if(i.k==='rotT')return`<div class="issue info"><p>Rotazione per un tipo di alimento che questo piano non ha (${esc(i.t)}). Non fa nulla.</p><div class="acts"><button class="btn line sm" data-tdel="rotate|${esc(i.t)}">Rimuovi</button></div></div>`;
  if(i.k==='noK')return`<div class="issue info"><p>Senza calorie note (${i.names.length}): ${i.names.slice(0,8).map(q).join(', ')}${i.names.length>8?'…':''}. Le kcal di questi alimenti non vengono contate.</p><div class="acts"><button class="btn line sm" data-tab="calorie">Aggiungile in Calorie</button></div></div>`;
 }).join('');
}
function renderWelcome(){const el=$('#welcome'),on=isExample(PLAN_REC);el.hidden=!on;if(!on)return;
 const logged=!!(SY&&SY.status().user);
 el.innerHTML=`<span>👋 <b>Benvenuto!</b> Questo è un <b>piano di esempio</b> per provare l'app. Carica il piano del tuo nutrizionista${logged?'':', oppure accedi con Google se hai già usato l\'app su un altro dispositivo'}.</span><span class="acts"><button class="btn sm" id="wPlan">Carica il mio piano</button>${logged?'':'<button class="btn line sm" id="wIn">🔑 Accedi con Google</button>'}</span>`;}
function renderPrefWarn(){renderWelcome();const n=checkPrefs().filter(ISS_MAIN).length;$('#prefWarn').hidden=!n;
 if(n)$('#prefWarn').innerHTML=`<span>⚠️ ${n===1?'Una preferenza non combacia':n+' preferenze non combaciano'} con il piano attivo: la spesa potrebbe non essere quella che ti aspetti.</span><button class="btn sm" id="prefGo">Rivedi</button>`;}
function changePrefs(f){const p=JSON.parse(JSON.stringify(PREFS));p.shopping=p.shopping||{};p.shopping.fixed=p.shopping.fixed||{};p.shopping.rotate=p.shopping.rotate||{};f(p);savePrefs(p);}
function savePrefs(p){writePrefs(p);reloadNoPrefs();}
function reloadNoPrefs(){if(new URLSearchParams(location.search).has('prefs')){const u=new URL(location.href);u.searchParams.delete('prefs');location.replace(u);}else location.reload();}
/* ====== EDITOR DELLE PREFERENZE ======
   Si lavora su una bozza (PD); «Salva» scrive le preferenze del piano attivo e ricarica l'app */
const PED_SKIP=['piattounico','libera'];
let PD=null, pdDirty=false;
const pdInit=()=>{PD=JSON.parse(JSON.stringify(PREFS));PD.shopping=PD.shopping||{};PD.shopping.fixed=PD.shopping.fixed||{};PD.shopping.rotate=PD.shopping.rotate||{};PD.breakfastExtras=PD.breakfastExtras||[];pdDirty=false;};
const pdTypes=()=>Object.entries(planTypes()).filter(([t,x])=>!PED_SKIP.includes(t)&&x.names.size>1);
const mealTypes=mk=>{const m=new Map();PLAN.days.forEach(d=>(d.meals[mk]||[]).forEach(c=>{if(!c.free&&!m.has(c.type))m.set(c.type,c.label);}));return m;};
let pxMeal='col';
const mealName=mk=>(MEALS.find(m=>m[0]===mk)||[,mk])[1];
const pxOpts=()=>[...mealTypes(pxMeal)].map(([t,l])=>`<label><input type="checkbox" data-pxt="${esc(t)}"> ${esc(l)}</label>`).join('');
const pdMode=t=>PD.shopping.fixed[t]!=null?'fix':PD.shopping.rotate[t]?'rot':'auto';
const rotList=(t,names)=>{const r=PD.shopping.rotate[t];return r&&r.options?r.options.filter(n=>names.includes(n)):[...names];};
function pdRotSet(t,names,list){const r=PD.shopping.rotate[t];if(!list.length)return false;
 if(list.length===names.length&&list.every((n,i)=>n===names[i]))delete r.options;else r.options=list;
 r.max=Math.min(Math.max(1,r.max||list.length),list.length);return true;}
function renderPrefEd(){
 if(!PD)pdInit();
 const q=s=>`«${esc(s)}»`, ct=mealTypes(pxMeal);
 const rows=pdTypes().map(([t,x])=>{const names=[...x.names], m=pdMode(t), id=esc(t);
  let sum='Automatico', body='';
  if(m==='fix'){const v=PD.shopping.fixed[t], ok=names.includes(v);sum='Sempre '+q(v)+(ok?'':' ⚠️');
   body=`<select data-pfix="${id}">${ok?'':`<option selected>${esc(v)}</option>`}${names.map(n=>`<option ${n===v?'selected':''}>${esc(n)}</option>`).join('')}</select>${ok?'':'<p class="hint">⚠️ Questo prodotto non è nel piano attivo: scegline un altro.</p>'}`;}
  if(m==='rot'){const r=PD.shopping.rotate[t], on=rotList(t,names), off=names.filter(n=>!on.includes(n)), mx=Math.min(r.max||on.length,on.length);
   sum=`A rotazione: ${on.length} ${on.length===1?'prodotto':'prodotti'}, al massimo ${mx} a settimana`;
   body=`<div class="pmax"><span>Prodotti diversi a settimana, al massimo</span><input type="number" min="1" max="${on.length}" value="${mx}" data-pmax="${id}"></div>
   <p class="hint">In ordine di preferenza. Togli la spunta a quello che non vuoi comprare.</p>
   ${on.map((n,i)=>`<label class="prow"><input type="checkbox" checked data-prot="${id}" data-n="${esc(n)}"><span>${esc(n)}</span><button type="button" class="btn line sm" data-pup="${id}" data-i="${i}" ${i?'':'disabled'} aria-label="Più in alto">↑</button></label>`).join('')}
   ${off.map(n=>`<label class="prow off"><input type="checkbox" data-prot="${id}" data-n="${esc(n)}"><span>${esc(n)}</span></label>`).join('')}`;}
  if(m==='auto')body=`<p class="hint">L'app sceglie un prodotto alla volta, preferendo quelli che hai già in lista: così compri meno cose diverse.</p>`;
  return`<details class="ped" data-pt="${id}" ${pdOpen.has(t)?'open':''}><summary><b>${esc(x.label)}</b><small>${sum}</small></summary>
   <div class="pmode">${[['auto','Automatico'],['fix','Sempre lo stesso'],['rot','A rotazione']].map(([k,l])=>`<label><input type="radio" name="pm-${id}" value="${k}" data-pmode="${id}" ${m===k?'checked':''}> ${l}</label>`).join('')}</div>${body}</details>`;}).join('');
 const xs=PD.breakfastExtras.map((x,i)=>`<div class="planrow"><span>${esc(x.name)}<small>${esc(mealName(x.meal||'col'))} · in alternativa a: ${(x.addTo||[]).map(t=>{const m=mealTypes(x.meal||'col');return esc(m.get(t)||t);}).join(', ')||'—'}${x.kcal100?` · ${x.kcal100} kcal/100 ${x.kcalBase==='ml'?'ml':'g'}${x.kcalSrc==='ai'?' (stima AI)':''}`:''}</small></span><button class="btn line sm" data-pxdel="${i}" aria-label="Togli">🗑️</button></div>`).join('');
 const opts=pxOpts(), mopts=MEALS.filter(([mk])=>mealTypes(mk).size).map(([mk,mn,ic])=>`<option value="${mk}" ${mk===pxMeal?'selected':''}>${ic||''} ${esc(mn)}</option>`).join('');
 $('#prefEd').innerHTML=`<div class="setrow"><label for="pName">Il tuo nome <small>(compare nel titolo della pagina)</small></label><input id="pName" maxlength="40" value="${esc(PD.name||'')}" placeholder="facoltativo"></div>
  <h4 class="sub">🛒 Spesa: quale prodotto scegliere</h4>
  <p class="hint">Vale per gli alimenti con più alternative, quando nel Piano non ne hai spuntata una.</p>
  ${rows||'<p class="hint">Il piano attivo non ha alimenti con alternative.</p>'}
  <h4 class="sub">➕ Aggiunte ai pasti</h4>
  <p class="hint">Un alimento che vuoi avere sempre come alternativa in un pasto. La quantità viene calcolata per dare le stesse calorie, in media, delle altre alternative.</p>
  ${xs||'<p class="hint">Nessuna aggiunta.</p>'}
  ${ct.size?`<details class="off"><summary>➕ Aggiungi un alimento</summary><div class="pxform">
   <input id="pxN" data-sug autocomplete="off" placeholder="Nome (es. Fette biscottate integrali)" maxlength="60">
   <div class="pxk"><input id="pxK" type="number" min="1" max="900" placeholder="kcal per 100 g"><button type="button" class="btn line sm" id="pxAI">✨ Stima con AI</button></div>
   <p class="hint" id="pxKi" hidden></p>
   <div class="pxm"><label for="pxM">Aggiungilo a</label><select id="pxM">${mopts}</select></div>
   <p class="hint">come alternativa a (la prima voce presente quel giorno):</p><div class="pxt">${opts}</div>
   <select id="pxC">${CAT_ORDER.map(c=>`<option ${c==='Colazione e dolci'?'selected':''}>${c}</option>`).join('')}</select>
   <button type="button" class="btn sm" id="pxAdd">Aggiungi</button></div></details>`:''}
  <div class="pbar"><button class="btn" id="pSave" ${pdDirty?'':'disabled'}>💾 Salva preferenze</button>${pdDirty?'<button class="btn line sm" id="pUndo">Annulla modifiche</button>':''}<button class="btn ghost sm" id="pReset">Ripristina le predefinite</button></div>
  ${pdDirty?'<p class="hint pdirty">Modifiche non ancora salvate.</p>':''}`;
}
/* stima kcal con Gemini: riempie il campo, l'utente controlla e conferma con Aggiungi */
let pxAI=null,pxAI0='g';
async function pxEstimate(n,fromAdd){const btn=$('#pxAI'),inf=$('#pxKi');
 btn.disabled=true;btn.textContent='⏳ Stima…';
 try{const ai=await import('./ai.js');const r=await ai.kcalEstimate(n);
  if($('#pxN').value.trim()!==n)return;
  $('#pxK').value=r.kcal100;pxAI={for:n,kcal100:r.kcal100};pxAI0=r.base;
  inf.hidden=false;inf.textContent=`✨ Stima AI: ${r.kcal100} kcal per 100 ${r.base} (${r.name}, affidabilità ${r.conf}). Controlla, correggi se hai l'etichetta${fromAdd?' e premi di nuovo Aggiungi':''}.`;}
 catch(e){console.warn(e);const ai=await import('./ai.js').catch(()=>null);toast(ai?ai.errText(e):'Stima AI non riuscita: scrivi le kcal a mano');}
 finally{const b=$('#pxAI');if(b){b.disabled=false;b.textContent='✨ Stima con AI';}}}
const pdOpen=new Set();
const pdTouch=()=>{pdDirty=true;renderPrefEd();};
$('#prefEd').addEventListener('toggle',e=>{const d=e.target.closest&&e.target.closest('details.ped');if(d){if(d.open)pdOpen.add(d.dataset.pt);else pdOpen.delete(d.dataset.pt);}},true);
$('#prefEd').addEventListener('input',e=>{if(e.target.id==='pxN'||e.target.id==='pxK'){if(e.target.id==='pxN')pxAI=null;else if(pxAI&&+e.target.value!==pxAI.kcal100)pxAI=null;const i=$('#pxKi');if(i&&!pxAI)i.hidden=true;}
 if(e.target.id==='pName'){PD.name=e.target.value.trim();if(!pdDirty){pdDirty=true;$('#pSave').disabled=false;}}});
$('#prefEd').addEventListener('change',e=>{const el=e.target, d=el.dataset, T=planTypes();
 if(d.pmode){const t=d.pmode,names=[...T[t].names];delete PD.shopping.fixed[t];delete PD.shopping.rotate[t];
  if(el.value==='fix')PD.shopping.fixed[t]=names[0];if(el.value==='rot')PD.shopping.rotate[t]={max:Math.min(3,names.length)};pdOpen.add(t);pdTouch();}
 if(d.pfix){PD.shopping.fixed[d.pfix]=el.value;pdTouch();}
 if(d.pmax){const t=d.pmax,r=PD.shopping.rotate[t],n=rotList(t,[...T[t].names]).length;r.max=Math.min(Math.max(1,Math.round(+el.value)||1),n);pdTouch();}
 if(d.prot){const t=d.prot,names=[...T[t].names],list=rotList(t,names);
  const nl=el.checked?[...list,d.n]:list.filter(n=>n!==d.n);
  if(!pdRotSet(t,names,nl)){el.checked=true;toast('Lascia almeno un prodotto');return;}pdTouch();}
});
/* reparto della spesa proposto: quello della voce scelta (si può cambiare) */
$('#prefEd').addEventListener('change',e=>{const el=e.target,c=$('#pxC');
 if(el.id==='pxM'){pxMeal=el.value;const w=$('#prefEd .pxt');if(w)w.innerHTML=pxOpts();if(c)c.value=pxMeal==='col'?'Colazione e dolci':'Altro';}
 if(el.dataset.pxt&&el.checked&&c&&CAT_ORDER.includes(SHOP_CAT[el.dataset.pxt]))c.value=SHOP_CAT[el.dataset.pxt];});
$('#prefEd').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.pup){e.preventDefault();const t=d.pup,names=[...planTypes()[t].names],l=rotList(t,names),i=+d.i;[l[i-1],l[i]]=[l[i],l[i-1]];pdRotSet(t,names,l);pdTouch();}
 if(d.pxdel){PD.breakfastExtras.splice(+d.pxdel,1);pdTouch();}
 if(b.id==='pxAdd'){const n=$('#pxN').value.trim(),k=+$('#pxK').value,to=$$('[data-pxt]').filter(x=>x.checked).map(x=>x.dataset.pxt);
  if(!n){toast('Scrivi il nome');return;}if(!to.length){toast('Scegli a cosa farlo da alternativa');return;}
  if(PD.breakfastExtras.some(x=>x.name.toLowerCase()===n.toLowerCase()&&(x.meal||'col')===pxMeal)){toast('C\'è già');return;}
  {const T=planTypes();if(to.some(t=>T[t]&&[...T[t].names].some(x=>x.toLowerCase()===n.toLowerCase()))){toast('È già tra le alternative del piano');return;}}
  const known=typeof KCAL[n]==='number';
  if(!known&&!(k>0)){const m=foodBest(n);if(m&&typeof m.k==='number'&&m.k>0){$('#pxK').value=m.k;const x=$('#pxKi');x.hidden=false;x.textContent=`📚 Dalla banca dati: ${m.k} kcal per 100 ${m.u==='ml'?'ml':'g'} (${m.n}). Controlla e premi di nuovo Aggiungi.`;return;}
   if(SY&&SY.signedIn()){pxEstimate(n,true);return;}toast('Non è nella banca dati: scrivi le kcal per 100 g dall\'etichetta (o accedi con Google per la stima AI)');return;}
  const short=n.split(' ').slice(0,2).join(' ').replace(/\s+(di|da|al|alla|allo|ai|con|e|in)$/i,'');
  const ai=pxAI&&pxAI.for===n&&pxAI.kcal100===k;pxAI=null;
  PD.breakfastExtras.push(Object.assign({name:n,cat:$('#pxC').value,addTo:to},pxMeal!=='col'?{meal:pxMeal}:{},{labelSuffix:' o '+short.toLowerCase(),round:5},k>0&&!known?{kcal100:k}:{},k>0&&!known&&ai?{kcalSrc:'ai'}:{},k>0&&!known&&ai&&pxAI0==='ml'?{kcalBase:'ml'}:{}));pdTouch();}
 if(b.id==='pxAI'){const n=$('#pxN').value.trim();if(!n){toast('Scrivi prima il nome');return;}
  if(typeof KCAL[n]==='number'){toast(`L'app lo conosce già: ${KCAL[n]} kcal per 100 g`);return;}pxEstimate(n,false);}
 if(b.id==='pUndo'){pdInit();renderPrefEd();}
 if(b.id==='pSave'){const p=JSON.parse(JSON.stringify(PD));if(!p.name)delete p.name;savePrefs(p);}
 if(b.id==='pReset'&&confirm('Tornare alle preferenze predefinite per questo piano? Le tue scelte qui sopra si perdono.')){clearPrefs();reloadNoPrefs();}
});


/* ====== ACCOUNT (Firebase, caricato a parte: se manca la rete l'app funziona lo stesso) ====== */
let SY=null, syState='', syErr=null;
function renderAccount(){
 const el=$('#acct');if(!el)return;
 if(!SY){el.innerHTML=`<p class="hint">${navigator.onLine?'Sto caricando l\'accesso…':'Senza connessione non puoi accedere: l\'app funziona lo stesso e salva i dati su questo dispositivo.'}</p>`;return;}
 const st=SY.status(), u=st.user;
 if(!u){el.innerHTML=`<p class="hint">Accedi con Google per salvare piani, scelte e diario nel cloud e ritrovarli su telefono e computer. Senza accesso l'app funziona lo stesso, solo su questo dispositivo.</p><div class="bkrow"><button class="btn sm" id="acIn">🔑 Accedi con Google</button></div>`;return;}
 const when=st.at?new Date(st.at).toLocaleString('it-IT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'mai';
 const stTxt=syState==='sync'?'⏳ Sincronizzazione in corso…':syState==='error'?`⚠️ Ultima sincronizzazione non riuscita${navigator.onLine?'':' (sei offline)'}: riprovo da solo.`:`✅ Sincronizzato · ${when}`;
 el.innerHTML=`<div class="acrow">${u.photo?`<img src="${esc(u.photo)}" alt="" referrerpolicy="no-referrer">`:'<span class="av">👤</span>'}<span><b>${esc(u.name||u.email)}</b><small>${esc(u.email||'')}</small></span></div>
  <p class="hint">${stTxt}</p>
  <div class="bkrow"><button class="btn ghost sm" id="acSync">🔄 Sincronizza ora</button><button class="btn line sm" id="acOut">Esci</button></div>
  <details class="off"><summary>Cancella i miei dati dal cloud</summary><p class="hint">Elimina dal cloud piani, scelte e diario e chiude il tuo account in questa app. I dati su questo dispositivo restano (puoi farne un backup).</p><button class="btn line sm" id="acDel">🗑️ Cancella dal cloud</button></details>`;
}
function onSync(ev){syState=ev;if(ev==='choose'&&!$('#syncChoice').open)$('#syncChoice').showModal();
 if(ev==='copy'&&confirm('Hai cambiato account e questo account non ha ancora dati nel cloud. Copiarci i dati di questo dispositivo?'))SY.run('device');if(ev==='in'||ev==='out')renderBackup();renderAccount();renderWelcome();}
import('./sync.js').then(async m=>{SY=m;window.addEventListener('dieta:changed',()=>m.changed());await m.start(onSync);renderAccount();renderWelcome();})
 .catch(e=>{console.warn('Accesso non disponibile:',e);renderAccount();});
async function acAction(id){
 try{
  if(id==='acIn'){await SY.signIn();}
  if(id==='acSync'){const r=await SY.run();if(r.ok&&!r.choose&&!r.queued&&!r.pulled)toast('Dati sincronizzati');}
  if(id==='acOut'){if(!confirm('Uscire dall\'account? I dati restano nel cloud.'))return;const saved=await SY.signOut();
   if(confirm((saved?'':'⚠️ Le ultime modifiche NON sono state salvate nel cloud (connessione assente?): se cancelli, le perdi.\n\n')+'Vuoi cancellare anche i dati da questo dispositivo? Fallo se il dispositivo non è tuo.\n\nOK = cancella da qui · Annulla = tienili')){window.dietaFrozen=true;['dietaApp.v1','dietaApp.plans','dietaApp.prefs'].forEach(k=>localStorage.removeItem(k));location.reload();}else{renderAccount();toast('Sei uscito');}}
  if(id==='acDel'){if(!confirm('Cancellare tutti i tuoi dati dal cloud e chiudere l\'account? Non si può annullare.'))return;await SY.deleteCloud();renderAccount();toast('Dati cancellati dal cloud');}
  if(id==='scCloud'||id==='scDevice'){$('#syncChoice').close();const r=await SY.run(id==='scCloud'?'cloud':'device');if(r.ok&&!r.pulled)toast('Dati di questo dispositivo salvati nel cloud');}
 }catch(e){console.error(e);const c=e&&e.code||'';
  toast(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request'?'Accesso annullato':c==='auth/unauthorized-domain'?'Questo indirizzo non è autorizzato in Firebase':c==='auth/network-request-failed'?'Serve la connessione':'Qualcosa non ha funzionato, riprova');renderAccount();}
}

/* ====== BACKUP ====== */
function renderBackup(){$('#bkLead').textContent=SY&&SY.status().user?'I dati sono salvati su questo dispositivo e nel cloud. Il backup resta utile come copia di sicurezza da tenere tu.':'Piani, preferenze, spunte, diario e lista sono salvati solo in questo browser. Fai un backup ogni tanto, oppure accedi con Google qui sopra.';$('#bkInfo').textContent=S.lastBackup?`Ultimo backup: ${new Date(S.lastBackup).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'})}.`:'Non hai ancora fatto un backup.';}
function exportBackup(){
 S.lastBackup=new Date().toISOString();save();
 const name=`dieta-backup-${isoOf(new Date())}.json`, txt=JSON.stringify({app:'dietaApp',v:2,date:S.lastBackup,data:S,plans:readPlans(),prefs:readLocalPrefs()});
 const f=new File([txt],name,{type:'application/json'});
 if(matchMedia('(pointer:coarse)').matches&&navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f],title:'Backup dieta'}).catch(()=>{});
 else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
 renderBackup();toast('Backup creato');
}
function importBackup(file){const fr=new FileReader();fr.onload=()=>{let j;try{j=JSON.parse(fr.result);}catch(e){toast('File non valido');return;}
 const d=j&&['dietaApp','dietaMatteo'].includes(j.app)?j.data:j;if(!d||typeof d!=='object'||!('picks' in d||'diary' in d)){toast('Questo file non è un backup della dieta');return;}
 const when=j.date?new Date(j.date).toLocaleDateString('it-IT',{day:'numeric',month:'long',year:'numeric'}):'';
 if(!confirm(`Sostituire i dati di questo dispositivo con il backup${when?' del '+when:''}? Spunte, diario e lista attuali verranno sostituiti${j.plans?', insieme ai piani':''}.`))return;
 if(window.dietaFrozen)return;localStorage.setItem(LS,JSON.stringify(d));window.dispatchEvent(new Event('dieta:changed'));if(j.plans&&Array.isArray(j.plans.list)&&j.plans.list.length)writePlans(j.plans);if(j.prefs&&j.prefs.format==='dieta-prefs')writePrefs(j.prefs);else if(j.v>=2)clearPrefs();location.reload();};fr.readAsText(file);}

/* ====== SPESA ====== */
/* settimana della spesa: 0 = questa, 1 = la prossima... */
let shopWk=0;
const shopIsos=()=>wkIsos(addDays(todayIso(),7*shopWk)).filter(iso=>S.shopDays.includes(wdOf(iso).k));
/* in negozio cotte, crude o per minestra sono le stesse verdure */
const shopName=n=>{n=n.replace(' (per minestra)','');return/^Misto di verdure (cotte|crude)$/.test(n)?'Verdure di stagione':n;};
function shopItems(){
 const map=new Map();
 const add=(n,cat,src,t)=>{n=shopName(n);if(!CAT_ORDER.includes(cat))cat='Altro';const e=map.get(n)||{key:n,n,cat,src:[],t};if(!e.src.includes(src))e.src.push(src);map.set(n,e);};
 shopIsos().map(iso=>({...dayOf(iso),iso,n:wdOf(iso).n})).forEach(d=>MEALS.forEach(([mk,mn])=>(d.meals[mk]||[]).forEach((c,i)=>{
  if(c.free)return;const cat=SHOP_CAT[c.t]||'Altro', src=`${d.n.slice(0,3)} ${mn.toLowerCase()}`;
  const o=c.opts[pickOf(pkey(d.iso,mk,i),c)];
  (o[3]||[[o[0],o[1],o[2]]]).forEach(b=>add(b[0],b[3]||cat,src,o[3]?'':c.t));
 })));
 S.custom.forEach((c,i)=>map.set('custom|'+i,{key:'custom|'+i,n:c.n,cat:c.cat||'Altro',src:['aggiunto da te'],custom:i}));
 return[...map.values()].filter(e=>!S.hidden[e.key]);
}
/* "Merluzzo o Nasello" in negozio sono due prodotti diversi */
const altSplit=n=>/^[A-ZÀ-Ü][\wà-ü]+ o [A-ZÀ-Ü][\wà-ü]+$/.test(n)?n.split(' o '):[n];
/* sottogruppi della spesa = voci del piano (Carne fresca, Carne conservata, Pesce fresco...).
   Ogni prodotto, in lista o alternativo, si spunta per conto suo. */
let _nt=null;
function nameTypes(){const ids=[...new Set([PLAN_REC.id,...shopIsos().map(i=>ctxAt(i).id)])],key=ids.join();if(_nt&&_nt.key===key)return _nt;const t=new Map(),lab={};
 ids.flatMap(id=>ctxOf(id).DAYS).forEach(d=>Object.values(d.meals).forEach(cs=>cs.forEach(c=>{if(c.free)return;(lab[c.t]=lab[c.t]||{})[c.label]=(lab[c.t][c.label]||0)+1;
  c.opts.forEach(o=>{if(!o[3])altSplit(shopName(o[0])).concat(shopName(o[0])).forEach(n=>{if(!t.has(n))t.set(n,c.t);});});})));
 const GEN={snack:'Snack',yogurtpro:'Yogurt proteici',yogurt:'Yogurt',formaggio:'Formaggi e latticini',fruttasecca:'Frutta secca',dolce:'Dolci'};
 const tl=Object.fromEntries(Object.entries(lab).map(([k,v])=>[k,Object.keys(v).length>1&&GEN[k]?GEN[k]:Object.entries(v).sort((x,y)=>y[1]-x[1])[0][0]]));
 return _nt={key,t,tl};}
let panAlts=[];
function shopGroups(all,every=all){const {t:NT,tl}=nameTypes(), G=new Map();panAlts=[];
 const grp=(cat,ty)=>{const k=cat+'|'+ty;if(!G.has(k))G.set(k,{cat,t:ty,label:tl[ty]||'',items:[],alts:[]});return G.get(k);};
 all.forEach(i=>grp(i.cat,i.custom!=null?'_mine':NT.get(i.n)||i.t||'_').items.push(i));
 const seen=new Set(every.map(i=>i.n));
 shopIsos().map(iso=>({...dayOf(iso),iso})).forEach(d=>MEALS.forEach(([mk])=>(d.meals[mk]||[]).forEach((c,i)=>{
  if(c.free||c.opts.length<2)return;const cat=SHOP_CAT[c.t]||'Altro';
  c.opts.forEach(o=>(o[3]||[[o[0],o[1],o[2]]]).forEach(b=>altSplit(shopName(b[0])).forEach(n=>{if(seen.has(n)||S.hidden[n])return;seen.add(n);const bc=CAT_ORDER.includes(b[3]||cat)?(b[3]||cat):'Altro';grp(bc,NT.get(n)||c.t).alts.push(n);})));})));
 const by={};[...G.values()].forEach(g=>{g.alts.sort((x,y)=>x.localeCompare(y));(by[g.cat]=by[g.cat]||[]).push(g);});
 /* i gruppi con un solo prodotto e senza alternative vanno insieme in cima al reparto, senza titolo */
 Object.keys(by).forEach(c=>{const l=by[c],one=l.filter(g=>g.items.length+g.alts.length<2&&g.t!=='_mine'),rest=l.filter(g=>!one.includes(g)).sort((x,y)=>(x.t==='_mine')-(y.t==='_mine')||x.label.localeCompare(y.label));
  by[c]=(one.length?[{cat:c,t:'_',label:'',items:one.flatMap(g=>g.items),alts:one.flatMap(g=>g.alts)}]:[]).concat(rest);
  if(by[c].length===1)by[c][0].label='';});
 return by;}
const altB=n=>(S.shopLog[shopDate]||[]).some(x=>x.n===n);
let altOpen=false;
let shopDate=isoOf(new Date());
const sdFmt=iso=>dateOf(iso).toLocaleDateString('it-IT',{weekday:'short',day:'numeric',month:'short'});
const bought=i=>(S.shopLog[shopDate]||[]).some(x=>x.n===i.n);
const lastBuy=i=>Object.keys(S.shopLog).filter(k=>k!==shopDate&&S.shopLog[k].some(x=>x.n===i.n)).sort().pop();
function shopMark(key,on,acat){const it=key.startsWith('alt|')?{n:key.slice(4),cat:acat||'Altro'}:shopItems().find(i=>i.key===key)||{n:(S.custom[+key.split('|')[1]]||{}).n||key,cat:'Altro'};
 const l=(S.shopLog[shopDate]||[]).filter(x=>x.n!==it.n);if(on)l.push({n:it.n,cat:it.cat});
 if(l.length)S.shopLog[shopDate]=l;else delete S.shopLog[shopDate];
 save();renderShop();}
function renderShopHist(){const ds=Object.keys(S.shopLog||{}).filter(k=>S.shopLog[k].length).sort().reverse();
 $('#shopHistBox').hidden=!ds.length;
 $('#shopHist').innerHTML=ds.map(k=>{const l=S.shopLog[k];return`<details class="shist"><summary><b>${esc(sdFmt(k))}</b> · ${l.length} ${l.length===1?'prodotto':'prodotti'}${k===shopDate?' · <em>in corso</em>':''}</summary><ul>${catOrd().map(c=>l.filter(x=>x.cat===c).map(x=>`<li>${esc(x.n)}</li>`).join('')).join('')}${l.filter(x=>!catOrd().includes(x.cat)).map(x=>`<li>${esc(x.n)}</li>`).join('')}</ul><div class="tools"><button class="btn line sm" data-sdgo="${k}">Aggiungi a questa spesa</button><button class="btn line sm" data-sldel="${k}">Elimina</button></div></details>`;}).join('');}
const srcFmt=s=>s.length<=3?s.join(' · '):`${s.length} pasti: ${[...new Set(s.map(x=>x.split(' ')[0]))].join(', ')}`;
/* due passi: 1) scegli cosa comprare (per la spesa del giorno scelto), 2) lista da depennare al supermercato */
const shopSel=()=>S.shopSel[shopDate]||{};
const isPick=(n,plan)=>{const v=shopSel()[n];return v==null?plan:!!v;};
function shopModel(){const all=shopItems(), GB=shopGroups(all,all), list=[];
 Object.values(GB).flat().forEach(g=>{g.items.forEach(i=>{if(isPick(i.n,true))list.push({n:i.n,cat:g.cat,src:i.src,key:i.key,custom:i.custom});});
  g.alts.forEach(n=>{if(isPick(n,false))list.push({n,cat:g.cat,src:[],alt:true});});});
 return{all,GB,list};}
function renderShop(){
 const view=S.shopView==='lista'?'lista':'scegli', sw=wkIsos(addDays(todayIso(),7*shopWk)), f=x=>dateOf(x).toLocaleDateString('it-IT',{day:'numeric',month:'short'});
 const {GB,list}=shopModel(), done=list.filter(bought).length, nAll=Object.values(GB).flat().reduce((n,g)=>n+g.items.length+g.alts.length,0);
 $$('#shopSeg [data-sview]').forEach(x=>x.classList.toggle('on',x.dataset.sview===view));$('#shopN').textContent=list.length?`(${list.length})`:'';
 $('#shopPick').hidden=view!=='scegli';$('#shopGo').hidden=view!=='lista';$('#shopHistBox').hidden=true;
 $('#shopWkLbl').textContent=(shopWk===0?'Questa settimana':shopWk===1?'Settimana prossima':shopWk===-1?'Settimana scorsa':'Settimana')+` · ${f(sw[0])} – ${f(sw[6])}`;
 $('#shopDays').innerHTML=sw.map(iso=>{const k=wdOf(iso).k;return`<button class="chip ${S.shopDays.includes(k)?'on':''}" data-sday="${esc(k)}"><span>${esc(wdOf(iso).n.slice(0,3))}</span><small>${dateOf(iso).getDate()}</small></button>`;}).join('');
 if(!$('#catEdit').hidden)renderCatEdit();
 $$('.sDateLbl').forEach(x=>x.textContent=sdFmt(shopDate));
 $('#sDate').value=shopDate;$('#sToday').hidden=shopDate===isoOf(new Date());
 const hiddenN=Object.keys(S.hidden).length;$('#restoreHidden').hidden=!hiddenN;$('#restoreHidden').textContent=`Ripristina ${hiddenN} voci nascoste`;
 if(view==='scegli'){
  $('#shopCount').textContent=`${list.length} da comprare`;$('#shopBar').style.width=nAll?`${list.length/nAll*100}%`:'0';
  if(!S.shopDays.length&&!S.custom.length){$('#shopList').innerHTML='<p class="empty">Seleziona almeno un giorno per vedere gli alimenti del piano.</p>';return;}
  const row=(n,plan,small,hk)=>{const on=isPick(n,plan);return`<label class="item pick ${on?'sel':''}"><input type="checkbox" data-sel="${esc(n)}" data-plan="${plan?1:''}" ${on?'checked':''}><span class="nm">${esc(n)}<small>${small}</small></span>${hk?`<button class="x" data-hide="${esc(hk)}" aria-label="Nascondi">×</button>`:''}</label>`;};
  $('#shopList').innerHTML=catOrd().map(cat=>{const gs=GB[cat]||[];if(!gs.length)return'';
   return`<section class="cat"><h4>${CAT_ICON[cat]} ${cat}</h4>${gs.map(g=>`<div class="sgrp">${g.label?`<h5>${esc(g.t==='_mine'?'Aggiunti da te':g.label)}</h5>`:''}${[...g.items].sort((a,b)=>a.n.localeCompare(b.n)).map(i=>row(i.n,true,`nel piano: ${esc(srcFmt(i.src))}`,i.key)).join('')}${g.alts.map(n=>row(n,false,`in alternativa${lastBuy({n})?` · ultima volta ${esc(sdFmt(lastBuy({n})))}`:''}`,n)).join('')}</div>`).join('')}</section>`;}).join('')
   +(list.length?`<button class="btn wide" data-sview="lista">Vai alla lista (${list.length}) →</button>`:'');
  return;}
 /* lista */
 renderShopHist();
 $('#shopCount').textContent=list.length?`${done}/${list.length} presi`:'';$('#shopBar').style.width=list.length?`${done/list.length*100}%`:'0';
 if(!list.length){$('#shopList').innerHTML='<p class="empty">La lista è vuota: torna a «Scegli cosa comprare» e seleziona gli alimenti.</p>';return;}
 $('#shopList').innerHTML=catOrd().map(cat=>{const its=list.filter(i=>i.cat===cat).sort((a,b)=>bought(a)-bought(b)||a.n.localeCompare(b.n));if(!its.length)return'';
  return`<section class="cat"><h4>${CAT_ICON[cat]} ${cat}</h4>${its.map(i=>`<label class="item ${bought(i)?'done':''}"><input type="checkbox" data-check="${esc(i.custom!=null?i.key:'alt|'+i.n)}" data-acat="${esc(cat)}" ${bought(i)?'checked':''}><span class="nm">${esc(i.n)}<small>${i.alt?'in alternativa':esc(srcFmt(i.src))}</small></span>${i.custom!=null?`<button class="x" data-hide="${esc(i.key)}" aria-label="Elimina">×</button>`:''}</label>`).join('')}</section>`;}).join('');
}
function shopText(){const {list}=shopModel(), L=list.filter(i=>!bought(i));return'🛒 Lista della spesa\n'+catOrd().map(c=>{const its=L.filter(i=>i.cat===c);return its.length?`\n${c}\n`+its.map(i=>`☐ ${i.n}`).join('\n'):'';}).join('\n');}

/* ====== IMPOSTAZIONI GRAFICHE ====== */
function renderSettings(){
 const u=Object.assign({},UI_DEF,S.ui);
 $$('.set [data-set]').forEach(el=>{const k=el.dataset.set;
  if(k==='pal')el.innerHTML=Object.entries(PAL).map(([v,p])=>`<button data-v="${v}" class="${u.pal===v?'on':''}" aria-pressed="${u.pal===v}"><i style="background:linear-gradient(135deg,${p.l[0]} 50%,${p.d[0]} 50%)"></i>${p.n}</button>`).join('');
  else if(k==='font')el.innerHTML=Object.entries(FONTS).map(([v,f])=>`<button data-v="${v}" class="${u.font===v?'on':''}" style="font-family:${f[1].replace(/"/g,"'")}">${f[0]}</button>`).join('');
  else el.innerHTML=UI_OPT[k].map(([v,n])=>`<button data-v="${v}" class="${u[k]===v?'on':''}">${n}</button>`).join('');});
}
function setUI(k,v){S.ui=Object.assign({},S.ui,{[k]:v});save();applyUI(S.ui);renderSettings();}
/* ====== EVENTI ====== */
function setTab(t){S.tab=t;save();$$('.tab').forEach(b=>b.classList.toggle('on',b.dataset.tab===t));$$('main > section').forEach(s=>s.hidden=s.id!==t);if(t==='spesa')renderShop();if(t==='diario')renderDiary();if(t==='calorie')renderCalorie();if(t==='impost'){renderAccount();renderSettings();renderPlans();renderPrefCheck();renderPrefEd();renderBackup();}if(t==='piano')renderPrefWarn();if(t==='misure')MS.render();window.scrollTo({top:0});}
document.addEventListener('click',e=>{
 const b=e.target.closest('button,[data-tab]');if(!b)return;
 if(b.dataset.tab)setTab(b.dataset.tab);
 if(b.dataset.v&&b.closest('[data-set]'))setUI(b.closest('[data-set]').dataset.set,b.dataset.v);
 if(b.id==='setBtn')setTab('impost');
 if(b.closest('#misure,#msDlg'))MS.onClick(b);
 if(b.id==='rpOpen')REP.show();
 if(b.id==='themeBtn')setUI('theme',document.documentElement.dataset.theme==='dark'?'light':'dark');
 if(b.id==='uiReset'){S.ui={};save();applyUI(S.ui);renderSettings();toast('Grafica ripristinata');}
 if(b.dataset.day){S.day=b.dataset.day;save();renderDays();renderPlan();}
 if(b.dataset.dmove){S.day=addDays(S.day,+b.dataset.dmove);save();renderDays();renderPlan();}
 if(b.id==='goToday'){S.day=todayIso();save();renderDays();renderPlan();}
 if(b.dataset.mplan||b.dataset.mskip){const mk=b.dataset.mplan||b.dataset.mskip;regMeal(S.day,mk,b.dataset.mplan?true:'skip');save();rerender();toast(b.dataset.mplan?'Pasto segnato nel diario':'Pasto saltato: non conta nel diario');}
 if(b.dataset.mclr){regMeal(S.day,b.dataset.mclr,false);save();rerender();}
 if(b.dataset.ldel){const l=dLog(S.day);l.splice(+b.dataset.ldel,1);if(!l.length)delete S.diary[S.day];snapDay(S.day);save();rerender();}
 if(b.dataset.recipe)openRecipe(b.dataset.recipe);
 if(b.dataset.sday){const k=b.dataset.sday;S.shopDays=S.shopDays.includes(k)?S.shopDays.filter(x=>x!==k):[...S.shopDays,k];save();renderShop();}
 if(b.dataset.altadd){e.preventDefault();const n=b.dataset.altadd;if(!S.custom.some(c=>c.n===n))S.custom.push({n,cat:b.dataset.acat||'Altro'});altOpen=true;save();renderShop();toast(`${n}: messo in lista`);}
 if(b.dataset.pantry){e.preventDefault();const k=b.dataset.pantry;if(S.pantry[k]===shopDate){delete S.pantry[k];toast('Rimesso nella lista');}else{S.pantry[k]=shopDate;delete S.checked[k];toast('Spostato in dispensa');}save();renderShop();}
 if(b.dataset.cmv)moveCat(b.dataset.cmv,+b.dataset.dir);
 if(b.id==='catBtn'){$('#catEdit').hidden=!$('#catEdit').hidden;renderCatEdit();}
 if(b.id==='catDone')$('#catEdit').hidden=true;
 if(b.id==='catReset'){S.catOrder=null;save();renderShop();}
 if(b.dataset.wk){wkOff=Math.max(0,wkOff+ +b.dataset.wk);renderWeek();}
 if(b.dataset.wgo){diaryDate=b.dataset.wgo;setTab('diario');}
 if(['acIn','acSync','acOut','acDel','scCloud','scDevice'].includes(b.id)){acAction(b.id);return;}
 if(b.id==='bkExp')exportBackup();
 if(b.id==='planImp')$('#planFile').click();
 if(b.id==='planPdf')pdfClick();
 if(b.id==='wIn'){acAction('acIn');return;}
 if(b.id==='wPlan'){setTab('impost');const p=$('#planSet');p.scrollIntoView({behavior:'smooth',block:'start'});p.classList.add('flash');setTimeout(()=>p.classList.remove('flash'),2200);toast('Carica il file del piano: JSON oppure PDF');}
 if(b.id==='planExp')exportPlan();
 if(b.closest('[data-fiso]')&&(b.dataset.fadd!=null||b.dataset.fdel!=null||b.dataset.fown!=null||b.dataset.freg!=null)){freeAct(b);return;}
 if(b.dataset.pres)resumePlan(b.dataset.pres);
 if(b.dataset.cedit)editStart(b.dataset.cedit);
 if(b.dataset.cdel)delStart(b.dataset.cdel);
 if(b.dataset.pview){pvId=b.dataset.pview;pvDay=todayIdx();renderPV();$('#planView').showModal();}
 if(b.dataset.pvd!=null){pvDay=+b.dataset.pvd;renderPV();}
 if(b.id==='pvClose')$('#planView').close();
 if(b.dataset.pdel)deletePlan(b.dataset.pdel);
 if(b.id==='prefGo'){setTab('impost');$('#planSet').scrollIntoView({behavior:'smooth'});}
 if(b.dataset.fixapply){const t=b.dataset.fixapply,v=$(`[data-fixsel="${CSS.escape(t)}"]`).value;changePrefs(p=>{if(v)p.shopping.fixed[t]=v;else delete p.shopping.fixed[t];});}
 if(b.dataset.rotfix){const t=b.dataset.rotfix,sub=Object.fromEntries($$(`[data-rotsel="${CSS.escape(t)}"]`).map(x=>[x.dataset.old,x.value]));changePrefs(p=>{const r=p.shopping.rotate[t];const o=[];(r.options||[]).forEach(n=>{const v=n in sub?sub[n]:n;if(v&&!o.includes(v))o.push(v);});if(o.length)r.options=o;else delete r.options;});}
 if(b.dataset.xdel){const i=+b.dataset.xdel;changePrefs(p=>{p.breakfastExtras.splice(i,1);});}
 if(b.dataset.tdel){const x=b.dataset.tdel,g=x.slice(0,x.indexOf('|')),t=x.slice(x.indexOf('|')+1);changePrefs(p=>{delete p.shopping[g][t];});}
 if(b.id==='bkImp')$('#bkFile').click();
 if(b.dataset.hide){e.preventDefault();const k=b.dataset.hide;if(k.startsWith('custom|')){S.custom.splice(+k.split('|')[1],1);}else S.hidden[k]=true;delete S.checked[k];save();renderShop();}
 if(b.dataset.pick){const k=b.dataset.pick,j=b.dataset.j,[iso,mk,ci]=k.split('|'),pl=`${mk}|${ci}`;
  if(iso>todayIso()){if(String(S.picks[k])===j)delete S.picks[k];else S.picks[k]=j;}
  else{const d=dayOf(iso),c=d.meals[mk][+ci],l=dLog(iso),at=l.findIndex(e=>e.pl===pl&&!e.skip),ate=l[at];
   const nl=l.filter(e=>!(e.m===mk&&e.skip));
   if(ate&&String(ate.j!=null?ate.j:pickOf(k,c))===j)nl.splice(nl.indexOf(ate),1);
   else{if(c.opts.length>1)S.picks[k]=j;const ne=Object.assign(planEntry(d,mk,+ci,+j),{pl,j:+j});if(ate)nl[nl.indexOf(ate)]=ne;else nl.push(ne);}
   if(nl.length)S.diary[iso]=nl;else delete S.diary[iso];snapDay(iso);}
  save();rerender();}
 if(b.dataset.dshift){const t=dateOf(diaryDate);t.setDate(t.getDate()+(+b.dataset.dshift));diaryDate=isoOf(t);renderDiary();}
 if(b.id==='dToday'){diaryDate=isoOf(new Date());renderDiary();}
 if(b.dataset.dgo){diaryDate=b.dataset.dgo;renderDiary();}
 if(b.dataset.del){const l=S.diary[diaryDate];l.splice(+b.dataset.del,1);if(!l.length)delete S.diary[diaryDate];snapDay(diaryDate);save();rerender();}
 if(b.dataset.asplan){const mk=b.dataset.asplan;regMeal(diaryDate,mk,true);save();rerender();toast('Pasto segnato come da piano');}
 if(b.dataset.dadd){const w=b.closest('.dadd'),v=$('[data-dsel]',w).value;if(!v){toast('Scegli un alimento dal menu');return;}const [ci,j]=v.split(':').map(Number);diaryAdd(planEntry(dPlan(),b.dataset.dadd,ci,j,$('[data-dq]',w).value));}
 if(b.dataset.oadd){const w=b.closest('.dadd'),n=$('[data-on]',w).value.trim(),q=+$('[data-oq]',w).value||0,k=+$('[data-ok]',w).value||0;if(!n){toast("Scrivi il nome dell'alimento");return;}if(!k&&!confirm('Non hai indicato le kcal: vuoi aggiungerlo lo stesso?'))return;diaryAdd({m:b.dataset.oadd,n,q,u:q?unitOfFood(w._fn||n):'',k,off:true},w.dataset.iso||diaryDate);}
 if(b.dataset.cfdel){S.customFoods.splice(+b.dataset.cfdel,1);save();renderCalorie();}
 if(b.dataset.bfdel){const f=S.brandFoods[+b.dataset.bfdel];if(f&&confirm(`Togliere "${f.n}" dai tuoi prodotti? Le voci già scritte nel diario restano.`)){S.brandFoods.splice(+b.dataset.bfdel,1);save();renderFoodList();renderCalorie();}}
 if(b.dataset.offsave){const e=kOffR[+b.dataset.offsave];if(e){saveBrand(e);kOffR.splice(+b.dataset.offsave,1);toast('Salvato tra i tuoi prodotti');renderKTable();}}
 if(b.dataset.bundo){const j=(S.brandFoods||[]).findIndex(f=>f.code===b.dataset.bundo),det=b.closest('details');
  if(j>=0){const n=S.brandFoods[j].n;S.brandFoods.splice(j,1);save();renderFoodList();const i=det&&$('[data-on]',det);if(i&&i.value===n){i.value='';i._pick=null;$('[data-ok]',det).value='';i.dispatchEvent(new Event('input',{bubbles:true}));}}
  const m=b.closest('.bsaved');if(m)m.remove();toast('Tolto dai tuoi prodotti');}
 if(b.id==='bcSave'&&bcLast){saveBrand(bcLast);bcShow(bcLast,true);renderKTable();toast('Salvato tra i tuoi prodotti');}
 if(b.id==='bcScan')scanCode().then(c=>{if(c){$('#bcCode').value=c;bcLookup(c);}});
 if(b.dataset.oscan!=null){const w=b.closest('details').querySelector('.dadd');scanCode().then(c=>c&&MARCA.byCode(c).then(e=>{if(!e){toast('Prodotto non trovato: scrivi nome e kcal');return;}const had=(S.brandFoods||[]).some(f=>f.code===e.code),i=$('[data-on]',w);i.value=saveBrand(e);i._pick=i.value;i.dispatchEvent(new Event('input',{bubbles:true}));
  const det=w.closest('details');let m=$('.bsaved',det);if(!m){m=document.createElement('p');m.className='hint bsaved';b.before(m);}
  m.innerHTML=had?`${esc(i.value)} era già tra i tuoi prodotti di marca.`:`L'ho salvato tra i tuoi prodotti di marca. <button class="lnk in" data-bundo="${esc(e.code)}">Annulla</button>`;$('[data-oq]',w).focus();},er=>toast(offMsg(er))));}
 if(b.id==='today'){S.day=todayIso();save();renderDays();renderPlan();setTab('piano');}
 if(b.id==='allDays'){S.shopDays=DAYS.map(d=>d.k);save();renderShop();}
 if(b.id==='noDays'){S.shopDays=[];save();renderShop();}
 if(b.id==='sToday'){shopDate=isoOf(new Date());renderShop();}
 if(b.dataset.sdgo){shopDate=b.dataset.sdgo;renderShop();$('#sDate').scrollIntoView({block:'center'});}
 if(b.dataset.sldel){const k=b.dataset.sldel;if(!confirm(`Eliminare la spesa del ${sdFmt(k)} dallo storico?`))return;delete S.shopLog[k];save();renderShop();}
 if(b.dataset.sview){S.shopView=b.dataset.sview;save();renderShop();window.scrollTo({top:0});}
 if(b.id==='selPlan'){delete S.shopSel[shopDate];save();renderShop();}
 if(b.id==='selNone'){const m={};Object.values(shopModel().GB).flat().forEach(g=>{g.items.forEach(i=>m[i.n]=false);});S.shopSel[shopDate]=m;save();renderShop();}
 if(b.id==='restoreHidden'){S.hidden={};save();renderShop();}
 if(b.id==='resetPicks'&&confirm('Vuoi azzerare le scelte di questa settimana? Tornano i suggeriti.')){const ws=wkIsos(S.day);Object.keys(S.picks).forEach(k=>{if(ws.includes(k.slice(0,10)))delete S.picks[k];});save();rerender();}
 if(b.dataset.swk){shopWk=Math.max(-1,shopWk+ +b.dataset.swk);renderShop();}
 if(b.id==='shareShop'){const t=shopText();if(navigator.share)navigator.share({title:'Lista della spesa',text:t}).catch(()=>{});else navigator.clipboard.writeText(t).then(()=>toast('Lista copiata negli appunti'));}
 if(b.id==='rAgain')openRecipe(recipeCtx.mk);
 if(b.id==='rClose')$('#recipe').close();
 if(b.id==='rAI')window.open('https://chatgpt.com/?q='+encodeURIComponent(aiPrompt()),'_blank','noopener');
 if(b.id==='rCopy'){const c=recipeCtx;navigator.clipboard.writeText(`${c.rec.title}\n\nIngredienti:\n${c.items.map(i=>`- ${i.n}: ${i.detail}`).join('\n')}\n\nProcedimento:\n${c.rec.steps.map((s,i)=>`${i+1}. ${s}`).join('\n')}`).then(()=>toast('Ricetta copiata'));}
});
document.addEventListener('change',e=>{
 const s=e.target;
 if(s.id==='daySwap'){setDayPlan(S.day,s.value);save();rerender();toast(`Questo giorno segue il piano ${del(s.value)}`);}
 if(s.id==='dSwap'){setDayPlan(diaryDate,s.value);save();rerender();}
 if(s.matches('select[data-key]')){if(s.value==='')delete S.picks[s.dataset.key];else S.picks[s.dataset.key]=s.value;s.classList.toggle('picked',s.value!=='');save();}
 if(s.matches('[data-dsel]')){const w=s.closest('.dadd');if(s.value){const [ci,j]=s.value.split(':').map(Number);const o=dPlan().meals[w.dataset.meal][ci].opts[j];$('[data-dq]',w).value=o[1];$('[data-du]',w).textContent=o[2]==='g'?'g':unitFmt(2,o[2]).replace(/^2 /,'');}}
 if(s.id==='dDate'&&s.value){diaryDate=s.value;renderDiary();}
 if(s.id==='cFrom'&&s.selectedOptions[0]){$('#cQ').value=s.selectedOptions[0].dataset.q;convert();}
 if(s.matches('[data-check]'))shopMark(s.dataset.check,s.checked,s.dataset.acat);
 if(s.matches('[data-sel]')){const n=s.dataset.sel,m=Object.assign({},shopSel());if(s.checked===!!s.dataset.plan)delete m[n];else m[n]=s.checked;if(Object.keys(m).length)S.shopSel[shopDate]=m;else delete S.shopSel[shopDate];save();renderShop();}
 if(s.id==='sDate'&&s.value){shopDate=s.value;renderShop();}
});
$('#addForm').addEventListener('submit',e=>{e.preventDefault();const n=$('#addName').value.trim();if(!n)return;S.custom.push({n,cat:$('#addCat').value});$('#addName').value='';save();renderShop();});
$('#recipe').addEventListener('click',e=>{if(e.target.id==='recipe')e.target.close();});
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),1800);}
$('#addCat').innerHTML=CAT_ORDER.map(c=>`<option ${c==='Altro'?'selected':''}>${c}</option>`).join('');
document.addEventListener('change',e=>{if(e.target.id==='bkFile'&&e.target.files[0]){importBackup(e.target.files[0]);e.target.value='';}if(e.target.id==='planFile'&&e.target.files[0]){const f=e.target.files[0];e.target.value='';if(/\.pdf$/i.test(f.name)||f.type==='application/pdf'){if(!SY||!SY.signedIn())toast('Per leggere un PDF con l\'AI accedi con Google (Impostazioni → Account)');else pdfStart(f);}else importPlan(f);}if(e.target.id==='pdfFile'&&e.target.files[0]){pdfStart(e.target.files[0]);e.target.value='';}});
document.addEventListener('input',e=>{const s=e.target;
 if(s.matches('[data-on],[data-oq]')){const w=s.closest('.dadd'),n=$('[data-on]',w).value.trim(),h=$('[data-oh]',w.parentNode);
  let fn=kGet(n)!=null?n:null,m=null;if(!fn&&n.length>=3){m=foodBest(n);if(m)fn=m.n;}
  const u=fn?unitOfFood(fn):'g',q=+$('[data-oq]',w).value;w._fn=fn;$('[data-oq]',w).placeholder=u==='g'?'g':u==='ml'?'ml':unitFmt(2,u).replace(/^2 /,'');
  const k=fn&&q?kcalOf(fn,q,u):null;if(k!=null)$('[data-ok]',w).value=Math.round(k);
  if(h)h.innerHTML=m?`≈ Calcolo con <b>${esc(m.n)}</b> (${esc(perE(m))}). Se non è lui, scegli un altro suggerimento o correggi le kcal.`:fn?`${esc(fn)}: ${esc(per(fn))}`:n.length>=3?'Non l\'ho trovato nella banca dati: scrivi tu le kcal (le trovi sull\'etichetta).':OH0;}
 if(s.id==='cQ'||s.id==='cTo')convert();
 if(s.id==='cFromQ'){renderConvFrom();convert();}
 if(s.id==='kSearch')renderKTable();
});
/* suggerimenti sotto i campi con il nome di un alimento (ricerca tollerante) */
const SRC={piano:'nel piano',tuo:'tuo',extra:'',bda:'banca dati',marca:'tuo prodotto di marca',off:'marca'};
let sugI=null,sugR=[],sugJ=-1;
function sugBox(){let b=$('#sugBox');if(!b){b=document.createElement('div');b.id='sugBox';b.className='fsug';b.hidden=true;b.setAttribute('role','listbox');document.body.appendChild(b);
 b.addEventListener('mousedown',e=>e.preventDefault());b.addEventListener('click',e=>{const x=e.target.closest('[data-sj]');if(x)sugPick(+x.dataset.sj);});}return b;}
function sugShow(i){const q=i.value.trim();sugI=i;sugJ=-1;sugR=q.length<2?[]:foodSearch(q,8);sugOff=[];sugRender();
 clearTimeout(sugT);if(q.length<3||i.id==='cfN'||!navigator.onLine)return;
 sugT=setTimeout(()=>MARCA.search(q).then(r=>{if(sugI!==i||i.value.trim()!==q)return;const have=new Set(sugR.map(e=>CERCA.norm(e.n)));sugOff=offClean(r).filter(e=>!have.has(CERCA.norm(e.n))).slice(0,6);sugRender();},()=>{}),800);}
let sugT=null,sugOff=[];
function sugRender(){const b=sugBox(),i=sugI;if(!i)return;const all=[...sugR,...sugOff];
 if(!all.length||sugR[0]&&sugR[0].n===i.value&&all.length===1){b.hidden=true;return;}
 const row=(e,j)=>`<button type="button" role="option" data-sj="${j}"><span>${esc(e.n)}</span><small>${esc(perE(e))}${SRC[e.src]?' · '+SRC[e.src]:''}</small></button>`;
 b.innerHTML=sugR.map(row).join('')+(sugOff.length?'<div class="fsh">🏷️ Prodotti di marca · Open Food Facts</div>'+sugOff.map((e,j)=>row(e,j+sugR.length)).join(''):'');
 const r=i.getBoundingClientRect(),w=Math.min(Math.max(r.width,280),innerWidth-16);
 b.style.width=w+'px';b.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+scrollX+'px';b.style.top=r.bottom+scrollY+4+'px';b.hidden=false;}
function sugHide(){const b=$('#sugBox');if(b)b.hidden=true;sugI=null;}
function sugPick(j){let e=[...sugR,...sugOff][j];const i=sugI;if(!e||!i)return;if(e.src==='off'){e={...e,n:saveBrand(e),src:'marca'};toast('Salvato tra i tuoi prodotti di marca');}sugHide();i.value=e.n;i._pick=e.n;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new CustomEvent('foodpick',{bubbles:true,detail:e}));}
document.addEventListener('input',e=>{const i=e.target;if(!i.matches||!i.matches('[data-sug]'))return;if(i._pick===i.value)return;i._pick=null;sugShow(i);},true);
document.addEventListener('focusout',e=>{if(e.target===sugI)setTimeout(()=>{if(sugI&&document.activeElement!==sugI)sugHide();},150);});
document.addEventListener('keydown',e=>{const b=$('#sugBox');if(!sugI||e.target!==sugI||!b||b.hidden)return;const n=sugR.length;
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=sugR.length+sugOff.length;sugJ=(sugJ+(e.key==='ArrowDown'?1:-1)+n)%n;$$('[data-sj]',b).forEach((x,j)=>x.classList.toggle('on',j===sugJ));}
 else if(e.key==='Enter'&&sugJ>=0){e.preventDefault();sugPick(sugJ);}else if(e.key==='Escape')sugHide();});
addEventListener('resize',()=>sugHide());
document.addEventListener('foodpick',e=>{const i=e.target,f=e.detail;
 if(i.id==='cfN'&&typeof f.k==='number'){$('#cfK').value=f.k;}
 if(i.id==='pxN'&&typeof f.k==='number'){$('#pxK').value=f.k;pxAI=null;const x=$('#pxKi');if(x){x.hidden=false;x.textContent=`📚 Dalla banca dati: ${f.k} kcal per 100 ${f.u==='ml'?'ml':'g'} (${f.n}). Correggi se hai l'etichetta.`;}}});
/* ====== CODICE A BARRE (Open Food Facts) ====== */
/* prodotto letto con il codice a barre nella scheda Calorie: lo salvi tu con il tasto */
let bcLast=null;
function bcShow(e,saved){const f=saved&&(S.brandFoods||[]).find(x=>x.code===e.code)||e;
 $('#bcRes').innerHTML=`<div class="krow"><span>${esc(f.n)}<small>${esc(macros(f))}</small></span><b>${esc(perE(f))}</b></div>`+(saved?`<p class="hint">✓ È tra i tuoi prodotti di marca: lo trovi nel diario, nel convertitore e nella tabella.</p>`:`<button class="btn line sm" id="bcSave">＋ Salva tra i miei prodotti</button><p class="hint">Salvalo se lo usi: poi lo trovi nel diario, nel convertitore e nella tabella, anche offline.</p>`)+`<p class="hint">Valori di Open Food Facts, inseriti dagli utenti: se l'etichetta dice altro, vale l'etichetta.</p>`;}
async function bcLookup(code){const r=$('#bcRes');code=String(code||'').replace(/\D/g,'');
 if(code.length<8){r.innerHTML='<p class="hint">Il codice a barre ha 8 o 13 cifre: lo trovi sotto le barre.</p>';return;}
 r.innerHTML='<p class="hint">Cerco il prodotto…</p>';
 try{const e=await MARCA.byCode(code);
  if(!e){r.innerHTML=`<p class="hint">Il codice ${esc(code)} non c'è in Open Food Facts, oppure mancano le kcal. Aggiungilo qui sotto come alimento tuo con le kcal dell'etichetta.</p>`;$('#cfN').focus();return;}
  bcLast=e;bcShow(e,(S.brandFoods||[]).some(f=>f.code===e.code));
  }catch(er){r.innerHTML=`<p class="hint">${esc(offMsg(er))}</p>`;}}
$('#bcForm').addEventListener('submit',e=>{e.preventDefault();bcLookup($('#bcCode').value);});
/* fotocamera: restituisce il codice letto, o null se chiudi */
function scanCode(){const d=$('#scan'),v=$('#scVid'),msg=$('#scMsg'),cam=!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia);
 msg.textContent=cam?'Apro la fotocamera…':'Qui la fotocamera dal vivo non va: scatta una foto alle barre, oppure chiudi e scrivi il codice a mano.';d.showModal();
 return new Promise(res=>{let stop=false,stream=null,fails=0,lastErr='';const detP=MARCA.detector();detP.catch(()=>{});
  const end=code=>{if(stop)return;stop=true;if(stream)stream.getTracks().forEach(t=>t.stop());v.srcObject=null;$('#scFile').onchange=null;if(d.open)d.close();res(code);};
  const cv=document.createElement('canvas'),cx=cv.getContext('2d',{willReadFrequently:true});
  /* un pezzo dell'immagine (sx,sy,sw,sh) portato a "out" pixel di larghezza, passato al lettore come ImageData (va su ogni browser) */
  const read=async(src,sx,sy,sw,sh,out)=>{const det=await detP,sc=out/sw;cv.width=Math.round(sw*sc);cv.height=Math.round(sh*sc);cx.imageSmoothingEnabled=true;cx.drawImage(src,sx,sy,sw,sh,0,0,cv.width,cv.height);
   const r=await det.detect(cx.getImageData(0,0,cv.width,cv.height)),c=r.find(x=>/^\d{8,14}$/.test(x.rawValue));return c?c.rawValue:null;};
  /* tentativi: fascia centrale (dove c'è la linea rossa) ingrandita, poi l'immagine intera */
  const tries=(W,H)=>[[W*.05,H*.3,W*.9,H*.4,1280],[W*.15,H*.38,W*.7,H*.24,1280],[0,0,W,H,Math.min(1600,W)]];
  const got=c=>{if(navigator.vibrate)navigator.vibrate(60);end(c);};
  d.onclose=()=>end(null);$('#scClose').onclick=()=>end(null);
  $('#scPhoto').onclick=()=>$('#scFile').click();
  $('#scFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;msg.textContent='Leggo la foto…';
   try{const im=await createImageBitmap(f),W=im.width,H=im.height;let c=null;
    for(const t of [[0,0,W,H,Math.min(2000,W)],[0,0,W,H,1000],[W*.05,H*.25,W*.9,H*.5,1600],[W*.1,H*.35,W*.8,H*.3,1600]]){c=await read(im,...t);if(c)break;}
    if(c)got(c);else msg.textContent='Non trovo il codice nella foto: riprova più vicino (le barre devono riempire metà della foto), dritto e a fuoco, oppure scrivi il codice a mano.';}
   catch(er){msg.textContent='Non riesco a leggere la foto ('+(er&&er.message||er)+'): scrivi il codice a mano.';}};
  if(!cam)return;
  (async()=>{try{
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    if(stop){stream.getTracks().forEach(t=>t.stop());return;}
    const tr=stream.getVideoTracks()[0];try{const cp=tr.getCapabilities?tr.getCapabilities():{};if(cp.focusMode&&cp.focusMode.includes('continuous'))await tr.applyConstraints({advanced:[{focusMode:'continuous'}]});}catch(e){}
    v.srcObject=stream;try{await v.play();}catch(e){}
    msg.textContent='Metti le barre sulla linea rossa, a 10-15 cm, e tieni fermo il telefono. Se non lo legge, scatta una foto.';
    try{await detP;}catch(e){msg.textContent='Non riesco a caricare il lettore dei codici (connessione?): scrivi il codice a mano.';return;}
    let n=0;const loop=async()=>{if(stop)return;
     try{if(v.readyState>=2&&v.videoWidth){const W=v.videoWidth,H=v.videoHeight,c=await read(v,...tries(W,H)[n++%3]);fails=0;if(c){got(c);return;}}}
     catch(e){lastErr=e&&e.message||String(e);if(++fails===10)msg.textContent='Il lettore dà errore ('+lastErr+'): scatta una foto o scrivi il codice a mano.';}
     setTimeout(loop,60);};loop();
   }catch(e){msg.textContent=e&&e.name==='NotAllowedError'?'Non ho il permesso di usare la fotocamera: consentilo nelle impostazioni (su iPhone: Impostazioni → Safari → Fotocamera), oppure scatta una foto o scrivi il codice a mano.':'Non riesco ad aprire la fotocamera: scatta una foto alle barre, oppure scrivi il codice a mano.';}})();
 });}
$('#cfForm').addEventListener('submit',e=>{e.preventDefault();const n=$('#cfN').value.trim(),k=+$('#cfK').value;if(!n||!k){toast('Scrivi nome e kcal per 100 g');return;}S.customFoods=(S.customFoods||[]).filter(f=>f.n!==n);S.customFoods.push({n,k});$('#cfN').value='';$('#cfK').value='';save();renderCalorie();toast('Alimento aggiunto');});
/* misure e resoconto (moduli a parte) */
const MS=initMisure({S,save,esc,$,toast,todayIso,dateOf});
const REP=initReport({S,save,esc,$,todayIso,addDays,dateOf,MEALS,plannedOf,dayOf,planEntries,periods:PERIODS,planTitle,name:(PREFS.name||'').trim(),MS});
$('#misure').addEventListener('change',e=>MS.onChange(e.target));
/* link con le misure (…/#misure=tabella): le importo dopo una conferma; la tabella resta nel telefono, non va al server */
const hashMeas=()=>{if(!location.hash.startsWith('#misure='))return;const t=location.hash;history.replaceState(null,'',location.pathname+location.search);
 setTimeout(()=>{if(!confirm('Questo link contiene le misure delle visite. Le importo?'))return;const r=MS.importTable(t);if(r.err){toast(r.err);return;}setTab('misure');toast(`${r.n} visite importate${r.m?`, ${r.m} aggiornate`:''}`);},600);};hashMeas();addEventListener('hashchange',hashMeas);
applyUI(S.ui);
const setToday=()=>{$('#today').textContent=longDate(new Date());};
let lastToday=todayIso();
/* app rimasta aperta oltre la mezzanotte */
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;setToday();const t=todayIso();if(t!==lastToday){if(S.day===lastToday)S.day=t;lastToday=t;rerender();}});
setToday();renderFoodList();
Object.keys(S.diary).forEach(iso=>{if(!S.dplanned[iso])snapDay(iso);});save();
renderDays();renderPlan();renderPrefWarn();setTab(['piano','diario','spesa','calorie','misure','info'].includes(S.tab)?S.tab:'piano');
/* accesso per test e console del browser (lo script è un modulo, quindi non crea variabili globali) */
/* testi che dipendono dal piano e dalle preferenze */
{const f=sessionStorage.getItem('dietaApp.flash');if(f){sessionStorage.removeItem('dietaApp.flash');setTimeout(()=>toast(f),300);}}
document.title='La mia dieta'+(PREFS.name?' · '+PREFS.name:'');
/* logo: «La dieta di» + il nome delle impostazioni (senza nome: «La mia dieta») */
{const nm=(PREFS.name||'').trim();$('#lgSm').textContent=nm?'La dieta di':'La mia';const b=$('#lgBig');b.textContent=nm||'dieta';b.classList.toggle('lg2',nm.length>11);
 if(nm)document.title='La dieta di '+nm;}
$('#listInfo').hidden=!PLAN.days.some(d=>Object.values(d.meals).some(cs=>cs.some(c=>c.list)));
$('#credits').textContent=PLAN.credits||(PLAN.author?'Piano alimentare elaborato da '+PLAN.author+'.':'');
$('#xtraInfo').hidden=!XTRA.length;
if(XTRA.length)$('#xtraInfo').innerHTML=`A colazione trovi sempre anche ${XTRA.map(x=>x.info||`<b>${esc(x.name)}</b>`).join(' e ')}: le quantità sono calcolate per avere le stesse calorie, in media, delle alternative previste quel giorno.`;
bootDone();
window.app={setDayPlan,MS,REP,ctxAt,planIdAt,PERIODS,PLANS,PLAN_REC,checkPrefs,activatePlan,PLAN,PREFS,DAYS,MEALS,S,setTab,renderDays,renderPlan,shopText,shopItems,genRecipe,autoPicks,pkey,save,regMeal,mealState,todayIso,addDays,dayOf};
