import {execFileSync} from 'node:child_process'
import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {Wallet,JsonRpcProvider,ContractFactory,id} from 'ethers'
import solc from 'solc'
const image='offchainlabs/nitro-node@sha256:5e4898631838d39156613bedaa0ed8aaff246597e113c7f12003f44a63bff608'
const docker=(...a)=>execFileSync('docker',a,{encoding:'utf8',maxBuffer:1024*1024*3})
const key=Wallet.createRandom()
const endpoint='http://127.0.0.1:18547'
const name='synthetic-nitro-'+process.pid
const results={image,scope:'Unmodified Nitro v3.13.0 dev mode, isolated ephemeral chain. No L1, no TPS or cost estimates.',runs:[]}
let rpc,started=false
try{
 docker('run','-d','--name',name,'-p','127.0.0.1:18547:8547',image,'--dev','--init.dev-init-address='+key.address,'--http.addr=0.0.0.0','--http.api=eth,web3,net')
 started=true
 for(let i=0;i<70;i++){
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]}),signal:AbortSignal.timeout(1000)})
   results.chainId=Number((await r.json()).result)
   if(results.chainId)break
  }catch{}
  await wait(600)
 }
 assert.equal(results.chainId,412346)
 rpc=new JsonRpcProvider(endpoint,412346,{staticNetwork:true,batchMaxCount:1,cacheTimeout:-1})
 rpc.pollingInterval=90
 const w=key.connect(rpc)
 assert.ok((await rpc.getBalance(w.address))>0n,'test genesis funding')
 const source=readFileSync(new URL('Receipt.sol',import.meta.url),'utf8')
 const artifact=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'Receipt.sol':{content:source}},settings:{evmVersion:'paris',optimizer:{enabled:true,runs:200},outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}}}))).contracts['Receipt.sol'].Receipt
 const contract=await new ContractFactory(artifact.abi,artifact.evm.bytecode.object,w).deploy()
 await contract.waitForDeployment()
 async function check(ids,success,fn){
  const start=performance.now()
  const tx=await fn()
  let receipt
  try{receipt=await tx.wait(1,12000)}catch(e){if(!e.receipt)throw e;receipt=e.receipt}
  assert.equal(receipt.status,Number(success))
  return {n:ids.length,success,gas:Number(receipt.gasUsed),ms:+(performance.now()-start).toFixed(2)}
 }
 for(let i=0;i<6;i++){
  const ids=Array.from({length:4},(_,j)=>id('demo-'+i+'-'+j))
  const mark=a=>contract.mark(a,{gasLimit:25000000})
  const many=a=>contract.many(a,{gasLimit:25000000})
  const first=await check([ids[0]],true,()=>mark(ids[0]))
  const duplicate=await check([ids[0]],false,()=>mark(ids[0]))
  await check([ids[1],ids[0]],false,()=>many([ids[1],ids[0]]))
  assert.equal(await contract.used(ids[1]),false)
  const batch=await check(ids.slice(1),true,()=>many(ids.slice(1)))
  assert.ok((await Promise.all(ids.map(k=>contract.used(k)))).every(Boolean))
  if(i>0)results.runs.push({first,duplicate,batch,atomicRollback:true})
 }
 results.client=await rpc.send('web3_clientVersion',[])
 results.matrix=[]
 results.machine={platform:process.platform,arch:process.arch,node:process.version}
 // Equal user requests within each workload. No address, signature or raw transaction exported.
 // Timing includes reads, signing, polling and dev block cadence. Keep state checks outside the timer.
 const variants=[1,2,3,4,6,12].flatMap(size=>[0,4].flatMap(repeats=>[false,true].map(preflight=>({size,repeats,preflight}))))
 const mode=process.env.PROBE_MODE || 'matrix'
 assert.ok(['matrix','recovery','ack'].includes(mode))
 for(let rep=0;rep<(mode==='matrix'?5:0);rep++){
  const cycle=variants.map((_,i)=>variants[(i+rep*7)%variants.length])
  if(rep%2)cycle.reverse()
  for(const v of cycle){
   const {size,repeats,preflight}=v
   const ids=Array.from({length:12},(_,i)=>id('run-'+rep+'-'+results.matrix.length+'-'+i))
   const workload=[...ids,...ids.slice(0,repeats)]
   const start=performance.now()
   let gas=0,tx=0,skipped=0,failed=0,reads=0
   for(let i=0;i<workload.length;i+=size){
    const batch=workload.slice(i,i+size)
    let sent=batch
    if(preflight){
     reads+=batch.length
     const already=await Promise.all(batch.map(k=>contract.used(k)))
     sent=batch.filter((_,j)=>!already[j])
     skipped+=batch.length-sent.length
    }
    if(!sent.length)continue
    const receipt=await check(sent,i<12,()=>contract.many(sent,{gasLimit:25000000}))
    tx++;gas+=receipt.gas
    if(!receipt.success)failed+=sent.length
   }
   const ms=+(performance.now()-start).toFixed(2)
   assert.equal(skipped,preflight?repeats:0)
   assert.equal(failed+skipped,repeats)
   assert.ok((await Promise.all(ids.map(k=>contract.used(k)))).every(Boolean))
   results.matrix.push({...v,rep,tx,reads,gas,ms,failed,skipped,unique:12})
  }
  console.log('Finished cycle',rep+1)
  writeFileSync(new URL('result.json',import.meta.url),JSON.stringify(results))
 }
 if(mode==='matrix')assert.equal(results.matrix.length,120)
 else if(mode==='ack'){
  const {ackProbe}=await import('./ack.mjs')
  results.ack=await ackProbe({contract,rpc,check,id})
 }
 else{
  results.recovery=[]
  // Equal cohorts of 12 independent records, never split dependent orders.
  // Place one or three previously accepted IDs in mixed batches.
  for(let rep=0;rep<5;rep++)for(const stale of [false,true])for(const clashes of [1,3]){
   for(const split of [(rep%2)===0,(rep%2)===1]){
    const ids=Array.from({length:12},(_,j)=>id('recovery-'+results.recovery.length+'-'+j))
    const prior=[0,4,9].slice(0,clashes).map(j=>ids[(j+rep)%12])
    const seen=async list=>Promise.all(list.map(k=>contract.used(k)))
    const batch=a=>contract.many(a,{gasLimit:25000000})
    const before=stale?await seen(ids):null
    await check(prior,true,()=>batch(prior))
    const start=performance.now()
    const known=before??await seen(ids)
    const todo=ids.filter((_,i)=>!known[i])
    let attempts=0,reverted=0,gas=0,applied=0,refetched=0
    async function submit(list){
     const expected=!list.some(k=>prior.includes(k))
     const tx=await check(list,expected,()=>batch(list))
     gas+=tx.gas;attempts++
     if(tx.success){applied+=list.length;return}
     reverted++
     if(split&&list.length>1){
      const mid=Math.floor(list.length/2)
      await submit(list.slice(0,mid));await submit(list.slice(mid))
     }else{
      const already=await seen(list)
      refetched+=list.length
      const missing=list.filter((_,i)=>!already[i])
      assert.ok(missing.length<list.length)
      if(missing.length)await submit(missing)
     }
    }
    await submit(todo)
    const ms=+(performance.now()-start).toFixed(2)
    assert.equal(applied,12-clashes)
    assert.equal((await seen(ids)).filter(Boolean).length,12)
    assert.equal(reverted>0,stale)
    results.recovery.push({rep,stale,clashes,split,attempts,reverted,gas,ms,refetched,applied})
   }
  }
  assert.equal(results.recovery.length,40)
 }
 const text=JSON.stringify(results,null,2)
 console.log('Validated workloads:',results.ack?.length??results.recovery?.length??results.matrix.length)
 writeFileSync(new URL('result.json',import.meta.url),text)
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'Five verified receipt sequences on chain 412346 after one warm-up. Every duplicate reverted and every mixed batch rolled back. No live chain or L1.\n')
}catch(e){
 if(started)console.log(docker('logs','--tail','15',name).replace(/0x[a-fA-F0-9]{40,}/g,'[omitted]'))
 console.error(e.shortMessage||String(e.message).slice(0,190))
 process.exitCode=1
}finally{rpc?.destroy();if(started)docker('rm','-f',name)}

