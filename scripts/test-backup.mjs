import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { backupJson, backupPlan } from "../src/lib/backup.ts";

const models = Prisma.dmmf.datamodel.models;
const schema = readFileSync(new URL("../prisma/schema.prisma", import.meta.url), "utf8");

test("mọi bảng trong schema đều có trong bản sao lưu, trừ User", () => {
  const inSchema = [...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]).filter((n) => n !== "User").sort();
  assert.deepEqual(backupPlan(models).map((p) => p.model).sort(), inSchema);
});
test("bảng con lọc theo người dùng qua bảng cha, không bao giờ lọc rỗng", () => {
  const plan = new Map(backupPlan(models).map((p) => [p.model, p.where("u1")]));
  assert.deepEqual(plan.get("Transaction"), { userId: "u1" });
  assert.deepEqual(plan.get("DebtSchedule"), { debt: { userId: "u1" } });
  assert.deepEqual(plan.get("WorkoutSet"), { exercise: { workout: { userId: "u1" } } });
  for (const [m, w] of plan) assert.match(JSON.stringify(w), /"userId":"u1"/, m);
});
test("bảng không có đường về người dùng thì báo lỗi chứ không lặng lẽ bỏ qua", () => {
  assert.throws(() => backupPlan([{ name: "Lac", fields: [{ name: "id", kind: "scalar", type: "String", isList: false }] }]), /Lac/);
});
test("BigInt đổi thành số; vượt 2^53 thì giữ chuỗi", () => {
  assert.equal(backupJson({ a: 2100000000n, b: 9007199254740993n }), '{"a":2100000000,"b":"9007199254740993"}');
});
