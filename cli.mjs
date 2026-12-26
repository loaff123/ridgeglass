import {enclose} from './verify.mjs'
import fs from 'node:fs'
import {example,report,check} from './records.mjs'
const read=file=>{
  if(fs.statSync(file).size>8*1024*1024)throw Error('size')
  return JSON.parse(fs.readFileSync(file,'utf8'))
}
try {
  const [action,file,...extra]=process.argv.slice(2)
  if(extra.length)throw Error('usage')
  if(action==='--check'&&file){
    const r=check(read(file))
    console.log(JSON.stringify({verified:true,bound:enclose(r.model,r.result),...r.result}))
  }else if([undefined,'--json','--input'].includes(action)&&(action==='--input'?!!file:!file)){
    const m=file?read(file):example(read(new URL('helens.json',import.meta.url)))
    const proof=report(m)
    console.log(JSON.stringify(action==='--json'||file?proof:proof.result,null,file||action?0:2))
  }else throw Error('usage')
}catch(e){
  console.error('Cannot verify or analyse:',e instanceof SyntaxError?'invalid JSON':e.code||e.message)
  process.exitCode=1
}
