import {solve,sample,field,elevation,point} from './engine.mjs'
import {example,report,check,clean,replay} from './records.mjs'
import {relief,overlay,plot,extent} from './draw.mjs'

const $=id=>document.getElementById(id)
const put=(id,s)=>{$(id).textContent=s}
const tr=(en,cn)=>zh?cn:en
let zh=false,grid,m,r,id=0,backup,zoom=false,t=0,chosen='a',cache
const fields=['camera','target','error','ax','ay','bx','by']
const metric=n=>(n>0?'+':'')+n.toFixed(2)
const fmt=n=>n<1000?n.toFixed(1)+' m':(n/1000).toFixed(2)+' km'
const lift=()=>r.lift.hi===null?null:Math.ceil(r.lift.hi*100-1e-9)/100
function alertText(msg=''){
  $('notice').hidden=!msg
  put('notice',msg)
}
function labels(){
  document.documentElement.lang=zh?'zh-CN':'en'
  document.title=tr('Ridgeglass · Terrain sightlines','Ridgeglass · 地形视线分析')
  document.querySelectorAll('[data-en]').forEach(el=>el.textContent=tr(el.dataset.en,el.dataset.zh))
  put('lang',tr('简中','English'))
  const cases=[tr('01   Ridge to crater','01   山脊至火山口'),tr('02   Hidden slope','02   遮挡坡面'),tr('03   Open view','03   开阔视野'),tr('04   Saddle test','04   鞍面测试')]
  if(backup)cases.push(tr('Imported model','导入模型'))
  $('case').replaceChildren(...cases.map((s,i)=>new Option(s,i)))
  $('case').value=id
  const names=[tr('Camera A','相机 A'),tr('Target B','目标 B'),tr('Node error ±','节点误差 ±'),'A · X','A · Y','B · X','B · Y']
  fields.forEach((key,i)=>{
    let input=$(key)
    if(!input){
      input=document.createElement('input')
      input.type='number';input.step='any';input.id=key
      const label=document.createElement('label')
      label.append(document.createElement('span'),input)
      $(i<3?'inputs':'points').append(label)
      input.onchange=edit
    }
    input.previousSibling.textContent=names[i]
  })
}
function setInputs(){
  const vals=[m.camera,m.target,m.error,...m.a,...m.b]
  fields.forEach((k,i)=>{
    $(k).value=vals[i]
    $(k).min=i<2?.01:0
    $(k).max=i<2?5000:i===2?100:i%2?m.width-1:m.height-1
  })
  $('curve').checked=m.curve
}
function edit(){
  const [camera,target,error,x,y,u,v]=fields.map(k=>$(k).valueAsNumber)
  update({...m,camera,target,error,a:[x,y],b:[u,v],curve:$('curve').checked})
}
function mark(){
  const [x,y]=m[chosen]
  put('position',chosen.toUpperCase()+'  ('+Number(x.toFixed(3))+', '+Number(y.toFixed(3))+') · '+elevation(m,m[chosen]).toFixed(1)+' m')
  for(const k of ['a','b'])$(k).setAttribute('aria-pressed',k===chosen)
  for(const k of ['full','zoom'])$(k).setAttribute('aria-pressed',(k==='zoom')===zoom)
}
function inspect(pos){
  const [l,h]=extent(r,zoom)
  t=Math.max(l,Math.min(h,pos))
  $('cursor').value=(t-l)/(h-l)*10000
  const gap=sample(m,t).worst
  const desc=fmt(r.metres*t)+' · '+tr('Worst ','最坏 ')+metric(gap)+' m'
  $('cursor').setAttribute('aria-valuetext',desc)
  $('profile').setAttribute('aria-label',tr('Elevation profile in metres. ','沿线剖面，单位米。')+desc)
  put('probe',desc)
  const trace=[m.a,m.b,point(m,t)].map(([x,y])=>[x/(m.width-1),y/(m.height-1)])
  document.querySelector('.north').hidden=id>=3||trace.some(([x,y])=>x>.76&&y<.24)
  $('scale').hidden=trace.some(([x,y])=>x<(id>=3?.94:.36)&&y>.77)
  overlay($('route'),m,t,id<3,tr)
  plot($('profile'),m,r,t,zoom,tr)
}
function refresh(){
  mark()
  put('location',id<3?tr('Washington   /   USA    ·    USGS 3DEP','美国   /   华盛顿州    ·    USGS 3DEP'):tr('Local grid','局部网格'))
  put('title',id<3?tr('Mount St. Helens','圣海伦斯火山'):id===3?tr('Bilinear saddle','双线性鞍面'):tr('Imported terrain','导入地形'))
  const dark=r.nominal.gap< -1e-8,risk=r.worst.gap< -1e-8
  put('status',dark?tr('Blocked on the base grid','原始网格已遮挡'):risk?tr('Sensitive to height error','高程误差可能造成遮挡'):r.worst.gap<=1e-8?tr('At the limit','临界相切'):tr('Clear within bounds','误差范围内畅通'))
  $('status').classList.toggle('warn',risk)
  put('distance',fmt(r.metres)+'  ·  '+m.width+' × '+m.height)
  for(const k of ['nominal','worst','lift']){
    const num=k==='lift'?lift():r[k].gap
    $(k).innerHTML=(num===null?'&gt;5000':k==='lift'?num.toFixed(2):metric(num))+'<small> m</small>'
    $(k).classList.toggle('warn',num<0)
  }
  const d=fmt(r.metres*r.worst.t)
  put('verdict',tr('Minimum at '+d+' from A under ±'+m.error+' m node error. Lift is rounded up to the next centimetre.','假设节点误差为 ±'+m.error+' 米，最坏净空位于距 A '+d+' 处。所需抬升向上取整到厘米。'))
  $('raise').disabled=!lift()||m.camera+lift()>5000
  const control=fmt(r.metres*r.contact.t)
  put('contact', !r.lift.hi?(r.lift.hi===null?tr('Even a 5000 m lift fails here.','即使抬升 5000 米仍不满足。'):''):
    tr('The lift is controlled by terrain '+control+' from A. Extra camera height has less effect near B.',
       '决定抬升量的是距 A '+control+' 处的地形。越靠近 B，抬高相机的作用越小。'))
  $('raise').title=tr('Apply when total camera height is within 5000 m','相机总高度不超过 5000 米时可应用')
  const legend=zoom?[tr('Nominal (m)','名义净空 (m)'),tr('Worst envelope (m)','最坏包络 (m)')]:
    [tr('Terrain + bulge (m)','地形与曲率 (m)'),tr('Sightline (m)','视线 (m)')]
  $('legend').replaceChildren(...legend.map(s=>{const v=document.createElement('span');v.textContent=s;return v}))
  const band=m.dx*(m.width-1)
  const size=10**Math.floor(Math.log10(band*.25))
  $('scale').style.width=($('map').clientWidth*size/band+28)+'px'
  put('scale',size>=1000?(size/1000)+' km':size+' m')
  document.querySelector('.north').hidden=id>=3
  if(id>=3)put('scale',tr('Grid stretched · ','网格拉伸显示 · ')+m.dx+' × '+m.dy+' m')
  $('scale').classList.toggle('custom',id>=3)
  if(cache!==m.z){relief($('relief'),m);cache=m.z}
  put('pieces',r.cells+tr(' spans · ',' 段 · ')+r.pieces+tr(' quadratics',' 段二次函数'))
  const evaluate=field(m)
  let coarse=Infinity
  for(let i=0;i<=64;i++)coarse=Math.min(coarse,evaluate(i/64).worst)
  const diff=Math.max(0,coarse-r.worst.gap)
  put('compare',tr('At 65 evenly spaced points the lowest worst-case gap is '+metric(coarse)+' m. Checking the full line gives '+metric(r.worst.gap)+' m, a difference of '+diff.toFixed(2)+' m.',
    '检查 65 个等距点，最坏净空最低为 '+metric(coarse)+' 米。检查整条连续视线得到 '+metric(r.worst.gap)+' 米，相差 '+diff.toFixed(2)+' 米。'))
  const list=r.witness.map(({i,delta})=>{
    const el=document.createElement('span')
    el.textContent='('+i%m.width+', '+Math.floor(i/m.width)+')  '+metric(delta)+' m'
    return el
  })
  $('changes').replaceChildren(...list)
  if(!list.length)put('changes',tr('No changes needed.','无需修改。'))
  put('played','')
  inspect(t)
}
function update(next){
  try{r=solve(next)}
  catch{
    alertText(tr('Invalid grid, offsets or endpoints. Previous settings restored.','网格、高度或端点无效。已恢复此前设置。'))
    setInputs()
    return
  }
  alertText();m=next;t=r.worst.t;setInputs();refresh()
}
function choose(n){
  id=n;zoom=false;chosen='a';labels()
  update(id===4?backup:example(grid,id))
}
function move(x,y){
  const fit=(v,n)=>Math.max(0,Math.min(n-1,Math.round(v*10000)/10000))
  update({...m,[chosen]:[fit(x,m.width),fit(y,m.height)]})
}
function fraction(e,el){
  const box=el.getBoundingClientRect()
  return [(e.clientX-box.left)/box.width,(e.clientY-box.top)/box.height]
}
async function start(){
  const res=await fetch('./helens.json')
  if(!res.ok)throw Error('grid')
  grid=await res.json()
  choose(0)
  $('lang').onclick=()=>{zh=!zh;labels();refresh()}
  $('case').onchange=e=>choose(+e.target.value)
  $('reset').onclick=()=>choose(id)
  $('curve').onchange=edit
  $('raise').onclick=()=>update({...m,camera:Math.min(5000,m.camera+lift())})
  for(const k of ['a','b']){
    $(k).onclick=()=>{chosen=k;mark()}
    $(k).onkeydown=e=>{
      const dirs={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
      if(!Object.hasOwn(dirs,e.key))return
      e.preventDefault()
      chosen=k
      move(...m[k].map((v,i)=>v+dirs[e.key][i]*(e.shiftKey?10:1)))
    }
  }
  $('map').onclick=e=>{
    if(e.target.closest('.pick'))return
    const [x,y]=fraction(e,$('map'))
    move(x*(m.width-1),y*(m.height-1))
  }
  $('cursor').oninput=e=>{
    const [l,h]=extent(r,zoom)
    inspect(l+(h-l)*e.target.value/10000)
  }
  $('plot').onclick=e=>{
    const [l,h]=extent(r,zoom)
    inspect(l+(h-l)*(e.clientX-$('plot').getBoundingClientRect().left-48)/($('plot').clientWidth-58))
  }
  $('jump').onclick=()=>inspect(r.worst.t)
  for(const mode of ['full','zoom'])$(mode).onclick=()=>{zoom=mode==='zoom';t=r.worst.t;refresh()}
  $('replay').onclick=()=>{
    const actual={gap:sample(replay(m,r),r.worst.t).gap,t:r.worst.t}
    put('played',tr('Replayed ','回放结果 ')+actual.gap.toFixed(5)+' m')
    inspect(actual.t)
  }
  $('save').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify(report(m))],{type:'application/json'}))
    const a=document.createElement('a')
    a.href=url;a.download='ridgeglass.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  $('load').onclick=()=>$('file').click()
  $('file').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    try{
      if(file.size>8*1024*1024)throw Error('size')
      const data=JSON.parse(await file.text())
      backup=Object.hasOwn(data,'format')?check(data).model:clean(data)
      choose(4)
    }catch{alertText(tr('Expected a valid Ridgeglass report or grid JSON up to 8 MiB. The current model is unchanged.','请输入有效报告或网格 JSON，最大 8 MiB。当前模型未变。'))}
  }
  new ResizeObserver(()=>refresh()).observe($('map'))
}
start().catch(()=>alertText('Terrain unavailable. Reload via HTTP. 地形加载失败，请通过 HTTP 重新打开。'))
