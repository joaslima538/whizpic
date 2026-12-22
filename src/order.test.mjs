import test from "node:test";
import assert from "node:assert/strict";
import { priceOrder, money } from "./order.js";
test("Frete por pedido e totais em centavos para cada quantidade", () => {
  for (const copies of [1, 2, 3]) {
    const books = copies * 11900;
    assert.deepEqual(priceOrder(copies, "normal"), {
      books,
      freight: 0,
      total: books,
    });
    assert.deepEqual(priceOrder(copies, "express"), {
      books,
      freight: 1990,
      total: books + 1990,
    });
  }
  assert.match(money(25790), /^R\$\s257,90$/);
});
test("A simulação rejeita quantidade ou frete desconhecidos", () => {
  for (const n of [0, -1, 4, 1.5, "2", NaN, Infinity, null])
    assert.throws(() => priceOrder(n, "normal"), RangeError);
  for (const key of ["", "inexistente", "toString", undefined])
    assert.throws(() => priceOrder(1, key), RangeError);
});
