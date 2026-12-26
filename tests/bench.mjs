import assert from 'node:assert/strict'
import os from 'node:os'
import grid from '../helens.json' with {type:'json'}
import {example} from '../records.mjs'
import {solve,field,validate} from '../engine.mjs'
import {enclose} from '../verify.mjs'
const seed=425731
let state=seed
const rand=()=>(state=Math.imul(1664525,state)+1013904223>>>0)/2**32
const models=[example(grid),example(grid,1),example(grid,2)]
for(let i=0;i<240;i++){
 const a=[rand()*299,rand()*319],scale=i%2?1:.04
 const b=a.map((v,d)=>v+scale*((d?319:299)*rand()-v))
 models.push({...example(grid),a,b,camera:1+rand()*6,target:1+rand()*8,error:rand()*3})
}
function fixed(m,n){
 validate(m)
 const evaluate=field(m)
 let min=Infinity,lift=0
 for(let i=0;i<=n;i++){
   const {worst}=evaluate(i/n)
   min=Math.min(min,worst)
   if(i<n)lift=Math.max(lift,-worst/(1-i/n))
 }
 return {min,lift}
}
const methods=['continuous','uniform64','uniform512','chordCheck']
const times=methods.map(()=>[])
const rows=[],failures=[]
for(let i=0;i<10;i++){solve(models[i]);fixed(models[i],512)}
for(const [i,m] of models.entries()){
 const start=performance.now(),r=solve(m),t1=performance.now()
 const low=fixed(m,64),t2=performance.now(),high=fixed(m,512),t3=performance.now()
 const audit=enclose(m,r),t4=performance.now()
 ;[t1-start,t2-t1,t3-t2,t4-t3].forEach((v,k)=>times[k].push(v))
 const pad=r.nominal.gap-2*m.error
 assert(pad<=r.worst.gap+1e-7)
 for(const [key,f] of Object.entries({low,high})){
   assert(f.min+1e-7>=r.worst.gap)
   if(r.lift.hi!==null)assert(f.lift<=r.lift.hi+1e-6)
   if(f.min>=0&&r.worst.gap<0)failures.push({key,i,a:m.a,b:m.b,camera:m.camera,target:m.target,error:m.error,computed:r.worst.gap,sampled:f.min})
 }
 rows.push({i,exact:r.worst.gap,lift:r.lift.hi,pad,low,high,visits:audit.visits})
}
const combo=key=>({
 falseClear:rows.filter(row=>row[key].min>=0&&row.exact<0).length,
 missesOver10cm:rows.filter(row=>row[key].min-row.exact>.1).length,
 maxOptimism:Math.max(...rows.map(row=>row[key].min-row.exact)),
 liftUnderByOver10cm:rows.filter(row=>row.lift!==null&&row.lift-row[key].lift>.1).length
})
const timings=Object.fromEntries(times.map((v,i)=>{
 v.sort((a,b)=>a-b)
 return [methods[i],{medianMs:v[121],p95Ms:v[230],maxMs:v.at(-1)}]
}))
assert(timings.continuous.medianMs<100)
const large={...models[0],width:512,height:512,a:[.2,1],b:[510.9,510.2],z:Array.from({length:512**2},()=>rand()*1500)}
const start=performance.now(),s=solve(large),ms=performance.now()-start
assert.equal(rows[0].low.min,1)
assert(rows[0].exact<0)
assert.equal(rows.filter(r=>r.low.min>=0&&r.exact<0).length,2)
const summary={node:process.version,arch:process.arch,os:os.platform(),seed,n:rows.length,blocked:rows.filter(row=>row.exact<0).length,
 uniform64:combo('low'),uniform512:combo('high'),paddingFalseAlarms:rows.filter(row=>row.pad<0&&row.exact>=0).length,
 timings,stress:{ms,cells:s.cells,...enclose(large,s)},failures}
console.log(JSON.stringify(summary,null,2))
