export type Locale = 'ru' | 'en';

export type MarketCategory = 'forex' | 'metals' | 'crypto' | 'indices' | 'stocks';

export type StopLossMode = 'pips' | 'price';

export type RiskMode = 'percent' | 'money';

export type TradeDirection = 'long' | 'short';

export type TakeProfitMode = 'rr' | 'price';

export type EntryDragMode = 'locked' | 'fixed-distance' | 'within-bounds';

export type ConversionConvention = 'quote-to-account' | 'account-to-quote';

export type QuoteSource = 'binance' | 'gold-api' | 'yahoo' | 'fx-matrix';

export type QuoteFreshness = 'live' | 'cached' | 'fallback';

export type MonetizationMode = 'clean' | 'demo' | 'live';

export interface Instrument {
  id: string;
  displaySymbol: string;
  urlSlug: string;
  nameRu: string;
  nameEn: string;
  category: MarketCategory;
  baseCurrency: string;
  quoteCurrency: string;
  pipSize: number;
  priceDecimals: number;
  defaultContractSize: number;
  contractPresets?: number[];
  defaultStopLossMode: StopLossMode;
  defaultStopLossPips: number;
  unitLabelRu: string;
  unitLabelEn: string;
  tradingViewSymbol: string;
  quoteTvSymbol?: string;
  quoteSource: QuoteSource;
  biquoteSymbol?: string;
  binanceSymbol?: string;
  goldApiSymbol?: string;
  yahooSymbol?: string;
  fallbackPrice: number;
}

export interface AccountCurrency {
  code: string;
  symbol: string;
  nameRu: string;
  nameEn: string;
  kind: 'fiat' | 'crypto';
  decimals: number;
  fallbackPerUsd: number;
}

export interface LiveQuote {
  instrumentId: string;
  price: number;
  changePercent?: number;
  timestamp: number;
  freshness: QuoteFreshness;
  provider: string;
}

export type ValidationErrorCode =
  | 'invalid_balance'
  | 'invalid_risk'
  | 'invalid_stoploss'
  | 'invalid_entry_price'
  | 'entry_equals_sl'
  | 'invalid_pip_size'
  | 'invalid_contract_size'
  | 'invalid_conversion_rate';

export interface CalculationInput {
  accountBalance: string;
  riskMode: RiskMode;
  riskValue: string;
  stopLossMode: StopLossMode;
  stopLossPips: string;
  entryPrice: string;
  stopLossPrice: string;
  pipSize: string;
  contractSize: string;
  quoteCurrency: string;
  accountCurrency: string;
  conversionRate: string;
  conversionConvention: ConversionConvention;
  direction: TradeDirection;
  takeProfitEnabled: boolean;
  takeProfitMode: TakeProfitMode;
  takeProfitRR: string;
  takeProfitPrice: string;
}

export interface RrTargetRow {
  ratio: number;
  targetPrice: number | null;
  targetPips: number;
  profitAccount: number;
  profitPercent: number;
}

export interface TakeProfitResult {
  enabled: boolean;
  valid: boolean;
  error?: 'invalid_tp' | 'tp_wrong_side';
  targetPrice: number | null;
  targetPips: number | null;
  rrRatio: number | null;
  profitAccount: number | null;
  profitPercent: number | null;
}

export interface CalculationResult {
  valid: boolean;
  error?: ValidationErrorCode;
  direction: TradeDirection;
  lots: number;
  miniLots: number;
  microLots: number;
  units: number;
  riskAmount: number;
  riskPercent: number;
  stopLossPips: number;
  stopLossDistance: number;
  pipValuePerLot: number;
  pipValuePosition: number;
  quoteToAccountRate: number;
  notionalValueAccount: number | null;
  takeProfit: TakeProfitResult;
  rrLadder: RrTargetRow[];
}
