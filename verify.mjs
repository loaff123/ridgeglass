// Independent numerical check. No polynomial recovery or root finding.
// Bound every possible perturbed patch by subdividing its chords.
export function enclose(m,r){
  const {width:w,height:h,z,a,b,camera,target,error:e}=m
  const x=b[0]-a[0],y=b[1]-a[1]
  const k=m.curve?((x*m.dx)**2+(y*m.dy)**2)/12742000:0
  const tol=1e-6
  const offsets=new Map()
  for(const v of r.witness){
    if(!Number.isInteger(v.i)||v.i<0||v.i>=z.length||offsets.has(v.i)||Math.abs(v.delta)>e)throw Error('node')
    offsets.set(v.i,v.delta)
  }
  let visits=0
  function value(t){
    if(++visits>200000)throw Error('verification budget')
    const c=new Map()
    function add(px,py,f){
      for(let j=Math.floor(py);j<=Math.ceil(py);j++)for(let i=Math.floor(px);i<=Math.ceil(px);i++){
        if(i<0||i>=w||j<0||j>=h)continue
        const idx=i+j*w
        c.set(idx,(c.get(idx)||0)+f*(1-Math.abs(i-px))*(1-Math.abs(j-py)))
      }
    }
    add(a[0]+x*t,a[1]+y*t,-1);add(...a,1-t);add(...b,t)
    let g=camera+t*(target-camera)-k*t*(1-t),risk=0,shift=0
    for(const [i,s] of c){
      g+=s*z[i];risk+=e*Math.abs(s);shift+=s*(offsets.get(i)||0)
    }
    return {t,g,w:g-risk,replayed:g+shift}
  }
  const hit=value(r.worst.t),touch=value(r.contact.t)
  if(Math.abs(hit.w-r.worst.gap)>tol||Math.abs(hit.replayed-hit.w)>tol||
    Math.abs(value(r.nominal.t).g-r.nominal.gap)>tol||
    (r.lift.lo>0&&touch.w+(1-touch.t)*r.lift.lo>tol))throw Error('contact')
  const edges=[0,1]
  for(const [len,p,d] of [[w,a[0],x],[h,a[1],y]])if(d)for(let i=1;i<len-1;i++){
    const t=(i-p)/d
    if(t>0&&t<1)edges.push(t)
  }
  edges.sort((l,u)=>l-u)
  function slack(v){
    return Math.min(v.g-r.nominal.gap,v.w-r.worst.gap,
      r.lift.hi===null?Infinity:v.w+(1-v.t)*r.lift.hi)
  }
  function certify(L,R,bound){
    const s=Math.min(slack(L),slack(R))
    if(s < -tol)throw Error('clearance')
    if(s+tol>=bound*(R.t-L.t)**2/4)return
    const M=value((L.t+R.t)/2)
    certify(L,M,bound);certify(M,R,bound)
  }
  let L=value(0)
  for(const t of edges.slice(1)){
    const mid=.5*(L.t+t)
    const i=Math.min(w-2,Math.floor(a[0]+x*mid))+w*Math.min(h-2,Math.floor(a[1]+y*mid))
    const cross=Math.abs(z[i]-z[i+1]-z[i+w]+z[i+w+1])
    const R=value(t)
    // Disjoint interpolation supports can saturate the 2e bound over
    // an entire flat patch. Avoid subdividing this plateau pointlessly.
    const loss=(k+Math.abs(x*y)*cross)*(R.t-L.t)**2/4
    const residual=v=>v.g-Math.max(r.nominal.gap,r.worst.gap+2*e,
      r.lift.hi===null?-Infinity:2*e-(1-v.t)*r.lift.hi)
    if(Math.min(residual(L),residual(R))-loss< -tol)
      certify(L,R,k+Math.abs(x*y)*(cross+4*e))
    L=R
  }
  return {visits,toleranceMetres:tol}
}
