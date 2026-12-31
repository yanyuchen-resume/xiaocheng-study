// A deliberately small numeric language. No identifiers, exponentiation, calls or assignment.
type Ratio = { n: bigint; d: bigint };
export function calculate(raw: string, money = false): Ratio {
  let input = raw
    .normalize('NFKC')
    .trim()
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('−', '-');
  if (money) input = input.replace(/元$/, '').trim();
  const fail = (): never => {
    throw Error('只支持数字、括号、百分号与四则运算，请检查分母和单位。');
  };
  if (!input || input.length > 96 || /\d\s+\d/.test(input)) fail();
  input = input.replace(/\s/g, '');
  let i = 0;
  function atom(): Ratio {
    const sign = input[i] === '-' ? -1n : 1n;
    if (input[i] === '-' || input[i] === '+') i++;
    let v: Ratio;
    if (input[i] === '(') {
      i++;
      v = sum();
      if (input[i++] !== ')') fail();
    } else {
      const m = /^(\d+)(?:\.(\d+))?/.exec(input.slice(i)) ?? fail();
      i += m[0].length;
      v = { n: BigInt(m[1] + (m[2] || '')), d: 10n ** BigInt(m[2]?.length || 0) };
    }
    v.n *= sign;
    if (input[i] === '%') {
      v.d *= 100n;
      i++;
    }
    return v;
  }
  function product(): Ratio {
    const v = atom();
    while (input[i] === '*' || input[i] === '/') {
      const divide = input[i++] === '/',
        other = atom();
      v.n *= divide ? other.d : other.n;
      v.d *= divide ? other.n : other.d;
      if (!v.d) fail();
    }
    return v;
  }
  function sum(): Ratio {
    const v = product();
    while (input[i] === '+' || input[i] === '-') {
      const sign = input[i++] === '+' ? 1n : -1n,
        other = product();
      v.n = v.n * other.d + sign * other.n * v.d;
      v.d *= other.d;
    }
    return v;
  }
  const result = sum();
  if (i !== input.length) fail();
  if (result.d < 0n) return { n: -result.n, d: -result.d };
  return result;
}
export function rounded({ n, d }: Ratio, places = 2) {
  const amount = ((n < 0n ? -n : n) * 10n ** BigInt(places) * 2n + d) / (2n * d);
  const digits = String(amount).padStart(places + 1, '0');
  return (
    (n < 0n && amount ? '-' : '') +
    (places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits)
  );
}
