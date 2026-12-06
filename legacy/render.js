/* MenuLoop shared renderer. Used by the dashboard preview and by the TV player,
   so a design looks the same in both places. Designs are drawn on a fixed
   1920x1080 (or 1080x1920) canvas and scaled to fit, and text inside menu and
   promo zones shrinks automatically until everything fits. */
(function(){
var SIZE={landscape:[1920,1080],portrait:[1080,1920]};
var THEMES=[
 {n:'Chalkboard',bg:'#16201D',fg:'#F2EFE6',ac:'#E3A008'},
 {n:'Cream',bg:'#F6F0E1',fg:'#2A2418',ac:'#B93A25'},
 {n:'Saffron',bg:'#E3A008',fg:'#1A1405',ac:'#1A1405'},
 {n:'Tomato',bg:'#B93A25',fg:'#FFF4EE',ac:'#FFD27A'},
 {n:'Pine',bg:'#1F4D3F',fg:'#F2F7F4',ac:'#E3A008'}];
function menu(r,o){return Object.assign({t:'menu',r:r,theme:0,title:'',cat:'all',cols:1,prices:true,hide:false},o||{})}
function promo(r,o){return Object.assign({t:'promo',r:r,theme:2,h:'Today\u2019s special',s:'Ask at the counter'},o||{})}
function clock(r,o){return Object.assign({t:'clock',r:r,theme:0},o||{})}
var PRE=[
 {id:'classic',name:'Classic menu',zones:[menu([0,0,100,100],{title:'Our menu',cols:2})]},
 {id:'special',name:'Menu with a daily special',zones:[menu([0,0,68,100],{title:'Our menu'}),promo([68,0,32,100])]},
 {id:'banner',name:'Banner and menu',zones:[promo([0,0,100,22],{theme:3,h:'Welcome',s:'Fresh and made to order'}),menu([0,22,100,78],{cols:2})]},
 {id:'columns',name:'Three columns by category',zones:[menu([0,0,34,100],{cat:'#1'}),menu([34,0,33,100],{cat:'#2'}),menu([67,0,33,100],{cat:'#3'})]},
 {id:'sidebar',name:'Menu, promo and clock',zones:[menu([0,0,68,100],{title:'Our menu'}),promo([68,0,32,62],{theme:4}),clock([68,62,32,38])]}];

function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function cat(x){return x.category||'Other'}
function cats(items){var s={};items.forEach(function(i){s[cat(i)]=1});return Object.keys(s).sort()}
function rcat(c,items){return /^#\d+$/.test(c||'')?(cats(items)[+c.slice(1)-1]||null):(c||'all')}
function money(p){return '$'+Number(p).toFixed(2)}

function zone(z,items,i,o){
 var th=THEMES[z.theme]||THEMES[0],r=o.portrait?[z.r[1],z.r[0],z.r[3],z.r[2]]:z.r,body='';
 if(z.t==='menu'){
  var c=rcat(z.cat,items),list=c===null?[]:items.filter(function(x){return(c==='all'||cat(x)===c)&&!(z.hide&&!x.available)});
  var row=function(x){return '<div class="it'+(x.available?'':' out')+'"><span>'+esc(x.name)+'</span><i></i>'+(x.available?(z.prices?'<b>'+money(x.price)+'</b>':''):'<b>Sold out</b>')+'</div>'};
  var html='';
  if(c==='all')cats(list).forEach(function(g){html+='<div class="cg">'+esc(g)+'</div>'+list.filter(function(x){return cat(x)===g}).map(row).join('')});
  else html=list.map(row).join('');
  var title=z.title||(c&&c!=='all'?c:'');
  body=(title?'<h2 class="zt">'+esc(title)+'</h2>':'')+'<div class="fitbox" data-max="52"><div class="fitin col" style="columns:'+(z.cols||1)+'">'+(html||'<div class="mutz">No items yet</div>')+'</div></div>';
 }else if(z.t==='promo'){
  body='<div class="fitbox mid" data-max="150"><div class="fitin"><div class="ph">'+esc(z.h)+'</div><div class="ps">'+esc(z.s)+'</div></div></div>';
 }else{
  body='<div class="clkbox"><div class="mlclk"></div><div class="mldt"></div></div>';
 }
 return '<div class="mz'+(o.sel===i?' sel':'')+'" data-i="'+i+'" style="left:'+r[0]+'%;top:'+r[1]+'%;width:'+r[2]+'%;height:'+r[3]+'%;background:'+th.bg+';color:'+th.fg+';--ac:'+th.ac+'">'+body+'</div>';
}

/* Find the largest font size at which everything in the box still fits. */
function fit(box){
 var inn=box.firstElementChild;if(!inn)return;
 var hi=+box.dataset.max||52,lo=14;
 function ok(s){inn.style.fontSize=s+'px';return inn.scrollHeight<=box.clientHeight+1&&inn.scrollWidth<=box.clientWidth+1}
 delete box.dataset.over;
 if(ok(hi))return;
 if(!ok(lo)){box.dataset.over='1';return}
 while(hi-lo>0.5){var m=(lo+hi)/2;if(ok(m))lo=m;else hi=m}
 inn.style.fontSize=lo+'px';
}
function fitAll(cv){Array.prototype.forEach.call(cv.querySelectorAll('.fitbox'),fit)}

function tick(){
 var d=new Date();
 Array.prototype.forEach.call(document.querySelectorAll('.mlclk'),function(e){e.textContent=d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})});
 Array.prototype.forEach.call(document.querySelectorAll('.mldt'),function(e){e.textContent=d.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})});
}
setInterval(tick,1000);

/* Draw a design inside el. el must have a size (width and height, or width and aspect-ratio). */
function mount(el,design,items,o){
 o=o||{};
 var portrait=design.orientation==='portrait',sz=SIZE[portrait?'portrait':'landscape'],w=sz[0],h=sz[1];
 el.classList.add('mlroot');
 el.innerHTML='<div class="mlcanvas" style="width:'+w+'px;height:'+h+'px">'+(design.zones||[]).map(function(z,i){return zone(z,items,i,{portrait:portrait,sel:o.sel})}).join('')+'</div>';
 var cv=el.firstElementChild;
 function place(){var k=Math.min(el.clientWidth/w,el.clientHeight/h);cv.style.transform='translate('+(el.clientWidth-w*k)/2+'px,'+(el.clientHeight-h*k)/2+'px) scale('+k+')'}
 place();fitAll(cv);tick();
 if(el._ro)el._ro.disconnect();
 if(window.ResizeObserver){el._ro=new ResizeObserver(place);el._ro.observe(el)}
 if(o.onSelect)cv.onclick=function(e){var z=e.target.closest('.mz');if(z)o.onSelect(+z.dataset.i)};
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(el.firstElementChild===cv)fitAll(cv)});
 return{over:cv.querySelectorAll('.fitbox[data-over]').length};
}

var css=document.createElement('style');
css.textContent=[
'.mlroot{position:relative;overflow:hidden;background:#0D1210}',
'.mlcanvas{position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden;background:#0D1210;font-family:"Public Sans",system-ui,sans-serif;line-height:1.25;text-align:left}',
'.mz{position:absolute;box-sizing:border-box;padding:36px 44px;display:flex;flex-direction:column;overflow:hidden}',
'.mz.sel{outline:8px solid #E3A008;outline-offset:-8px;z-index:2}',
'.zt{flex:none;margin:0 0 18px;font:800 54px/1.1 "Bricolage Grotesque","Trebuchet MS",system-ui,sans-serif;color:var(--ac)}',
'.fitbox{flex:1;min-height:0;overflow:hidden}',
'.fitbox.mid{display:flex;align-items:center;text-align:center}',
'.fitin{width:100%;font-size:30px}',
'.fitin.col{height:100%;column-gap:2.2em;column-fill:balance}',
'.cg{font-weight:800;font-size:.8em;letter-spacing:.06em;text-transform:uppercase;color:var(--ac);margin:.7em 0 .15em;break-after:avoid}',
'.it{display:flex;gap:.5em;align-items:baseline;padding:.2em 0;break-inside:avoid}',
'.it span{overflow-wrap:anywhere}',
'.it i{flex:1;min-width:1em;border-bottom:.08em dotted currentColor;opacity:.4;transform:translateY(-.25em)}',
'.it b{color:var(--ac);white-space:nowrap}',
'.it.out span{text-decoration:line-through;opacity:.55}',
'.it.out b{font-size:.8em}',
'.ph{font:800 1.5em/1.05 "Bricolage Grotesque","Trebuchet MS",system-ui,sans-serif;overflow-wrap:anywhere}',
'.ps{font-size:.75em;margin-top:.4em;overflow-wrap:anywhere}',
'.mutz{opacity:.6}',
'.clkbox{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center}',
'.mlclk{font:800 150px/1 "Bricolage Grotesque","Trebuchet MS",system-ui,sans-serif}',
'.mldt{font-size:42px;margin-top:12px;opacity:.85}'
].join('\n');
document.head.appendChild(css);

window.ML={PRE:PRE,THEMES:THEMES,mount:mount,cats:cats,rcat:rcat};
})();
