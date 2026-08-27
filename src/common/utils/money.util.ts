const MONEY_PATTERN = /^\d+(?:\.\d{1,2})?$/;

function toMinorUnits(value: string): bigint {
  if (!MONEY_PATTERN.test(value)) {
    throw new Error(`Invalid money value: ${value}`);
  }

  const [integerPart, decimalPart = ''] = value.split('.');

  const normalizedDecimals = decimalPart.padEnd(2, '0');

  return BigInt(integerPart) * 100n + BigInt(normalizedDecimals);
}

function fromMinorUnits(value: bigint): string {
  const integerPart = value / 100n;

  const decimalPart = (value % 100n).toString().padStart(2, '0');

  return `${integerPart}.${decimalPart}`;
}

export function multiplyMoney(value: string, quantity: number): string {
  return fromMinorUnits(toMinorUnits(value) * BigInt(quantity));
}

export function sumMoney(values: string[]): string {
  const total = values.reduce(
    (accumulator, current) => accumulator + toMinorUnits(current),
    0n,
  );

  return fromMinorUnits(total);
}
