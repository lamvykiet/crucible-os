import test from "node:test";
import assert from "node:assert/strict";
import { parseDue, summarize, validDay } from "../src/lib/dashboardDue.ts";
import { readSchedule } from "../src/lib/dashboardDueQuery.ts";

const day = "2026-03-01";
const debt = (debtId, dueDate, period=1) => ({debtId, dueDate, period, name:"A", payment:25, status:"projected"});
const card = (dueDay, id="c") => ({id, dueDay, balance:10, name:"B", kind:"credit_card", status:"active"});
const cards = (accounts, d=day) => parseDue("cards", d, {success:true,data:{accounts}});
const debts = items => parseDue("debts", day, {success:true,data:{items,day,complete:true}});

test("AC-005/006/012/016 scoped read with old periods", async () => {
  const fixtures = [...Array(24).fill("2025-01-01"),"2026-01-29","2026-01-30",day,"2026-03-31","2026-04-01","2026-03-02"]
    .map((d,i)=>({debtId:String(i),period:1,dueDate:new Date(d),status:"projected",payment:20, debt:{name:"A",userId:"u",status:"active"}}));
  fixtures.push({...fixtures[0],dueDate:new Date(day),status:"paid"},
    {...fixtures[0],dueDate:new Date(day),debt:{userId:"v",status:"active"}},
    {...fixtures[0],dueDate:new Date(day),debt:{userId:"u",status:"settled"}});
  const rows = await readSchedule("u",day,async ({where,take})=>{
    assert.equal(take,undefined);
    assert.deepEqual(where.debt,{userId:"u",status:"active"});
    return fixtures.filter(r=>r.debt.userId===where.debt.userId && r.debt.status===where.debt.status &&
      r.status===where.status && r.dueDate>=where.dueDate.gte && r.dueDate<where.dueDate.lt);
  });
  assert.deepEqual(debts(rows).rows.map(r=>r.days),[-30,0,30,1]);
  assert.equal(validDay("2026-02-29"),false);
});
test("AC-007/010 same name, earlier date, period, ordering and count",()=>{
  const a=debts([debt("b","2026-03-02"),debt("b","2026-02-24",2),debt("a","2026-03-03")]);
  assert.deepEqual(a.rows.map(r=>[r.id,r.days,r.extra]),[["b",-5,1],["a",2,0]]);
  const b=cards(["4","3","2","1"].map(id=>card(3,id)));
  const list=summarize({debts:a,cards:b});
  assert.deepEqual(list.visible.map(r=>r.id),["b","a","1","2"]);
  assert.equal(list.more,2);
  assert.deepEqual(summarize({debts:a,cards:{...b,rows:b.rows.reverse()}}),list);
  assert.equal(debts([debt("a",day,2),debt("a",day)]).rows[0].period,1);
});
test("AC-008/009/015 month boundaries",()=>{
  for(const d of ["2026-04-30","2026-02-28","2028-02-29"])
    assert.equal(cards([card(31)],d).rows[0].date,d);
  const out=cards([card(1),{...card(3),status:"closed"},{...card(4),balance:0},
    {...card(5),kind:"bank"},card(null,"bad")],"2026-12-31");
  assert.equal(out.state,"partial");
  assert.deepEqual(out.rows.map(r=>[r.date,r.days]),[["2027-01-01",1]]);
  assert.equal(cards([card(1)]).rows[0].days,0);
  assert.equal(debts([debt("x",day)]).rows[0].days,0);
});
test("AC-013 invalid rows and truncated results",()=>{
  const out=debts([debt("a",day),debt("",day),debt("b","2026-02-30"),{...debt("z",day),payment:null}]);
  assert.equal(out.rows.length,1);
  assert.equal(out.state,"partial");
  assert.equal(parseDue("cards",day,{success:true,data:{accounts:[],hasMore:true}}).state,"partial");
});
