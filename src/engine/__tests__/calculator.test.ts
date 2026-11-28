import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_CURRENCIES, CURRENCY_MAP } from '../../data/currencies';
import {
  INSTRUMENTS,
  INSTRUMENT_MAP,
  findInstrumentByQuery,
} from '../../data/instruments';
import { en } from '../../i18n/en';
import { ru } from '../../i18n/ru';
import type { GuideExampleItem } from '../../i18n/types';
import type { CalculationInput, TradeDirection } from '../../types/trading';
import {
  calculatePositionSize,
  deriveConversionRateFromUsdMatrix,
  getConversionPairLabel,
  getPreferredConversionConvention,
} from '../calculator';
import {
  formatCompactDecimal,
  formatMoney,
  formatPriceString,
  parseNumericInput,
} from '../parser';

function makeInput(overrides: Partial<CalculationInput> = {}): CalculationInput {
  return {
    accountBalance: '100000',
    riskMode: 'percent',
    riskValue: '2',
    stopLossMode: 'pips',
    stopLossPips: '200',
    entryPrice: '1.09340',
    stopLossPrice: '1.07340',
    pipSize: '0.0001',
    contractSize: '100000',
    quoteCurrency: 'USD',
    accountCurrency: 'USD',
    conversionRate: '1',
    conversionConvention: 'quote-to-account',
    direction: 'long',
    takeProfitEnabled: false,
    takeProfitMode: 'rr',
    takeProfitRR: '2',
    takeProfitPrice: '1.13340',
    ...overrides,
  };
}

function roundTo(value: number, decimals: number): number {
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}

const FALLBACK_USD_RATES: Record<string, number> = Object.fromEntries(
  ACCOUNT_CURRENCIES.map((c) => [c.code, c.fallbackPerUsd]),
);

function buildExampleInput(example: GuideExampleItem): CalculationInput {
  const inst = INSTRUMENT_MAP[example.instrumentId];
  const conv =
    example.conversionConvention ??
    getPreferredConversionConvention(inst.quoteCurrency, example.accountCurrency);
  const rate =
    example.conversionRate ??
    formatCompactDecimal(
      deriveConversionRateFromUsdMatrix(
        FALLBACK_USD_RATES,
        inst.quoteCurrency,
        example.accountCurrency,
        conv,
      ) ?? 1,
      5,
    );
  const entryDec = parseNumericInput(example.entryPrice);
  const slDec = parseNumericInput(example.stopLossPrice);
  const dir: TradeDirection = entryDec && slDec && slDec.gt(entryDec) ? 'short' : 'long';

  return {
    accountBalance: example.accountBalance,
    riskMode: example.riskMode,
    riskValue: example.riskValue,
    stopLossMode: example.stopLossMode,
    stopLossPips: example.stopLossPips,
    entryPrice: example.entryPrice,
    stopLossPrice: example.stopLossPrice,
    pipSize: String(inst.pipSize),
    contractSize: example.contractSize,
    quoteCurrency: inst.quoteCurrency,
    accountCurrency: example.accountCurrency,
    conversionRate: rate,
    conversionConvention: conv,
    direction: dir,
    takeProfitEnabled: example.takeProfitEnabled,
    takeProfitMode: 'rr',
    takeProfitRR: example.takeProfitRR,
    takeProfitPrice: example.entryPrice,
  };
}

describe('1. FXVerify Parity Benchmark Vectors (9/9)', () => {
  it('Benchmark #1: EUR/USD Pips (200 pips, $100k, 2%) => 1.000 lot, 100,000 units, $2,000 risk', () => {
    const res = calculatePositionSize(makeInput());
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(1);
    expect(roundTo(res.units, 3)).toBe(100000);
    expect(roundTo(res.riskAmount, 3)).toBe(2000);
    expect(roundTo(res.riskPercent, 3)).toBe(2);
    expect(roundTo(res.miniLots, 3)).toBe(10);
    expect(roundTo(res.microLots, 3)).toBe(100);
    expect(roundTo(res.pipValuePerLot, 3)).toBe(10);
    expect(roundTo(res.pipValuePosition, 3)).toBe(10);
  });

  it('Benchmark #2: EUR/USD Price (1.09340 -> 1.07153, 2%) => 0.914 lots, 91,449.474 units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1.09340',
        stopLossPrice: '1.07153',
      }),
    );
    expect(res.valid).toBe(true);
    expect(res.direction).toBe('long');
    expect(res.stopLossDistance).toBe(0.02187);
    expect(res.stopLossPips).toBe(218.7);
    expect(roundTo(res.lots, 3)).toBe(0.914);
    expect(roundTo(res.units, 3)).toBe(91449.474);
    expect(roundTo(res.riskAmount, 3)).toBe(2000);
  });

  it('Benchmark #3: EUR/USD Money Risk ($500, 200 pips) => 0.250 lots, 25,000 units, 0.5% risk', () => {
    const res = calculatePositionSize(
      makeInput({
        riskMode: 'money',
        riskValue: '500',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(0.25);
    expect(roundTo(res.units, 3)).toBe(25000);
    expect(roundTo(res.riskAmount, 3)).toBe(500);
    expect(roundTo(res.riskPercent, 3)).toBe(0.5);
  });

  it('Benchmark #4: USD/JPY Conversion (200 pips, pip 0.01, USD/JPY = 159.55504) => 1.596 lots, 159,555.04 units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossPips: '200',
        pipSize: '0.01',
        entryPrice: '159.555',
        quoteCurrency: 'JPY',
        accountCurrency: 'USD',
        conversionRate: '159.55504',
        conversionConvention: 'account-to-quote',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(1.596);
    expect(roundTo(res.units, 3)).toBe(159555.04);
    expect(roundTo(res.riskAmount, 3)).toBe(2000);
  });

  it('Benchmark #5a: EUR/GBP Conversion (account-to-quote USD/GBP = 0.76339) => 0.763 lots, 76,339 units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossPips: '200',
        pipSize: '0.0001',
        entryPrice: '0.83620',
        quoteCurrency: 'GBP',
        accountCurrency: 'USD',
        conversionRate: '0.76339',
        conversionConvention: 'account-to-quote',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(0.763);
    expect(roundTo(res.units, 3)).toBe(76339);
    expect(roundTo(res.riskAmount, 3)).toBe(2000);
  });

  it('Benchmark #5b: EUR/GBP Conversion (quote-to-account GBP/USD = 1 / 0.76339) produces identical lots & units', () => {
    const gbpUsd = new Decimal(1).div('0.76339').toFixed(12);
    const res = calculatePositionSize(
      makeInput({
        stopLossPips: '200',
        pipSize: '0.0001',
        entryPrice: '0.83620',
        quoteCurrency: 'GBP',
        accountCurrency: 'USD',
        conversionRate: gbpUsd,
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(0.763);
    expect(roundTo(res.units, 3)).toBe(76339);
  });

  it('Benchmark #6: XAU/USD Gold (3654.34 -> 3581.2532, contract 100) => 27.365 units, 0.274 lots', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '3654.34',
        stopLossPrice: '3581.2532',
        pipSize: '0.1',
        contractSize: '100',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.units, 3)).toBe(27.365);
    expect(roundTo(res.lots, 3)).toBe(0.274);
  });

  it('Benchmark #7: BTC/USD Crypto (59152.52 -> 57969.4696, contract 1) => 1.691 lots & units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '59152.52',
        stopLossPrice: '57969.4696',
        pipSize: '1',
        contractSize: '1',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(1.691);
    expect(roundTo(res.units, 3)).toBe(1.691);
  });

  it('Benchmark #8: US30 Index (50808.20 -> 49792.036, contract 1) => 1.968 lots & units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '50808.20',
        stopLossPrice: '49792.036',
        pipSize: '1',
        contractSize: '1',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(1.968);
    expect(roundTo(res.units, 3)).toBe(1.968);
  });

  it('Benchmark #9: AAPL Stock CFD (358.57 -> 351.3986, contract 1) => 278.886 lots & units', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '358.57',
        stopLossPrice: '351.3986',
        pipSize: '0.01',
        contractSize: '1',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(278.886);
    expect(roundTo(res.units, 3)).toBe(278.886);
  });
});

describe('2. Non-USD Indices, Equities, Cross-Currency & Crypto Deposit Accounts', () => {
  it('DE40 (EUR-quoted index) on a USD account converts EUR P&L via EUR/USD', () => {
    // Risk $200, SL = 50 EUR points, EUR/USD = 1.10 => risk/contract = $55 => 3.636 contracts
    const res = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '2',
        stopLossMode: 'price',
        entryPrice: '19650.00',
        stopLossPrice: '19600.00',
        pipSize: '0.1',
        contractSize: '1',
        quoteCurrency: 'EUR',
        accountCurrency: 'USD',
        conversionRate: '1.10',
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.units, 3)).toBe(3.636);
    expect(roundTo(res.lots, 3)).toBe(3.636);
    expect(roundTo(res.pipValuePerLot, 4)).toBe(0.11);
    expect(roundTo(res.notionalValueAccount ?? 0, 2)).toBe(78600);
  });

  it('UK100 (GBP-quoted index) on a USD account converts GBP P&L via GBP/USD', () => {
    // Risk $250, SL = 25 GBP points, GBP/USD = 1.25 => risk/contract = $31.25 => 8.000 contracts
    const res = calculatePositionSize(
      makeInput({
        accountBalance: '25000',
        riskValue: '1',
        stopLossMode: 'price',
        entryPrice: '8300.00',
        stopLossPrice: '8275.00',
        pipSize: '0.1',
        contractSize: '1',
        quoteCurrency: 'GBP',
        accountCurrency: 'USD',
        conversionRate: '1.25',
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.units, 3)).toBe(8);
    expect(roundTo(res.lots, 3)).toBe(8);
    expect(roundTo(res.pipValuePosition, 3)).toBe(1);
  });

  it('JP225 (JPY-quoted index) on a USD account converts JPY P&L via USD/JPY', () => {
    // Risk $100, SL = 200 JPY points, USD/JPY = 150 => risk/contract = 200/150 = $1.3333... => 75 contracts
    const res = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '1',
        stopLossMode: 'price',
        entryPrice: '38500',
        stopLossPrice: '38300',
        pipSize: '1',
        contractSize: '1',
        quoteCurrency: 'JPY',
        accountCurrency: 'USD',
        conversionRate: '150',
        conversionConvention: 'account-to-quote',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.units, 3)).toBe(75);
    expect(roundTo(res.lots, 3)).toBe(75);
    expect(roundTo(res.quoteToAccountRate, 6)).toBe(0.006667);
  });

  it('SAP (EUR-quoted stock CFD) requires zero conversion on EUR account and converts on USD account', () => {
    const onEur = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '1',
        stopLossMode: 'price',
        entryPrice: '230.00',
        stopLossPrice: '220.00',
        pipSize: '0.01',
        contractSize: '1',
        quoteCurrency: 'EUR',
        accountCurrency: 'EUR',
        conversionRate: '999', // ignored when quote === account
      }),
    );
    expect(onEur.valid).toBe(true);
    expect(onEur.quoteToAccountRate).toBe(1);
    expect(roundTo(onEur.units, 3)).toBe(10);

    const onUsd = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '1',
        stopLossMode: 'price',
        entryPrice: '230.00',
        stopLossPrice: '220.00',
        pipSize: '0.01',
        contractSize: '1',
        quoteCurrency: 'EUR',
        accountCurrency: 'USD',
        conversionRate: '1.10',
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(onUsd.valid).toBe(true);
    expect(roundTo(onUsd.units, 3)).toBe(9.091);
  });

  it('EUR/USD on a RUB account converts USD P&L via USD/RUB = 92.5', () => {
    // Balance 100,000 RUB, risk 2% = 2,000 RUB, SL 50 pips (0.005 USD), USD/RUB = 92.5
    // Risk per 1 EUR = 0.005 * 92.5 = 0.4625 RUB => Units = 2000 / 0.4625 = 4324.324 EUR
    const res = calculatePositionSize(
      makeInput({
        accountBalance: '100000',
        riskValue: '2',
        stopLossPips: '50',
        pipSize: '0.0001',
        contractSize: '100000',
        quoteCurrency: 'USD',
        accountCurrency: 'RUB',
        conversionRate: '92.5',
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.units, 3)).toBe(4324.324);
    expect(roundTo(res.lots, 4)).toBe(0.0432);
    expect(roundTo(res.pipValuePerLot, 2)).toBe(925);
    expect(roundTo(res.pipValuePosition, 2)).toBe(40);
  });

  it('EUR/USD on a BTC account gives identical results in both BTC/USD and USD/BTC conventions', () => {
    // Balance 1 BTC, Risk 1% = 0.01 BTC (= $1,000 at BTC/USD 100,000), SL 50 pips => 2.00 lots (200,000 EUR)
    const acctToQuote = calculatePositionSize(
      makeInput({
        accountBalance: '1',
        riskValue: '1',
        stopLossPips: '50',
        pipSize: '0.0001',
        contractSize: '100000',
        quoteCurrency: 'USD',
        accountCurrency: 'BTC',
        conversionRate: '100000',
        conversionConvention: 'account-to-quote',
      }),
    );
    const quoteToAcct = calculatePositionSize(
      makeInput({
        accountBalance: '1',
        riskValue: '1',
        stopLossPips: '50',
        pipSize: '0.0001',
        contractSize: '100000',
        quoteCurrency: 'USD',
        accountCurrency: 'BTC',
        conversionRate: '0.00001',
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(acctToQuote.valid).toBe(true);
    expect(quoteToAcct.valid).toBe(true);
    expect(roundTo(acctToQuote.lots, 6)).toBe(2);
    expect(roundTo(quoteToAcct.lots, 6)).toBe(2);
    expect(roundTo(acctToQuote.units, 3)).toBe(200000);
    expect(roundTo(quoteToAcct.units, 3)).toBe(200000);
  });

  it('USD/JPY on a BTC account handles tiny JPY/BTC rate cleanly without truncating to zero', () => {
    const rate = deriveConversionRateFromUsdMatrix(
      FALLBACK_USD_RATES,
      'JPY',
      'BTC',
      'quote-to-account',
    );
    expect(rate).not.toBeNull();
    const formatted = formatCompactDecimal(rate!, 5);
    expect(formatted).not.toBe('0');
    expect(formatted).not.toMatch(/e/i);

    const res = calculatePositionSize(
      makeInput({
        accountBalance: '1',
        riskValue: '1',
        stopLossPips: '50',
        pipSize: '0.01',
        contractSize: '100000',
        quoteCurrency: 'JPY',
        accountCurrency: 'BTC',
        conversionRate: formatted,
        conversionConvention: 'quote-to-account',
      }),
    );
    expect(res.valid).toBe(true);
    expect(res.lots).toBeGreaterThan(2);
  });

  it('conversion helpers derive conventions, labels, and cross rates accurately', () => {
    expect(getPreferredConversionConvention('GBP', 'USD')).toBe('quote-to-account');
    expect(getPreferredConversionConvention('JPY', 'USD')).toBe('account-to-quote');
    expect(getPreferredConversionConvention('USD', 'BTC')).toBe('account-to-quote');
    expect(getPreferredConversionConvention('USD', 'RUB')).toBe('quote-to-account');

    expect(getConversionPairLabel('GBP', 'USD', 'quote-to-account')).toBe('GBP/USD');
    expect(getConversionPairLabel('JPY', 'USD', 'account-to-quote')).toBe('USD/JPY');

    const eurPerUsd = 0.9;
    const jpyPerUsd = 150;
    const matrix = { EUR: eurPerUsd, JPY: jpyPerUsd };
    // EUR/JPY: 1 EUR = 150 / 0.9 = 166.6667 JPY
    const eurJpy = deriveConversionRateFromUsdMatrix(matrix, 'JPY', 'EUR', 'account-to-quote');
    expect(roundTo(eurJpy!, 4)).toBe(166.6667);
    expect(deriveConversionRateFromUsdMatrix(matrix, 'USD', 'USD', 'quote-to-account')).toBe(1);
    expect(deriveConversionRateFromUsdMatrix(matrix, 'UNKNOWN', 'USD', 'quote-to-account')).toBeNull();
    expect(deriveConversionRateFromUsdMatrix({ BAD: -5 }, 'BAD', 'USD', 'quote-to-account')).toBeNull();
  });
});

describe('3. Take Profit, Risk/Reward Ratios, Direction Inference & R:R Ladder', () => {
  it.each([
    ['1', 1.0959, 25, 100, 1],
    ['1.5', 1.09715, 37.5, 150, 1.5],
    ['2', 1.0984, 50, 200, 2],
    ['3', 1.1009, 75, 300, 3],
    ['5', 1.1059, 125, 500, 5],
  ])(
    'Long TP by R:R 1:%s computes exact target price, pips, profit & percent',
    (rr, expectedPrice, expectedPips, expectedProfit, expectedPct) => {
      const res = calculatePositionSize(
        makeInput({
          accountBalance: '10000',
          riskValue: '1',
          stopLossMode: 'price',
          entryPrice: '1.09340',
          stopLossPrice: '1.09090',
          takeProfitEnabled: true,
          takeProfitMode: 'rr',
          takeProfitRR: rr,
        }),
      );
      expect(res.valid).toBe(true);
      expect(res.direction).toBe('long');
      expect(res.takeProfit.valid).toBe(true);
      expect(roundTo(res.takeProfit.targetPrice!, 5)).toBe(expectedPrice);
      expect(roundTo(res.takeProfit.targetPips!, 3)).toBe(expectedPips);
      expect(roundTo(res.takeProfit.profitAccount!, 3)).toBe(expectedProfit);
      expect(roundTo(res.takeProfit.profitPercent!, 3)).toBe(expectedPct);
    },
  );

  it.each([
    ['1', 92500, 1500, 150, 1.5],
    ['1.5', 91750, 2250, 225, 2.25],
    ['2', 91000, 3000, 300, 3],
    ['3', 89500, 4500, 450, 4.5],
    ['5', 86500, 7500, 750, 7.5],
  ])(
    'Short TP by R:R 1:%s moves target below entry with exact profit & percent',
    (rr, expectedPrice, expectedPips, expectedProfit, expectedPct) => {
      const res = calculatePositionSize(
        makeInput({
          accountBalance: '10000',
          riskMode: 'money',
          riskValue: '150',
          stopLossMode: 'price',
          entryPrice: '94000',
          stopLossPrice: '95500',
          pipSize: '1',
          contractSize: '1',
          takeProfitEnabled: true,
          takeProfitMode: 'rr',
          takeProfitRR: rr,
        }),
      );
      expect(res.valid).toBe(true);
      expect(res.direction).toBe('short');
      expect(res.takeProfit.valid).toBe(true);
      expect(roundTo(res.takeProfit.targetPrice!, 2)).toBe(expectedPrice);
      expect(roundTo(res.takeProfit.targetPips!, 2)).toBe(expectedPips);
      expect(roundTo(res.takeProfit.profitAccount!, 2)).toBe(expectedProfit);
      expect(roundTo(res.takeProfit.profitPercent!, 2)).toBe(expectedPct);
    },
  );

  it('Custom TP price calculates exact R:R and profit for both Long and Short', () => {
    const longRes = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '2',
        stopLossMode: 'price',
        entryPrice: '1.09000',
        stopLossPrice: '1.08500',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '1.10250', // +125 pips vs 50 pip SL => R:R = 2.5
      }),
    );
    expect(longRes.valid).toBe(true);
    expect(longRes.takeProfit.valid).toBe(true);
    expect(roundTo(longRes.takeProfit.rrRatio!, 3)).toBe(2.5);
    expect(roundTo(longRes.takeProfit.targetPips!, 3)).toBe(125);
    expect(roundTo(longRes.takeProfit.profitAccount!, 2)).toBe(500);
    expect(roundTo(longRes.takeProfit.profitPercent!, 2)).toBe(5);

    const shortRes = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '2',
        stopLossMode: 'price',
        entryPrice: '2700.00',
        stopLossPrice: '2720.00',
        pipSize: '0.1',
        contractSize: '100',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '2640.00', // -60 vs 20 SL => R:R = 3.0
      }),
    );
    expect(shortRes.valid).toBe(true);
    expect(shortRes.direction).toBe('short');
    expect(shortRes.takeProfit.valid).toBe(true);
    expect(roundTo(shortRes.takeProfit.rrRatio!, 3)).toBe(3);
    expect(roundTo(shortRes.takeProfit.targetPips!, 2)).toBe(600);
    expect(roundTo(shortRes.takeProfit.profitAccount!, 2)).toBe(600);
    expect(roundTo(shortRes.takeProfit.profitPercent!, 2)).toBe(6);
  });

  it('detects tp_wrong_side when TP is on the loss side or equal to Entry for Long and Short', () => {
    const longWrong = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1.09340',
        stopLossPrice: '1.09000',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '1.09100',
      }),
    );
    expect(longWrong.valid).toBe(true);
    expect(longWrong.takeProfit.valid).toBe(false);
    expect(longWrong.takeProfit.error).toBe('tp_wrong_side');

    const longEqual = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1.09340',
        stopLossPrice: '1.09000',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '1.09340',
      }),
    );
    expect(longEqual.takeProfit.valid).toBe(false);
    expect(longEqual.takeProfit.error).toBe('tp_wrong_side');

    const shortWrong = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1.09340',
        stopLossPrice: '1.09600',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '1.09500',
      }),
    );
    expect(shortWrong.direction).toBe('short');
    expect(shortWrong.takeProfit.valid).toBe(false);
    expect(shortWrong.takeProfit.error).toBe('tp_wrong_side');
  });

  it('returns invalid_tp for zero/negative/missing TP inputs or missing entry in TP-price mode', () => {
    const badRR = calculatePositionSize(
      makeInput({ takeProfitEnabled: true, takeProfitMode: 'rr', takeProfitRR: '0' }),
    );
    expect(badRR.takeProfit.valid).toBe(false);
    expect(badRR.takeProfit.error).toBe('invalid_tp');

    const missingEntry = calculatePositionSize(
      makeInput({
        stopLossMode: 'pips',
        entryPrice: '',
        takeProfitEnabled: true,
        takeProfitMode: 'price',
        takeProfitPrice: '1.12000',
      }),
    );
    expect(missingEntry.valid).toBe(true);
    expect(missingEntry.takeProfit.valid).toBe(false);
    expect(missingEntry.takeProfit.error).toBe('invalid_tp');
  });

  it('computes accurate 1R / 2R / 3R ladder for both Long and Short and omits targetPrice if entry is blank', () => {
    const longRes = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '1',
        stopLossMode: 'price',
        entryPrice: '100',
        stopLossPrice: '95',
        pipSize: '1',
        contractSize: '1',
      }),
    );
    expect(longRes.rrLadder).toEqual([
      { ratio: 1, targetPrice: 105, targetPips: 5, profitAccount: 100, profitPercent: 1 },
      { ratio: 2, targetPrice: 110, targetPips: 10, profitAccount: 200, profitPercent: 2 },
      { ratio: 3, targetPrice: 115, targetPips: 15, profitAccount: 300, profitPercent: 3 },
    ]);

    const shortNoEntry = calculatePositionSize(
      makeInput({
        accountBalance: '10000',
        riskValue: '1',
        stopLossMode: 'pips',
        stopLossPips: '20',
        entryPrice: '',
        direction: 'short',
      }),
    );
    expect(shortNoEntry.valid).toBe(true);
    expect(shortNoEntry.notionalValueAccount).toBeNull();
    expect(shortNoEntry.rrLadder.map((r) => r.targetPrice)).toEqual([null, null, null]);
    expect(shortNoEntry.rrLadder.map((r) => r.targetPips)).toEqual([20, 40, 60]);
    expect(shortNoEntry.rrLadder.map((r) => r.profitAccount)).toEqual([100, 200, 300]);
  });
});

describe('4. Arbitrary-Precision & Float-Drift Immunity', () => {
  it('avoids IEEE-754 subtraction drift (1.09340 - 1.07153 === 0.02187 exact, 0.3 - 0.1 === 0.2 exact)', () => {
    // Native JS: 1.09340 - 1.07153 === 0.021870000000000056
    const fxRes = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1.09340',
        stopLossPrice: '1.07153',
      }),
    );
    expect(fxRes.stopLossDistance).toBe(0.02187);
    expect(fxRes.stopLossPips).toBe(218.7);

    // Native JS: 0.3 - 0.1 === 0.19999999999999998
    const dogeRes = calculatePositionSize(
      makeInput({
        accountBalance: '1000',
        riskValue: '2',
        stopLossMode: 'price',
        entryPrice: '0.3',
        stopLossPrice: '0.1',
        pipSize: '0.0001',
        contractSize: '1',
      }),
    );
    expect(dogeRes.stopLossDistance).toBe(0.2);
    expect(dogeRes.stopLossPips).toBe(2000);
    expect(dogeRes.units).toBe(100);
  });

  it('preserves conservation identity (units * dP * C_q2a === riskAmount) across all 5 asset classes', () => {
    const scenarios: CalculationInput[] = [
      makeInput({ quoteCurrency: 'JPY', conversionRate: '154.321', conversionConvention: 'account-to-quote', pipSize: '0.01' }),
      makeInput({ stopLossMode: 'price', entryPrice: '2685.45', stopLossPrice: '2671.12', pipSize: '0.1', contractSize: '100' }),
      makeInput({ stopLossMode: 'price', entryPrice: '0.34255', stopLossPrice: '0.31987', pipSize: '0.0001', contractSize: '1' }),
      makeInput({ stopLossMode: 'price', entryPrice: '19620.5', stopLossPrice: '19540.2', pipSize: '0.1', contractSize: '1', quoteCurrency: 'EUR', conversionRate: '1.0875' }),
      makeInput({ stopLossMode: 'price', entryPrice: '234.80', stopLossPrice: '229.15', pipSize: '0.01', contractSize: '1' }),
    ];

    for (const sc of scenarios) {
      const res = calculatePositionSize(sc);
      expect(res.valid).toBe(true);
      const impliedRiskFromDistance = res.units * res.stopLossDistance * res.quoteToAccountRate;
      const impliedRiskFromPips = res.pipValuePosition * res.stopLossPips;
      expect(impliedRiskFromDistance).toBeCloseTo(res.riskAmount, 9);
      expect(impliedRiskFromPips).toBeCloseTo(res.riskAmount, 9);
    }
  });
});

describe('5. Parser & Formatter Edge Cases', () => {
  it('parses Russian/European commas, grouped thousands, spaces, and signs accurately', () => {
    expect(parseNumericInput('1,09340')?.toString()).toBe('1.0934');
    expect(parseNumericInput('0,0001')?.toString()).toBe('0.0001');
    expect(parseNumericInput('100 000')?.toString()).toBe('100000');
    expect(parseNumericInput('100\u00A0000')?.toString()).toBe('100000');
    expect(parseNumericInput('100,000.50')?.toString()).toBe('100000.5');
    expect(parseNumericInput('1,000,000')?.toString()).toBe('1000000');
    expect(parseNumericInput('100.000,50')?.toString()).toBe('100000.5');
    expect(parseNumericInput('1.234.567,89')?.toString()).toBe('1234567.89');
    expect(parseNumericInput('-5')?.toString()).toBe('-5');
    expect(parseNumericInput('.5')?.toString()).toBe('0.5');
    expect(parseNumericInput('5.')?.toString()).toBe('5');
  });

  it('rejects empty, alphabetic, NaN, Infinity, and malformed inputs cleanly', () => {
    expect(parseNumericInput('')).toBeNull();
    expect(parseNumericInput('   ')).toBeNull();
    expect(parseNumericInput('abc')).toBeNull();
    expect(parseNumericInput('NaN')).toBeNull();
    expect(parseNumericInput('Infinity')).toBeNull();
    expect(parseNumericInput('1.2.3')).toBeNull();
    expect(parseNumericInput('1.2,3')).toBeNull();
    expect(parseNumericInput('1.2,3,4')).toBeNull();
    expect(parseNumericInput('.')).toBeNull();
    expect(parseNumericInput(',')).toBeNull();
  });

  it('calculates identically when inputs use Russian commas and spaces', () => {
    const res = calculatePositionSize(
      makeInput({
        accountBalance: '10 000',
        riskValue: '1,5',
        stopLossMode: 'price',
        entryPrice: '1,09340',
        stopLossPrice: '1,09090',
        pipSize: '0,0001',
        contractSize: '100 000',
      }),
    );
    expect(res.valid).toBe(true);
    expect(roundTo(res.riskAmount, 2)).toBe(150);
    expect(roundTo(res.stopLossPips, 2)).toBe(25);
    expect(roundTo(res.lots, 3)).toBe(0.6);
    expect(roundTo(res.units, 2)).toBe(60000);
  });

  it('formatCompactDecimal preserves integers and small non-zero rates without scientific notation', () => {
    expect(formatCompactDecimal(100, 5)).toBe('100');
    expect(formatCompactDecimal(1.0934, 5)).toBe('1.0934');
    expect(formatCompactDecimal(0, 5)).toBe('0');
    expect(formatCompactDecimal(0.0000105, 5)).toBe('0.0000105');
    expect(formatCompactDecimal(6.7961165e-8, 5)).toBe('0.000000067961');
    expect(parseNumericInput(formatCompactDecimal(6.7961165e-8, 5))?.gt(0)).toBe(true);
    expect(formatCompactDecimal(Number.NaN)).toBe('');
    expect(formatCompactDecimal(Number.POSITIVE_INFINITY)).toBe('');
  });

  it('formatPriceString and formatMoney handle locale prefix/postfix and non-finite guards', () => {
    expect(formatPriceString(1.0934, 5)).toBe('1.09340');
    expect(formatPriceString(Number.NaN, 2)).toBe('');
    expect(formatMoney(1250.5, '$', 'USD', 'en', 2)).toBe('$1,250.50');
    expect(formatMoney(1250.5, 'USDT', 'USDT', 'en', 2)).toBe('1,250.50\u00A0USDT');
    expect(formatMoney(1250.5, '₽', 'RUB', 'en', 2)).toBe('1,250.50\u00A0₽');
    expect(formatMoney(Number.NaN, '$', 'USD', 'en', 2)).toBe('—');
  });
});

describe('6. Exhaustive Validation Error Guards (8/8)', () => {
  it('returns invalid_balance for zero, negative, empty, or NaN balance', () => {
    for (const bad of ['0', '-5000', '', 'abc', 'NaN']) {
      const res = calculatePositionSize(makeInput({ accountBalance: bad }));
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_balance');
    }
  });

  it('returns invalid_risk for zero, negative, or empty risk', () => {
    for (const bad of ['0', '-1', '']) {
      const res = calculatePositionSize(makeInput({ riskValue: bad }));
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_risk');
    }
  });

  it('returns invalid_pip_size for zero, negative, or empty pip size', () => {
    for (const bad of ['0', '-0.0001', '']) {
      const res = calculatePositionSize(makeInput({ pipSize: bad }));
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_pip_size');
    }
  });

  it('returns invalid_contract_size for zero, negative, or empty contract size', () => {
    for (const bad of ['0', '-100', '']) {
      const res = calculatePositionSize(makeInput({ contractSize: bad }));
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_contract_size');
    }
  });

  it('returns invalid_stoploss for zero/negative SL in both pips and price modes', () => {
    for (const bad of ['0', '-20', '']) {
      const pipsRes = calculatePositionSize(makeInput({ stopLossMode: 'pips', stopLossPips: bad }));
      expect(pipsRes.valid).toBe(false);
      expect(pipsRes.error).toBe('invalid_stoploss');

      const priceRes = calculatePositionSize(
        makeInput({ stopLossMode: 'price', stopLossPrice: bad }),
      );
      expect(priceRes.valid).toBe(false);
      expect(priceRes.error).toBe('invalid_stoploss');
    }
  });

  it('returns invalid_entry_price for zero, negative, or empty entry in price mode', () => {
    for (const bad of ['0', '-1.09', '']) {
      const res = calculatePositionSize(makeInput({ stopLossMode: 'price', entryPrice: bad }));
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_entry_price');
    }
  });

  it('returns entry_equals_sl when entry price equals stop-loss price (including comma vs dot)', () => {
    const res = calculatePositionSize(
      makeInput({
        stopLossMode: 'price',
        entryPrice: '1,09340',
        stopLossPrice: '1.09340',
      }),
    );
    expect(res.valid).toBe(false);
    expect(res.error).toBe('entry_equals_sl');
  });

  it('returns invalid_conversion_rate when quote != account and conversion rate is invalid', () => {
    for (const bad of ['0', '-150', '', 'abc']) {
      const res = calculatePositionSize(
        makeInput({
          quoteCurrency: 'JPY',
          accountCurrency: 'USD',
          conversionRate: bad,
        }),
      );
      expect(res.valid).toBe(false);
      expect(res.error).toBe('invalid_conversion_rate');
    }
  });
});

describe('7. Guide Worked Examples Parity (ru.ts & en.ts, 5/5)', () => {
  it('ru.ts and en.ts define identical numeric parameters for all 5 examples', () => {
    expect(ru.guide.examples).toHaveLength(5);
    expect(en.guide.examples).toHaveLength(5);

    ru.guide.examples.forEach((ruEx, idx) => {
      const enEx = en.guide.examples[idx];
      expect(enEx.id).toBe(ruEx.id);
      expect(enEx.instrumentId).toBe(ruEx.instrumentId);
      expect(enEx.accountCurrency).toBe(ruEx.accountCurrency);
      expect(enEx.accountBalance).toBe(ruEx.accountBalance);
      expect(enEx.riskMode).toBe(ruEx.riskMode);
      expect(enEx.riskValue).toBe(ruEx.riskValue);
      expect(enEx.stopLossMode).toBe(ruEx.stopLossMode);
      expect(enEx.stopLossPips).toBe(ruEx.stopLossPips);
      expect(enEx.entryPrice).toBe(ruEx.entryPrice);
      expect(enEx.stopLossPrice).toBe(ruEx.stopLossPrice);
      expect(enEx.contractSize).toBe(ruEx.contractSize);
      expect(enEx.conversionRate).toBe(ruEx.conversionRate);
      expect(enEx.conversionConvention).toBe(ruEx.conversionConvention);
      expect(enEx.takeProfitEnabled).toBe(ruEx.takeProfitEnabled);
      expect(enEx.takeProfitRR).toBe(ruEx.takeProfitRR);
    });
  });

  it('Example 1 (ex-eurusd): 0.400 lots · 40,000 EUR · Risk $100 · 1:2 Target = +$200', () => {
    const ex = ru.guide.examples.find((e) => e.id === 'ex-eurusd')!;
    const res = calculatePositionSize(buildExampleInput(ex));
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(0.4);
    expect(roundTo(res.units, 3)).toBe(40000);
    expect(roundTo(res.riskAmount, 2)).toBe(100);
    expect(roundTo(res.pipValuePerLot, 2)).toBe(1);
    expect(roundTo(res.pipValuePosition, 2)).toBe(0.4);
    expect(roundTo(res.takeProfit.profitAccount!, 2)).toBe(200);
  });

  it('Example 2 (ex-eurgbp): 0.763 lots · 76,339 EUR · Risk $2,000', () => {
    const ex = ru.guide.examples.find((e) => e.id === 'ex-eurgbp')!;
    const res = calculatePositionSize(buildExampleInput(ex));
    expect(res.valid).toBe(true);
    expect(roundTo(res.lots, 3)).toBe(0.763);
    expect(roundTo(res.units, 3)).toBe(76339);
    expect(roundTo(res.riskAmount, 2)).toBe(2000);
  });

  it('Example 3 (ex-xauusd): 0.100 lots · 10 oz · Risk $100 · TP 2715.00 (+$300)', () => {
    const ex = ru.guide.examples.find((e) => e.id === 'ex-xauusd')!;
    const res = calculatePositionSize(buildExampleInput(ex));
    expect(res.valid).toBe(true);
    expect(res.direction).toBe('long');
    expect(roundTo(res.lots, 3)).toBe(0.1);
    expect(roundTo(res.units, 3)).toBe(10);
    expect(roundTo(res.riskAmount, 2)).toBe(100);
    expect(roundTo(res.takeProfit.targetPrice!, 2)).toBe(2715);
    expect(roundTo(res.takeProfit.profitAccount!, 2)).toBe(300);
  });

  it('Example 4 (ex-btcusd): 0.100 BTC (0.100 lots) · Risk 1.50% · Short TP 91,000 (+300 USDT)', () => {
    const ex = ru.guide.examples.find((e) => e.id === 'ex-btcusd')!;
    const res = calculatePositionSize(buildExampleInput(ex));
    expect(res.valid).toBe(true);
    expect(res.direction).toBe('short');
    expect(roundTo(res.lots, 3)).toBe(0.1);
    expect(roundTo(res.units, 3)).toBe(0.1);
    expect(roundTo(res.riskPercent, 2)).toBe(1.5);
    expect(roundTo(res.takeProfit.targetPrice!, 2)).toBe(91000);
    expect(roundTo(res.takeProfit.profitAccount!, 2)).toBe(300);
  });

  it('Example 5 (ex-us30): 2.000 lots · 2 contracts · Risk $250 · TP 44,850 (+$500)', () => {
    const ex = ru.guide.examples.find((e) => e.id === 'ex-us30')!;
    const res = calculatePositionSize(buildExampleInput(ex));
    expect(res.valid).toBe(true);
    expect(res.direction).toBe('long');
    expect(roundTo(res.lots, 3)).toBe(2);
    expect(roundTo(res.units, 3)).toBe(2);
    expect(roundTo(res.riskAmount, 2)).toBe(250);
    expect(roundTo(res.takeProfit.targetPrice!, 2)).toBe(44850);
    expect(roundTo(res.takeProfit.profitAccount!, 2)).toBe(500);
  });
});

describe('8. Instrument & Currency Catalog Invariants', () => {
  it('enforces unique IDs, valid quote currencies, positive specs, and non-empty TradingView symbols', () => {
    const ids = new Set<string>();
    const slugs = new Set<string>();
    const categories = new Set<string>();

    for (const inst of INSTRUMENTS) {
      expect(ids.has(inst.id)).toBe(false);
      expect(slugs.has(inst.urlSlug)).toBe(false);
      ids.add(inst.id);
      slugs.add(inst.urlSlug);
      categories.add(inst.category);

      expect(CURRENCY_MAP[inst.quoteCurrency]).toBeDefined();
      expect(inst.pipSize).toBeGreaterThan(0);
      expect(new Decimal(inst.pipSize).eq(new Decimal(10).pow(-inst.priceDecimals))).toBe(true);
      expect(inst.defaultContractSize).toBeGreaterThan(0);
      expect(inst.fallbackPrice).toBeGreaterThan(0);
      expect(inst.defaultStopLossPips).toBeGreaterThan(0);
      expect(inst.priceDecimals).toBeGreaterThanOrEqual(0);
      expect(inst.tradingViewSymbol.trim().length).toBeGreaterThan(0);
      expect(inst.nameRu.trim().length).toBeGreaterThan(0);
      expect(inst.nameEn.trim().length).toBeGreaterThan(0);
    }

    expect(INSTRUMENT_MAP.EURUSD.pipSize).toBe(0.00001);
    expect(INSTRUMENT_MAP.USDJPY.pipSize).toBe(0.001);
    expect(INSTRUMENT_MAP.XAUUSD.pipSize).toBe(0.01);
    expect(INSTRUMENT_MAP.XAGUSD.pipSize).toBe(0.001);
    expect(INSTRUMENT_MAP.BTCUSD.pipSize).toBe(0.01);
    expect(INSTRUMENT_MAP.SOLUSD.pipSize).toBe(0.01);
    expect(INSTRUMENT_MAP.AVAXUSD.pipSize).toBe(0.001);
    expect(INSTRUMENT_MAP.DOGEUSD.pipSize).toBe(0.00001);
    expect(INSTRUMENT_MAP.US30.pipSize).toBe(0.01);
    expect(INSTRUMENT_MAP.JP225.pipSize).toBe(0.1);
    expect(INSTRUMENT_MAP.AAPL.pipSize).toBe(0.01);

    expect(categories).toEqual(new Set(['forex', 'metals', 'crypto', 'indices', 'stocks']));
    expect(Object.keys(INSTRUMENT_MAP)).toHaveLength(INSTRUMENTS.length);
  });

  it('5-digit pip mode (500 pips x 0.00001) equals 4-digit pip mode (50 pips x 0.0001) identically', () => {
    const fiveDigit = calculatePositionSize(
      makeInput({ stopLossPips: '500', pipSize: '0.00001' }),
    );
    const fourDigit = calculatePositionSize(
      makeInput({ stopLossPips: '50', pipSize: '0.0001' }),
    );
    expect(fiveDigit.valid).toBe(true);
    expect(fourDigit.valid).toBe(true);
    expect(fiveDigit.lots).toBe(fourDigit.lots);
    expect(fiveDigit.units).toBe(fourDigit.units);
    expect(fiveDigit.riskAmount).toBe(fourDigit.riskAmount);
    expect(roundTo(fiveDigit.pipValuePerLot, 4)).toBe(1);
  });

  it('enforces unique currency codes and positive fallback USD rates for all account currencies', () => {
    const codes = new Set<string>();
    for (const cur of ACCOUNT_CURRENCIES) {
      expect(codes.has(cur.code)).toBe(false);
      codes.add(cur.code);
      expect(cur.fallbackPerUsd).toBeGreaterThan(0);
      expect(Number.isFinite(cur.fallbackPerUsd)).toBe(true);
      expect(cur.decimals).toBeGreaterThanOrEqual(0);
      expect(cur.symbol.trim().length).toBeGreaterThan(0);
    }
    expect(CURRENCY_MAP.USD.fallbackPerUsd).toBe(1);
    expect(CURRENCY_MAP.USDT.fallbackPerUsd).toBe(1);
    expect(CURRENCY_MAP.USDC.fallbackPerUsd).toBe(1);
  });

  it('findInstrumentByQuery resolves slugs, display symbols, case-insensitive IDs, and falls back safely', () => {
    expect(findInstrumentByQuery('EUR.USD').id).toBe('EURUSD');
    expect(findInstrumentByQuery('eur/usd').id).toBe('EURUSD');
    expect(findInstrumentByQuery('xau.usd').id).toBe('XAUUSD');
    expect(findInstrumentByQuery('DE40').id).toBe('DE40');
    expect(findInstrumentByQuery(null).id).toBe('EURUSD');
    expect(findInstrumentByQuery('NON_EXISTENT').id).toBe('EURUSD');
  });
});
