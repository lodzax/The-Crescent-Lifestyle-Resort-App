// The cost of one delivery line. The cost is stored as a unit cost, and the line total as quantity x unit cost to the
// cent. A supplier's invoice gives the line total, so entering it works out the unit cost (kept to four decimals, enough
// to give the same total back).

export const lineTotal = (quantity: number, unitCost: number): number => Math.round(quantity * unitCost * 100) / 100;

// The unit cost that makes `quantity` cost `total`
export const unitCostFor = (quantity: number, total: number): number => quantity > 0 ? Math.round((total / quantity) * 10000) / 10000 : 0;

const text = (n: number, places: number) => String(+n.toFixed(places));
export const totalText = (quantity: string, unitCost: string): string => {
  const q = Number(quantity), u = Number(unitCost);
  return quantity !== '' && unitCost !== '' && q > 0 && u >= 0 ? text(lineTotal(q, u), 2) : '';
};
export const unitCostText = (quantity: string, total: string): string => {
  const q = Number(quantity), t = Number(total);
  return quantity !== '' && total !== '' && q > 0 && t >= 0 ? text(unitCostFor(q, t), 4) : '';
};
