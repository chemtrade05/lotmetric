import type { AccountCurrency } from '../types/trading';

export const ACCOUNT_CURRENCIES: AccountCurrency[] = [
  // Major & regional fiat currencies
  { code: 'USD', symbol: '$', nameRu: 'Доллар США', nameEn: 'US Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 1 },
  { code: 'EUR', symbol: '€', nameRu: 'Евро', nameEn: 'Euro', kind: 'fiat', decimals: 2, fallbackPerUsd: 0.915 },
  { code: 'GBP', symbol: '£', nameRu: 'Фунт стерлингов', nameEn: 'British Pound', kind: 'fiat', decimals: 2, fallbackPerUsd: 0.765 },
  { code: 'JPY', symbol: '¥', nameRu: 'Японская иена', nameEn: 'Japanese Yen', kind: 'fiat', decimals: 0, fallbackPerUsd: 154.5 },
  { code: 'CHF', symbol: 'Fr', nameRu: 'Швейцарский франк', nameEn: 'Swiss Franc', kind: 'fiat', decimals: 2, fallbackPerUsd: 0.882 },
  { code: 'AUD', symbol: 'A$', nameRu: 'Австралийский доллар', nameEn: 'Australian Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 1.535 },
  { code: 'CAD', symbol: 'C$', nameRu: 'Канадский доллар', nameEn: 'Canadian Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 1.395 },
  { code: 'NZD', symbol: 'NZ$', nameRu: 'Новозеландский доллар', nameEn: 'New Zealand Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 1.685 },
  { code: 'RUB', symbol: '₽', nameRu: 'Российский рубль', nameEn: 'Russian Ruble', kind: 'fiat', decimals: 2, fallbackPerUsd: 92.5 },
  { code: 'PLN', symbol: 'zł', nameRu: 'Польский злотый', nameEn: 'Polish Zloty', kind: 'fiat', decimals: 2, fallbackPerUsd: 3.98 },
  { code: 'UAH', symbol: '₴', nameRu: 'Украинская гривна', nameEn: 'Ukrainian Hryvnia', kind: 'fiat', decimals: 2, fallbackPerUsd: 41.3 },
  { code: 'KZT', symbol: '₸', nameRu: 'Казахстанский тенге', nameEn: 'Kazakhstani Tenge', kind: 'fiat', decimals: 2, fallbackPerUsd: 495 },
  { code: 'TRY', symbol: '₺', nameRu: 'Турецкая лира', nameEn: 'Turkish Lira', kind: 'fiat', decimals: 2, fallbackPerUsd: 34.8 },
  { code: 'CNY', symbol: '¥', nameRu: 'Китайский юань', nameEn: 'Chinese Yuan', kind: 'fiat', decimals: 2, fallbackPerUsd: 7.24 },
  { code: 'SGD', symbol: 'S$', nameRu: 'Сингапурский доллар', nameEn: 'Singapore Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 1.34 },
  { code: 'HKD', symbol: 'HK$', nameRu: 'Гонконгский доллар', nameEn: 'Hong Kong Dollar', kind: 'fiat', decimals: 2, fallbackPerUsd: 7.78 },
  { code: 'SEK', symbol: 'kr', nameRu: 'Шведская крона', nameEn: 'Swedish Krona', kind: 'fiat', decimals: 2, fallbackPerUsd: 10.85 },
  { code: 'NOK', symbol: 'kr', nameRu: 'Норвежская крона', nameEn: 'Norwegian Krone', kind: 'fiat', decimals: 2, fallbackPerUsd: 11.05 },
  { code: 'CZK', symbol: 'Kč', nameRu: 'Чешская крона', nameEn: 'Czech Koruna', kind: 'fiat', decimals: 2, fallbackPerUsd: 23.6 },
  { code: 'MXN', symbol: 'Mex$', nameRu: 'Мексиканский песо', nameEn: 'Mexican Peso', kind: 'fiat', decimals: 2, fallbackPerUsd: 20.1 },
  { code: 'ZAR', symbol: 'R', nameRu: 'Южноафриканский рэнд', nameEn: 'South African Rand', kind: 'fiat', decimals: 2, fallbackPerUsd: 18.1 },

  // Crypto account currencies
  { code: 'USDT', symbol: 'USDT', nameRu: 'Tether USD', nameEn: 'Tether USD', kind: 'crypto', decimals: 2, fallbackPerUsd: 1 },
  { code: 'USDC', symbol: 'USDC', nameRu: 'USD Coin', nameEn: 'USD Coin', kind: 'crypto', decimals: 2, fallbackPerUsd: 1 },
  { code: 'BTC', symbol: '₿', nameRu: 'Биткоин', nameEn: 'Bitcoin', kind: 'crypto', decimals: 6, fallbackPerUsd: 0.0000105 },
  { code: 'ETH', symbol: 'Ξ', nameRu: 'Эфириум', nameEn: 'Ethereum', kind: 'crypto', decimals: 5, fallbackPerUsd: 0.00031 },
  { code: 'BNB', symbol: 'BNB', nameRu: 'BNB', nameEn: 'BNB', kind: 'crypto', decimals: 4, fallbackPerUsd: 0.00155 },
  { code: 'SOL', symbol: 'SOL', nameRu: 'Solana', nameEn: 'Solana', kind: 'crypto', decimals: 3, fallbackPerUsd: 0.0052 },
];

export const CURRENCY_MAP: Record<string, AccountCurrency> = Object.fromEntries(
  ACCOUNT_CURRENCIES.map((c) => [c.code, c]),
);

export function getCurrencyByCode(code: string): AccountCurrency {
  return CURRENCY_MAP[code] ?? ACCOUNT_CURRENCIES[0];
}
