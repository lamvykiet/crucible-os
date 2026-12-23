import test from "node:test";
import assert from "node:assert/strict";
import { createLoader } from "../src/lib/dashboardLoad.ts";
import { summarize } from "../src/lib/dashboardDue.ts";

const day="2026-03-01";
const ok=(accounts=[])=>({success:true,data:{accounts,items:[],day,complete:true}});
const card={kind:"credit_card",id:"c",dueDay:1,name:"Card",balance:5,status:"active"};
function setup(t) {
  t.mock.timers.enable({apis:["setTimeout"]});
  const calls=[];
  let state;
  const loader=createLoader(s=>{state=s},(url,options)=>new Promise((resolve,reject)=>{
    calls.push({url,options,reject,reply:(payload=ok(),status=200)=>resolve({status,ok:status===200,json:async()=>payload})});
  }));
  t.after(()=>loader.stop());
  loader.start(day);
  return {loader,calls,get state(){return state}};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test("AC-001 wait for both empty",async t=>{
  const x=setup(t);
  x.calls[0].reply(); await flush();
  assert.equal(summarize(x.state).empty,false);
  x.calls[1].reply(); await flush();
  assert.equal(summarize(x.state).empty,true);
});
for(const failed of [0,1]) for(const status of [500,200]) {
  test("AC-002 failure source "+failed+" status "+status,async t=>{
    const x=setup(t);
    x.calls[failed].reply({success:false},status);
    const payload=ok([card]);
    payload.data.items=[{debtId:"a",name:"A",period:1,dueDate:day,payment:5,status:"projected"}];
    x.calls[1-failed].reply(payload); await flush();
    assert.equal(summarize(x.state).visible.length,1);
    x.loader.start(day);
    x.calls[2+failed].reply({success:false},status);
    x.calls[3-failed].reply(); await flush();
    assert.equal(summarize(x.state).empty,false);
  });
}
test("AC-003/013 failed network and malformed payload recover",async t=>{
  const x=setup(t);
  x.calls[0].reject(Error()); x.calls[1].reply({}); await flush();
  assert.equal(x.state.debts.state,"error"); assert.equal(x.state.cards.state,"error");
  x.loader.retry(day); x.calls[2].reply(); x.calls[3].reply(); await flush();
  assert.equal(summarize(x.state).empty,true);
});
test("AC-004/011/016 timeout, stale reply, retry and new date",async t=>{
  const x=setup(t);
  x.calls[1].reply(ok([card])); await flush();
  assert.equal(x.state.cards.rows.length,1);
  t.mock.timers.tick(9999); assert.equal(x.state.debts.state,"loading");
  t.mock.timers.tick(1); assert.equal(x.state.debts.state,"error");
  x.loader.retry(day); assert.equal(x.calls.length,3);
  x.calls[2].reply(); await flush();
  x.calls[0].reply({},500); await flush();
  assert.equal(x.state.debts.state,"complete"); assert.equal(x.state.cards.rows.length,1);
  x.loader.retry("2026-03-02");
  assert.equal(x.calls.length,5); assert.match(x.calls[3].url,/2026-03-02/);
  for(const c of x.calls) assert.equal(c.options.method,"GET");
});
test("AC-012 late A after B, forbidden and expired",async t=>{
  const x=setup(t);
  x.loader.start(day);
  x.calls[1].reply(ok([card])); x.calls[0].reply({},401); await flush();
  assert.equal(x.state.cards.rows.length,0); assert.equal(x.state.expired,false);
  x.calls[2].reply({},403); x.calls[3].reply(ok([card])); await flush();
  assert.equal(x.state.debts.state,"forbidden"); assert.equal(x.state.cards.rows.length,1);
  x.loader.retry(day); assert.equal(x.calls.length,4);
  x.loader.start(day); x.calls[5].reply(ok([card])); await flush();
  x.calls[4].reply({},401); await flush();
  assert.equal(x.state.expired,true); assert.equal(x.state.cards.rows.length,0);
});
