export const hardcover = 11900;
export const shipping = {
  normal: { label: "Entrega padrão", price: 0 },
  express: { label: "Entrega expressa", price: 1990 },
};
export const maxCopies = 3;
const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
export const money = (cents) => currency.format(cents / 100);
export function priceOrder(copies, delivery, price = hardcover) {
  if (
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > 999999 ||
    !Number.isInteger(copies) ||
    copies < 1 ||
    copies > maxCopies ||
    !Object.hasOwn(shipping, delivery)
  )
    throw new RangeError("Pedido inválido");
  const books = copies * price;
  const freight = shipping[delivery].price;
  return { books, freight, total: books + freight };
}
