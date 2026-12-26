import assert from 'node:assert/strict'
import grid from '../helens.json' with {type:'json'}
import bad from './invalid.json' with {type:'json'}
import {example,report,check,replay} from '../records.mjs'
import {solve,sample} from '../engine.mjs'
import {enclose} from '../verify.mjs'
const m=example(grid),saddle=example(grid,3)
const proof=report(m),r=proof.result
assert.equal(r.nominal.gap,1)
assert(Math.abs(r.worst.gap+.8167310919448)<1e-7)
assert(Math.abs(r.lift.hi-.821099)<1e-6)
assert.equal(solve({...m,camera:m.camera+.83}).lift.hi,0)
assert(solve({...m,camera:m.camera+.82}).worst.gap<0)
assert(solve(example(grid,1)).nominal.gap< -100)
assert.equal(solve(example(grid,2)).lift.hi,0)
const s=solve(saddle)
assert.equal(s.nominal.gap,-1)
assert.equal(s.worst.gap,-2)
assert.equal(s.worst.t,.5)
assert.equal(solve({...saddle,error:0}).worst.gap,-1)
assert(Math.abs(solve({...replay(m,r),error:0}).nominal.gap-r.worst.gap)<1e-8)
for(let i=0;i<4;i++){
  const p=report(example(grid,i))
  check(JSON.parse(JSON.stringify(p)))
  enclose(p.model,p.result)
}
for(const patch of [bad,{z:[0,1,2,NaN]},{z:[0,1,2,-999999]},{height:513},{width:3},
 {camera:0},{target:-1},{error:101},{a:[1,1]},{b:[-1,0]},{dx:0},{curve:'false'},{a:[null,1]}])
  assert.throws(()=>solve({...saddle,...patch}))
for(const change of [a=>a.result.worst.gap++,a=>a.result.lift.lo=1,a=>a.result.witness[0].delta=0,
 a=>a.model.z[5532]++,a=>a.result.cells++,a=>a.format='invalid']){
  const copy=structuredClone(proof)
  change(copy);assert.throws(()=>check(copy))
}
assert.throws(()=>enclose(m,{...r,lift:{lo:0,hi:0}}),/clearance/)
for(let t=0;t<=1;t+=.01)assert(sample(m,t).worst<=sample(m,t).gap)
console.log('USGS, saddle, bounds, replay, bad grids and altered proofs passed')
const limit={...saddle,width:13,z:Array(26).fill(0),a:[0,0],b:[12,0],camera:1,target:1,error:0}
limit.z[9]=1251
assert.equal(solve(limit).lift.hi,5000)
limit.z[9]+=.001
assert.equal(solve(limit).lift.hi,null)
const cm={...limit,width:3,z:[0,2,0,0,2,0],b:[2,0]}
assert.equal(solve(cm).lift.hi,2)
const corrupt=report(saddle)
corrupt.result.witness[0].i+=1e-9
assert.throws(()=>check(corrupt))
assert.throws(()=>solve({...saddle,z:[0,0,-9999,0]}))
const flat={...m,width:512,height:512,z:Array(512**2).fill(0),a:[0,0],b:[511,511],camera:1}
assert(enclose(flat,solve(flat)).visits<10000)
console.log('5000 m limit, centimetre, fractional index and plateau checks passed')
const extreme={width:512,height:2,z:Array(1024).fill(0),a:[511,0],b:[.9999994025,0],camera:1,target:.01,dx:10,dy:10,error:0,curve:false}
extreme.z[0]=-(extreme.z[1]=extreme.z[511]=8370.700836365651)
const epsilon=1-extreme.b[0],reference=(2*extreme.z[1]*epsilon-.01)*510/epsilon-1
const close=solve(extreme)
assert(Math.abs(close.lift.hi-reference)<1e-5)
enclose(extreme,close)
console.log('Near-target lift',reference,close.lift)
