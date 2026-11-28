import Decimal from 'decimal.js';
import type {
  CalculationInput,
  CalculationResult,
  ConversionConvention,
  RrTargetRow,
  TakeProfitResult,
  TradeDirection,
  ValidationErrorCode,
} from '../types/trading';
import { parseNumericInput } from './parser';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const CURRENCY_PRIORITY: Record<string, number> = {
  BTC: 120,
  ETH: 115,
  BNB: 110,
  SOL: 105,
  EUR: 90,
  GBP: 85,
  AUD: 80,
  NZD: 75,
  USD: 70,
  USDT: 69,
  USDC: 68,
  CHF: 60,
  CAD: 55,
  SGD: 50,
  PLN: 45,
  CNY: 40,
  HKD: 38,
  SEK: 36,
  NOK: 35,
  CZK: 34,
  ZAR: 30,
  MXN: 28,
  TRY: 25,
  UAH: 22,
  RUB: 20,
  JPY: 15,
  KZT: 10,
};

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);
const TEN = new Decimal(10);

function invalidResult(
  error: ValidationErrorCode,
  direction: TradeDirection,
): CalculationResult {
  return {
    valid: false,
    error,
    direction,
    lots: 0,
    miniLots: 0,
    microLots: 0,
    units: 0,
    riskAmount: 0,
    riskPercent: 0,
    stopLossPips: 0,
    stopLossDistance: 0,
    pipValuePerLot: 0,
    pipValuePosition: 0,
    quoteToAccountRate: 1,
    notionalValueAccount: null,
    takeProfit: {
      enabled: false,
      valid: false,
      targetPrice: null,
      targetPips: null,
      rrRatio: null,
      profitAccount: null,
      profitPercent: null,
    },
    rrLadder: [],
  };
}

/**
 * Picks the standard market quoting convention for a conversion pair.
 * Example: Quote=GBP, Account=USD -> 'quote-to-account' ("GBP/USD" ~ 1.31)
 * Example: Quote=JPY, Account=USD -> 'account-to-quote' ("USD/JPY" ~ 154.5)
 */
export function getPreferredConversionConvention(
  quoteCurrency: string,
  accountCurrency: string,
): ConversionConvention {
  const qPrio = CURRENCY_PRIORITY[quoteCurrency] ?? 40;
  const aPrio = CURRENCY_PRIORITY[accountCurrency] ?? 40;
  return qPrio >= aPrio ? 'quote-to-account' : 'account-to-quote';
}

export function getConversionPairLabel(
  quoteCurrency: string,
  accountCurrency: string,
  convention: ConversionConvention,
): string {
  return convention === 'quote-to-account'
    ? `${quoteCurrency}/${accountCurrency}`
    : `${accountCurrency}/${quoteCurrency}`;
}

/**
 * Derives the conversion rate between quoteCurrency and accountCurrency
 * from a USD-based exchange rate map (`usdRates[CODE] = units of CODE per 1 USD`).
 */
export function deriveConversionRateFromUsdMatrix(
  usdRates: Record<string, number>,
  quoteCurrency: string,
  accountCurrency: string,
  convention: ConversionConvention,
): number | null {
  if (quoteCurrency === accountCurrency) return 1;

  const quotePerUsd = quoteCurrency === 'USD' ? 1 : usdRates[quoteCurrency];
  const accountPerUsd = accountCurrency === 'USD' ? 1 : usdRates[accountCurrency];

  if (
    !quotePerUsd ||
    !accountPerUsd ||
    !Number.isFinite(quotePerUsd) ||
    !Number.isFinite(accountPerUsd) ||
    quotePerUsd <= 0 ||
    accountPerUsd <= 0
  ) {
    return null;
  }

  // 1 Quote in Account = accountPerUsd / quotePerUsd
  const qToA = new Decimal(accountPerUsd).div(quotePerUsd);
  const raw = convention === 'quote-to-account' ? qToA : new Decimal(1).div(qToA);
  return raw.toNumber();
}

export function calculatePositionSize(input: CalculationInput): CalculationResult {
  const balance = parseNumericInput(input.accountBalance);
  const riskRaw = parseNumericInput(input.riskValue);
  const pipSize = parseNumericInput(input.pipSize);
  const contractSize = parseNumericInput(input.contractSize);

  let inferredDirection: TradeDirection = input.direction;

  if (!balance || balance.lte(ZERO)) {
    return invalidResult('invalid_balance', inferredDirection);
  }
  if (!riskRaw || riskRaw.lte(ZERO)) {
    return invalidResult('invalid_risk', inferredDirection);
  }
  if (!pipSize || pipSize.lte(ZERO)) {
    return invalidResult('invalid_pip_size', inferredDirection);
  }
  if (!contractSize || contractSize.lte(ZERO)) {
    return invalidResult('invalid_contract_size', inferredDirection);
  }

  // 1. Risk amount & percent
  let riskAmountDec: Decimal;
  let riskPercentDec: Decimal;

  if (input.riskMode === 'percent') {
    riskPercentDec = riskRaw;
    riskAmountDec = balance.mul(riskRaw).div(HUNDRED);
  } else {
    riskAmountDec = riskRaw;
    riskPercentDec = riskRaw.div(balance).mul(HUNDRED);
  }

  // 2. Stop-loss price distance (in Quote currency) & pips
  let stopLossDistanceDec: Decimal;
  let stopLossPipsDec: Decimal;
  let entryPriceDec: Decimal | null = parseNumericInput(input.entryPrice);

  if (input.stopLossMode === 'pips') {
    const slPips = parseNumericInput(input.stopLossPips);
    if (!slPips || slPips.lte(ZERO)) {
      return invalidResult('invalid_stoploss', inferredDirection);
    }
    stopLossPipsDec = slPips;
    stopLossDistanceDec = slPips.mul(pipSize);
    if (entryPriceDec && entryPriceDec.lte(ZERO)) {
      entryPriceDec = null;
    }
  } else {
    if (!entryPriceDec || entryPriceDec.lte(ZERO)) {
      return invalidResult('invalid_entry_price', inferredDirection);
    }
    const slPrice = parseNumericInput(input.stopLossPrice);
    if (!slPrice || slPrice.lte(ZERO)) {
      return invalidResult('invalid_stoploss', inferredDirection);
    }
    const diff = entryPriceDec.minus(slPrice);
    if (diff.eq(ZERO)) {
      return invalidResult('entry_equals_sl', inferredDirection);
    }
    inferredDirection = diff.gt(ZERO) ? 'long' : 'short';
    stopLossDistanceDec = diff.abs();
    stopLossPipsDec = stopLossDistanceDec.div(pipSize);
  }

  // 3. Conversion factor: Quote Currency -> Account Currency
  let quoteToAccountDec: Decimal;
  if (input.quoteCurrency === input.accountCurrency) {
    quoteToAccountDec = new Decimal(1);
  } else {
    const convRate = parseNumericInput(input.conversionRate);
    if (!convRate || convRate.lte(ZERO)) {
      return invalidResult('invalid_conversion_rate', inferredDirection);
    }
    quoteToAccountDec =
      input.conversionConvention === 'quote-to-account'
        ? convRate
        : new Decimal(1).div(convRate);
  }

  // 4. Core position size equations
  const riskPerUnitInAccount = stopLossDistanceDec.mul(quoteToAccountDec);
  const unitsDec = riskAmountDec.div(riskPerUnitInAccount);
  const lotsDec = unitsDec.div(contractSize);
  const miniLotsDec = lotsDec.mul(TEN);
  const microLotsDec = lotsDec.mul(HUNDRED);

  const pipValuePerLotDec = contractSize.mul(pipSize).mul(quoteToAccountDec);
  const pipValuePositionDec = unitsDec.mul(pipSize).mul(quoteToAccountDec);

  const notionalValueAccount =
    entryPriceDec && entryPriceDec.gt(ZERO)
      ? unitsDec.mul(entryPriceDec).mul(quoteToAccountDec).toNumber()
      : null;

  // 5. R:R Target Ladder (1R, 2R, 3R)
  const dirSign = inferredDirection === 'long' ? new Decimal(1) : new Decimal(-1);
  const rrLadder: RrTargetRow[] = [1, 2, 3].map((ratio) => {
    const ratioDec = new Decimal(ratio);
    const targetDistance = stopLossDistanceDec.mul(ratioDec);
    const targetPrice =
      entryPriceDec && entryPriceDec.gt(ZERO)
        ? entryPriceDec.plus(dirSign.mul(targetDistance)).toNumber()
        : null;
    const profitAccount = riskAmountDec.mul(ratioDec);
    const profitPercent = riskPercentDec.mul(ratioDec);
    return {
      ratio,
      targetPrice,
      targetPips: stopLossPipsDec.mul(ratioDec).toNumber(),
      profitAccount: profitAccount.toNumber(),
      profitPercent: profitPercent.toNumber(),
    };
  });

  // 6. Take Profit & custom Risk/Reward
  let takeProfit: TakeProfitResult = {
    enabled: input.takeProfitEnabled,
    valid: false,
    targetPrice: null,
    targetPips: null,
    rrRatio: null,
    profitAccount: null,
    profitPercent: null,
  };

  if (input.takeProfitEnabled) {
    if (input.takeProfitMode === 'rr') {
      const rrDec = parseNumericInput(input.takeProfitRR);
      if (!rrDec || rrDec.lte(ZERO)) {
        takeProfit = { ...takeProfit, valid: false, error: 'invalid_tp' };
      } else {
        const tpDistance = stopLossDistanceDec.mul(rrDec);
        const tpPrice =
          entryPriceDec && entryPriceDec.gt(ZERO)
            ? entryPriceDec.plus(dirSign.mul(tpDistance)).toNumber()
            : null;
        const profitAcct = riskAmountDec.mul(rrDec);
        const profitPct = riskPercentDec.mul(rrDec);
        takeProfit = {
          enabled: true,
          valid: true,
          targetPrice: tpPrice,
          targetPips: stopLossPipsDec.mul(rrDec).toNumber(),
          rrRatio: rrDec.toNumber(),
          profitAccount: profitAcct.toNumber(),
          profitPercent: profitPct.toNumber(),
        };
      }
    } else {
      const tpPriceDec = parseNumericInput(input.takeProfitPrice);
      if (!tpPriceDec || tpPriceDec.lte(ZERO) || !entryPriceDec || entryPriceDec.lte(ZERO)) {
        takeProfit = { ...takeProfit, valid: false, error: 'invalid_tp' };
      } else {
        const signedMove = dirSign.mul(tpPriceDec.minus(entryPriceDec));
        if (signedMove.lte(ZERO)) {
          takeProfit = { ...takeProfit, valid: false, error: 'tp_wrong_side' };
        } else {
          const rrDec = signedMove.div(stopLossDistanceDec);
          const profitAcct = unitsDec.mul(signedMove).mul(quoteToAccountDec);
          const profitPct = profitAcct.div(balance).mul(HUNDRED);
          takeProfit = {
            enabled: true,
            valid: true,
            targetPrice: tpPriceDec.toNumber(),
            targetPips: signedMove.div(pipSize).toNumber(),
            rrRatio: rrDec.toNumber(),
            profitAccount: profitAcct.toNumber(),
            profitPercent: profitPct.toNumber(),
          };
        }
      }
    }
  }

  return {
    valid: true,
    direction: inferredDirection,
    lots: lotsDec.toNumber(),
    miniLots: miniLotsDec.toNumber(),
    microLots: microLotsDec.toNumber(),
    units: unitsDec.toNumber(),
    riskAmount: riskAmountDec.toNumber(),
    riskPercent: riskPercentDec.toNumber(),
    stopLossPips: stopLossPipsDec.toNumber(),
    stopLossDistance: stopLossDistanceDec.toNumber(),
    pipValuePerLot: pipValuePerLotDec.toNumber(),
    pipValuePosition: pipValuePositionDec.toNumber(),
    quoteToAccountRate: quoteToAccountDec.toNumber(),
    notionalValueAccount,
    takeProfit,
    rrLadder,
  };
}
