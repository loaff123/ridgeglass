import {elevation,point,field,distance} from './engine.mjs'

const clamp=x=>Math.max(0,Math.min(1,x))
const ramps=[[41,81,76],[70,111,94],[112,148,115],[161,178,132],[196,196,153],[214,203,165],[193,172,143],[215,204,183],[250,249,239]]
export function relief(canvas,m){
  const w=canvas.width=1050,h=canvas.height=1120,ctx=canvas.getContext('2d')
  const W=m.width,H=m.height,ox=(W-1)/(w-1),oy=(H-1)/(h-1)
  const image=ctx.createImageData(w,h)
  let min=Infinity,max=-Infinity
  for(const z of m.z){min=Math.min(min,z);max=Math.max(max,z)}
  const span=max-min||1,step=span>600?100:span/15
  const z=(x,y)=>m.z[Math.min(H-1,Math.max(0,y))*W+Math.min(W-1,Math.max(0,x))]
  const shade=new Float32Array(W*H)
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const u=(z(i+1,j)-z(i-1,j))/m.dx,v=(z(i,j+1)-z(i,j-1))/m.dy
    shade[j*W+i]=(.66*u+.49*v+.71)/Math.hypot(1,u,v)
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i*ox,y=j*oy,I=Math.min(Math.floor(x),W-2),J=Math.min(Math.floor(y),H-2)
    const a=x-I,b=y-J,k=I+J*W
    const mix=arr=>(1-b)*((1-a)*arr[k]+a*arr[k+1])+b*((1-a)*arr[k+W]+a*arr[k+W+1])
    const height=mix(m.z),s=mix(shade)
    const f=clamp((height-min)/span)*7.9999,l=Math.floor(f)
    const levels=height/step,iso=Math.abs(levels-Math.round(levels))
    const strength=clamp((.035-iso)*26)*clamp((1.05-s)*1.1)
    const lum=.59+.57*s-.17*strength
    const off=4*(i+j*w)
    for(let c=0;c<3;c++)image.data[off+c]=(ramps[l][c]*(1-f+l)+ramps[l+1][c]*(f-l))*lum+9
    image.data[off+3]=255
  }
  ctx.putImageData(image,0,0)
}
const text=(x,y,s,anchor='middle',attrs='')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" '+attrs+'>'+s+'</text>'
const line=(x,y,u,v,style)=>'<path d="M'+x+' '+y+'L'+u+' '+v+'" '+style+'/>'
const circle=(x,y,r,s)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+s+'/>'
export function overlay(svg,m,t,geo,tr){
  const {width:w,height:h}=svg.getBoundingClientRect()
  const pos=([x,y])=>[x*w/(m.width-1),y*h/(m.height-1)]
  const [x,y]=pos(m.a),[u,v]=pos(m.b),[p,q]=pos(point(m,t))
  const label='font-size="'+(w>440?12:10)+'" fill="white" style="paint-order:stroke;stroke:#16362dcc;stroke-width:3;letter-spacing:.12em"'
  let html=geo?text(w*.24,h*.29,tr('TOUTLE VALLEY','图特尔河谷'),'middle',label)+
    text(w*.74,h*.83,tr('MOUNT ST. HELENS','圣海伦斯火山'),'middle',label)+
    text(w*.825,h*.189,tr('SPIRIT LAKE','斯皮里特湖'),'middle',label):''
  html+=line(x,y,u,v,'stroke="#142e26" stroke-width="6"')+line(x,y,u,v,'stroke="#fff7d6" stroke-width="3"')
  for(const [i,j,name,c] of [[x,y,'A','#163f33'],[u,v,'B','#a33612']]){
    const near=Math.hypot(i-p,j-q)<18
    const cx=Math.max(16,Math.min(w-16,i+(near?(i>w/2?-26:26):0)))
    const cy=Math.max(16,Math.min(h-16,j))
    html+=line(i,j,cx,cy,'stroke="#fffdf2" stroke-width="3"')+circle(cx,cy,14,'fill="'+c+'" stroke="white" stroke-width="2.5"')+
      text(cx,cy+5,name,'middle','font-size="14" font-weight="bold" fill="white"')
  }
  html+=circle(p,q,5,'fill="#ffb235" stroke="#142e26" stroke-width="2"')
  svg.innerHTML=html
}
export function extent(r,zoom){
  const f=zoom?Math.min(1,80/r.metres):1
  const start=Math.max(0,Math.min(1-f,r.worst.t-f/2))
  return [start,start+f]
}
export function plot(svg,m,r,t,zoom,tr){
  const {width:w,height:h}=svg.getBoundingClientRect()
  const [start,end]=extent(r,zoom)
  const a=elevation(m,m.a)+m.camera,b=elevation(m,m.b)+m.target
  const K=m.curve?distance(m)**2/12742000:0
  const evaluate=field(m)
  function row(t){
    const {gap,worst}=evaluate(t)
    return {t,j:zoom?gap:elevation(m,point(m,t))+K*t*(1-t),k:zoom?worst:a+(b-a)*t}
  }
  const rows=Array.from({length:501},(_,i)=>row(start+(end-start)*i/500))
  for(const s of [t,r.worst.t,r.nominal.t])if(s>=start&&s<=end)rows.push(row(s))
  rows.sort((a,b)=>a.t-b.t)
  const vals=rows.flatMap(d=>[d.j,d.k])
  if(zoom)vals.push(0)
  let top=Math.max(...vals),bot=Math.min(...vals)
  const ext=Math.max(.1,(top-bot)*.08)
  top+=ext;bot-=ext
  const x=t=>48+(w-58)*(t-start)/(end-start),y=z=>12+(h-40)*(top-z)/(top-bot)
  const path=k=>rows.map(d=>x(d.t).toFixed(2)+','+y(d[k]).toFixed(2)).join(' ')
  let html='<g fill="#52665e" font-size="11" font-family="monospace">'
  for(let i=0;i<=3;i++){
    const val=bot+(top-bot)*i/3,py=y(val)
    html+=line(48,py,w-10,py,'stroke="#d8ddd4"')+text(42,py+4,val.toFixed(top-bot<12?1:0),'end')
  }
  for(let i=0;i<=2;i++){
    const pos=start+i*(end-start)/2,metres=pos*r.metres
    html+=text(x(pos),h-7,(!zoom&&r.metres>=1000?(metres/1000).toFixed(2)+' km':metres.toFixed(0)+' m'),['start','middle','end'][i])
  }
  html+='</g>'
  if(!zoom)html+='<polygon points="48,'+(h-28)+' '+path('j')+' '+(w-10)+','+(h-28)+'" fill="#d6e4d4"/>'
  if(zoom)html+=line(48,y(0),w-10,y(0),'stroke="#62776d" stroke-width="1.5"')
  html+='<polyline points="'+path('j')+'" fill="none" stroke="#17604d" stroke-width="2"/>'+
    '<polyline points="'+path('k')+'" fill="none" stroke="#b74415" stroke-width="2" stroke-dasharray="6 3"/>'
  const cur=row(t)
  html+=line(x(t),10,x(t),h-28,'stroke="#183a34" stroke-dasharray="3 3"')+
    circle(x(t),y(cur.k),4,'fill="#ffb235" stroke="#183a34" stroke-width="1.5"')
  svg.innerHTML=html
}
