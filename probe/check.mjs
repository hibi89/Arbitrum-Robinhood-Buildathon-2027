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
 const text=JSON.stringify(results,null,2)
 console.log(text)
 writeFileSync(new URL('result.json',import.meta.url),text)
 if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'Five verified receipt sequences on chain 412346 after one warm-up. Every duplicate reverted and every mixed batch rolled back. No live chain or L1.\n')
}catch(e){
 if(started)console.log(docker('logs','--tail','15',name).replace(/0x[a-fA-F0-9]{40,}/g,'[omitted]'))
 console.error(e.shortMessage||String(e.message).slice(0,190))
 process.exitCode=1
}finally{rpc?.destroy();if(started)docker('rm','-f',name)}

