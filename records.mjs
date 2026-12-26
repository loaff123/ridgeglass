import {solve,validate,sample,elevation,point,distance} from './engine.mjs'

export const presets=[
  {a:[132,18],b:[175,206],camera:1.7,target:1,error:2,curve:true},
  {a:[133,20],b:[177,215],camera:1.7,target:1,error:2,curve:true},
  {a:[133,20],b:[175,206],camera:1.7,target:1,error:2,curve:true},
  {width:2,height:2,z:[0,12,12,0],dx:40,dy:40,a:[0,0],b:[1,1],camera:5,target:5,error:1,curve:false}
]
export function example(grid,id=0){
  const p=presets[id]
  return {...(p.z?{}:grid),...p,a:p.a.slice(),b:p.b.slice()}
}
export function clean(raw){
  validate(raw)
  const {width,height,z,dx,dy,a,b,camera,target,error,curve}=raw
  return {width,height,z,dx,dy,a,b,camera,target,error,curve}
}
export function report(raw){
  const model=clean(raw)
  return {format:'ridgeglass/1',model,result:solve(model)}
}
export function replay(m,result){
  const z=m.z.slice()
  for(const {i,delta} of result.witness)z[i]+=delta
  return {...m,z}
}
function equal(a,b){
  if(typeof a==='number')return a===b
  if(a===null||typeof a!=='object')return a===b
  return b!==null&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)
    &&Object.keys(a).length===Object.keys(b).length
    &&Object.keys(a).every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]))
}
export function check(r){
  const proof=report(r.model)
  if(!equal(proof,r))throw Error('proof')
  const {model:m,result:s}=proof
  const altered=replay(m,s)
  const t=s.worst.t
  const gap=(1-t)*(elevation(altered,m.a)+m.camera)+t*(elevation(altered,m.b)+m.target)
    -elevation(altered,point(m,t))-(m.curve?distance(m)**2*t*(1-t)/12742000:0)
  if(Math.abs(gap-s.worst.gap)>1e-7||Math.abs(sample(m,t).worst-gap)>1e-7)throw Error('witness')
  return proof
}
