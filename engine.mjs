// Vertical clearance on a grid of bilinear height patches, in metres.
const within=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b
export function validate(m){
  const ok=(b,s)=>{if(!b)throw new Error(s)}
  ok(m && typeof m==='object','model')
  const {width:w,height:h,z,dx,dy,a,b,camera,target,error,curve}=m
  ok([w,h].every(v=>Number.isInteger(v)&&within(v,2,512)),'size')
  ok([dx,dy].every(v=>within(v,1,1000)),'spacing')
  ok(Array.isArray(z)&&z.length===w*h,'grid')
  for(let i=0;i<z.length;i++)ok(within(z[i],-12000,12000)&&z[i]!==-9999,'heights')
  for(const p of [a,b])ok(Array.isArray(p)&&p.length===2&&within(p[0],0,w-1)&&within(p[1],0,h-1),'point')
  ok(a[0]!==b[0]||a[1]!==b[1],'coincident')
  ok([camera,target].every(v=>within(v,.01,5000)),'offset')
  ok(within(error,0,100)&&typeof curve==='boolean','settings')
}
export const point=(m,t)=>m.a.map((v,d)=>v+(m.b[d]-v)*t)
export const distance=m=>Math.sqrt(((m.b[0]-m.a[0])*m.dx)**2+((m.b[1]-m.a[1])*m.dy)**2)
function weights({width:w,height:h},[x,y]){
  const i=Math.max(0,Math.min(w-2,Math.floor(x))), j=Math.max(0,Math.min(h-2,Math.floor(y)))
  const u=x-i,v=y-j,k=j*w+i
  return [[k,(1-u)*(1-v)],[k+1,u*(1-v)],[k+w,(1-u)*v],[k+w+1,u*v]]
}
export const elevation=(m,p)=>weights(m,p).reduce((s,[i,w])=>s+m.z[i]*w,0)
export function field(m){
  const A=weights(m,m.a), B=weights(m,m.b)
  const origin=m.z[A.reduce((best,v)=>v[1]>best[1]?v:best)[0]]
  const K=m.curve?(((m.a[0]-m.b[0])*m.dx)**2+((m.a[1]-m.b[1])*m.dy)**2)/(2*6371000):0
  return t=>{
    const c=new Map()
    function add(list,f){for(const [i,v] of list)if(v)c.set(i,(c.get(i)||0)+v*f)}
    add(A,1-t);add(B,t);add(weights(m,point(m,t)),-1)
    let gap=(1-t)*m.camera+t*m.target-K*t*(1-t),l1=0
    for(const [i,v] of c){gap+=v*(m.z[i]-origin);l1+=Math.abs(v)}
    return {gap,worst:gap-m.error*l1,c}
  }
}
export const sample=(m,t)=>field(m)(t)
function crossings({a,b}){
  const ticks=new Set([0,1])
  for(let d=0;d<2;d++){
    for(let k=Math.floor(Math.min(a[d],b[d]))+1;k<Math.max(a[d],b[d]);k++)
      ticks.add((k-a[d])/(b[d]-a[d]))
  }
  return [...ticks].sort((u,v)=>u-v)
}
// Fit in a local coordinate on each patch to avoid powers of long grid distances.
function quad(l,m,r){
  const a=2*((r-m)+(l-m))
  return [a,r-l-a,l]
}
function split([a,b,c],cuts){
  const add=x=>{if(x>0&&x<1)cuts.add(x)}
  if(a===0){if(b)add(-c/b);return}
  const disc=b*b-4*a*c
  if(disc<=0)return
  const q=-.5*(b+(b<0?-1:1)*Math.sqrt(disc))
  add(q/a);add(c/q)
}
const at=([a,b,c],x)=>(a*x+b)*x+c
function pieces(m,f){
  const nominal=[], worst=[], ts=crossings(m)
  for(let k=1;k<ts.length;k++){
    const t=ts[k-1], len=ts[k]-t
    const rows=[f(t),f(t+len/2),f(ts[k])]
    const q=quad(...rows.map(r=>r.gap))
    nominal.push({t,len,q,left:0,right:1})
    // Combine coefficients of the SAME node before taking absolute values.
    const cuts=new Set([0,1]), polynomials=[]
    if(m.error)for(const i of new Set(rows.flatMap(r=>[...r.c.keys()]))){
      const p=quad(...rows.map(r=>r.c.get(i)??0))
      polynomials.push(p);split(p,cuts)
    }
    const xs=[...cuts].sort((u,v)=>u-v)
    for(let j=1;j<xs.length;j++){
      const left=xs[j-1],right=xs[j],r=q.slice()
      for(const p of polynomials){
        const scale=m.error*Math.sign(at(p,(left+right)/2))
        for(let s=0;s<3;s++)r[s]-=scale*p[s]
      }
      worst.push({t,len,q:r,left,right})
    }
  }
  return {nominal,worst}
}
function minimum(parts,lift=0){
  let gap=Infinity,t=0
  for(const part of parts){
    const {q:[a,s,c],left,right,len,t:start}=part
    const b=s+lift*len
    function test(x){
      const z=(a*x+b)*x+c+lift*start
      if(z<gap){gap=z;t=start+x*len}
    }
    test(left);test(right)
    if(a>0){
      const x=-b/(2*a)
      if(x>left&&x<right)test(x)
    }
  }
  return {t:1-Math.min(1,t),gap}
}
function negligible(hit){
  // Keep altitude tolerance below 0.1 micrometre after dividing by 1-t.
  return hit.gap>=-Math.min(1e-10,1e-7*(1-hit.t))
}
function bracket(parts,hit){
  if(negligible(hit))return {lo:0,hi:0}
  let lo=0,hi=5000
  if(!negligible(minimum(parts,hi)))return {lo:hi,hi:null}
  while(hi-lo>1e-6){
    const mid=(lo+hi)/2
    if(minimum(parts,mid).gap<0)lo=mid
    else hi=mid
  }
  // An exact centimetre boundary can sit inside the numerical bracket.
  const cm=Math.ceil(lo*100)/100
  if(cm>=lo&&cm<hi&&negligible(minimum(parts,cm)))hi=cm
  return {lo,hi}
}
export function solve(m){
  validate(m)
  // Build from B towards A. The lift multiplier is then the local
  // parameter itself, avoiding cancellation in 1-t at a near-B contact.
  const reversed={...m,a:m.b,b:m.a,camera:m.target,target:m.camera}
  const f=field(m), parts=pieces(reversed,field(reversed))
  const nominal=minimum(parts.nominal),worst=minimum(parts.worst)
  const witness=[]
  for(const [i,c] of f(worst.t).c)if(Math.abs(c)>1e-12&&m.error)witness.push({i,delta:-Math.sign(c)*m.error})
  const lift=bracket(parts.worst,worst)
  const contact=minimum(parts.worst,lift.lo)
  return {nominal,worst,lift,contact,witness,
    cells:parts.nominal.length,pieces:parts.worst.length,metres:distance(m)}
}
