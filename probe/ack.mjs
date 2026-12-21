// Private ephemeral dev chain only. Simulate an ignored receipt and late, unrelated writes.
// Equal final flags can correspond to opposite transaction outcomes.
import assert from 'node:assert/strict'
export function reconcile({receipt,flags,coupled}){
 if(!receipt)return {decision:'UNKNOWN',retry:[]}
 if(flags.length!==6||flags.some(f=>typeof f!=='boolean'))return {decision:'CHECK',retry:[]}
 if(receipt.status===1)return {decision:flags.every(Boolean)?'CONFIRMED':'CHECK',retry:[]}
 if(receipt.status!==0||coupled)return {decision:'HOLD',retry:[]}
 const retry=flags.flatMap((used,i)=>used?[]:[i])
 return {decision:retry.length?'RETRY_MISSING':'OTHER_TRANSACTION',retry}
}
export async function ackProbe({contract,rpc,check,id}){
 const rows=[]
 for(let rep=0;rep<5;rep++)for(const coupled of [false,true])for(const variant of ['accepted','prior','late-fill']){
  const ids=Array.from({length:6},(_,k)=>id('ack-'+rows.length+'-'+k))
  const batch=list=>contract.many(list,{gasLimit:25000000})
  const used=()=>Promise.all(ids.map(k=>contract.used(k)))
  const prior=ids[rep%ids.length],rest=ids.filter(k=>k!==prior)
  if(variant!=='accepted')await check([prior],true,()=>batch([prior]))
  const tx=await batch(ids)
  // Wait for the harness to mine, without handing the receipt to the observer.
  try{await tx.wait(1,12000)}catch(e){if(!e.receipt)throw e}
  if(variant==='late-fill')await check(rest,true,()=>batch(rest))
  const flags=await used()
  const before=flags.filter(Boolean).length
  assert.equal(before,variant==='prior'?1:6)
  const unknown=reconcile({receipt:null,flags,coupled})
  assert.deepEqual(unknown,{decision:'UNKNOWN',retry:[]})
  const receipt=await rpc.getTransactionReceipt(tx.hash)
  assert.ok(receipt&&receipt.hash===tx.hash)
  assert.equal(receipt.status,Number(variant==='accepted'))
  const {decision,retry}=reconcile({receipt,flags,coupled})
  const expected=variant==='accepted'?'CONFIRMED':coupled?'HOLD':variant==='prior'?'RETRY_MISSING':'OTHER_TRANSACTION'
  assert.equal(decision,expected)
  const pending=retry.map(i=>ids[i])
  if(pending.length){
   assert.deepEqual(pending,rest)
   await check(pending,true,()=>batch(pending))
  }
  const after=(await used()).filter(Boolean).length
  assert.equal(after,coupled&&variant==='prior'?1:6)
  rows.push({rep,coupled,variant,before,withoutReceipt:unknown.decision,unknownRetries:unknown.retry.length,
   receiptStatus:receipt.status,decision,retriedItems:pending.length,after})
 }
 assert.equal(rows.length,30)
 return rows
}
