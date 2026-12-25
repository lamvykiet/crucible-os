import test from "node:test";
import assert from "node:assert/strict";
import { bubbles } from "../src/lib/bubblePack.ts";

test("bong bóng: không đè nhau, nằm trọn trong khung, diện tích tỷ lệ với tiền", () => {
  for (const values of [[5], [9, 9], [8200, 5600, 4000, 1200, 949, 332], [1e7, 1, 1, 1, 1, 1, 1, 1], Array(8).fill(3)]) {
    for (const [w, h] of [[300, 340], [500, 380]]) {
      const p = bubbles(values, w, h);
      assert.equal(p.length, values.length);
      p.forEach((a, i) => {
        assert.ok(a.x - a.r >= -0.5 && a.x + a.r <= w + 0.5 && a.y - a.r >= -0.5 && a.y + a.r <= h + 0.5);
        p.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r - 0.5));
        assert.ok(Math.abs((a.r / p[0].r) ** 2 - values[i] / values[0]) < 1e-9);
      });
    }
  }
  assert.deepEqual(bubbles([], 300, 300), []);
});
