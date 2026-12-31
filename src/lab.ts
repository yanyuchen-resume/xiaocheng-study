import { rounded } from './arithmetic';
export function interest(principal: number, rate: number, years: number) {
  if (
    ![principal, rate, years].every(Number.isInteger) ||
    principal < 1 ||
    principal > 1000000 ||
    rate < 0 ||
    rate > 100 ||
    years < 1 ||
    years > 30
  )
    throw Error('请检查本金、利率和年数');
  return rounded({
    n: BigInt(principal) * BigInt(rate + 100) ** BigInt(years),
    d: 100n ** BigInt(years),
  });
}
export function curve(q: number) {
  if (!Number.isInteger(q) || q < 0 || q > 10) throw Error('产量应在 0 到 10 之间');
  return { cost: q * q + 5, slope: 2 * q };
}
