import Decimal from 'decimal.js';
import type { Locale } from '../types/trading';

/**
 * Parses human numeric strings tolerating spaces, Russian/European commas ("1,09340"),
 * and grouped thousands ("100,000.50" or "1 000 000").
 */
export function parseNumericInput(raw: string): Decimal | null {
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/[\s\u00A0\u202F_']/g, '');
  if (!cleaned) return null;

  const hasDot = cleaned.includes('.');
  const commaMatches = cleaned.match(/,/g);
  const commaCount = commaMatches ? commaMatches.length : 0;

  if (commaCount > 0) {
    if (hasDot) {
      const lastComma = cleaned.lastIndexOf(',');
      const lastDot = cleaned.lastIndexOf('.');
      if (commaCount === 1 && lastComma > lastDot) {
        // e.g. "100.000,50" or "1.234.567,89" -> European thousands dots + decimal comma
        const intPart = cleaned.slice(0, lastComma);
        if (!/^[+-]?\d{1,3}(\.\d{3})+$/.test(intPart)) {
          return null;
        }
        cleaned = intPart.replace(/\./g, '') + '.' + cleaned.slice(lastComma + 1);
      } else if (lastComma < lastDot) {
        // e.g. "100,000.50" -> strip commas as thousands separators
        cleaned = cleaned.replace(/,/g, '');
      } else {
        return null;
      }
    } else if (commaCount > 1) {
      // e.g. "1,000,000" -> strip commas as thousands separators
      cleaned = cleaned.replace(/,/g, '');
    } else {
      // Single comma without dots -> treat as decimal point (e.g. "1,09340", "0,0001", "2,5")
      cleaned = cleaned.replace(',', '.');
    }
  }

  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) {
    return null;
  }

  try {
    const val = new Decimal(cleaned);
    if (!val.isFinite()) return null;
    return val;
  } catch {
    return null;
  }
}

export function formatNumber(
  value: number,
  locale: Locale,
  minFractionDigits = 0,
  maxFractionDigits = 3,
): string {
  if (!Number.isFinite(value)) return '—';
  const loc = locale === 'ru' ? 'ru-RU' : 'en-US';
  return new Intl.NumberFormat(loc, {
    minimumFractionDigits: minFractionDigits,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

export function formatMoney(
  value: number,
  currencySymbol: string,
  currencyCode: string,
  locale: Locale,
  decimals = 2,
): string {
  if (!Number.isFinite(value)) return '—';
  const formatted = formatNumber(value, locale, decimals, decimals);
  const isPostfix =
    locale === 'ru' ||
    currencySymbol.length > 2 ||
    currencyCode === 'RUB' ||
    currencyCode === 'PLN' ||
    currencyCode === 'KZT' ||
    currencyCode === 'UAH';

  return isPostfix ? `${formatted}\u00A0${currencySymbol}` : `${currencySymbol}${formatted}`;
}

export function formatPriceString(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return '';
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toFixed(decimals);
}

export function formatCompactDecimal(value: number, maxDecimals = 5): string {
  if (!Number.isFinite(value)) return '';
  const dec = new Decimal(value);
  if (dec.isZero()) return '0';

  const abs = dec.abs();
  const effectiveDecimals = abs.lt('0.001')
    ? Math.max(maxDecimals, Math.min(12, Math.ceil(-Math.log10(abs.toNumber())) + 4))
    : maxDecimals;

  const rounded = dec.toDecimalPlaces(effectiveDecimals, Decimal.ROUND_HALF_UP);
  if (rounded.isZero()) return '0';
  if (effectiveDecimals <= 0) return rounded.toFixed(0);

  return rounded
    .toFixed(effectiveDecimals)
    .replace(/(\.\d*?[1-9])0+$/, '$1')
    .replace(/\.0+$/, '');
}
