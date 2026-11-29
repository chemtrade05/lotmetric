import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Crown,
  Link2,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCurrencyByCode } from '../data/currencies';
import { formatMoney, formatNumber, formatPriceString } from '../engine/parser';
import { formatTerminalLotValue, formatTerminalPriceValue } from '../services/api';
import type { TranslationDictionary } from '../i18n/types';
import type { CalculationResult, Instrument, Locale, RiskMode } from '../types/trading';
import { InfoTooltip } from './InfoTooltip';

interface ResultsTrayProps {
  result: CalculationResult;
  instrument: Instrument;
  priceDecimals: number;
  accountCurrency: string;
  riskMode: RiskMode;
  contractSizeDisplay: string;
  entryPriceDisplay: string;
  entryLevel: number | null;
  stopLossLevel: number | null;
  dailyDrawdownPct?: string;
  onOpenUpgrade: () => void;
  onReset: () => void;
  locale: Locale;
  t: TranslationDictionary;
}

type CopyFieldKey = 'lots' | 'entry' | 'sl' | 'tp';

function getPipMoneyDecimals(value: number, baseDecimals: number): number {
  const abs = Math.abs(value);
  if (!Number.isFinite(abs) || abs === 0) return baseDecimals;
  if (abs < 0.0001) return Math.max(baseDecimals, 6);
  if (abs < 0.01) return Math.max(baseDecimals, 4);
  if (abs < 0.1) return Math.max(baseDecimals, 3);
  return baseDecimals;
}

export function ResultsTray({
  result,
  instrument,
  priceDecimals,
  accountCurrency,
  riskMode,
  contractSizeDisplay,
  entryPriceDisplay,
  entryLevel,
  stopLossLevel,
  dailyDrawdownPct = '',
  onOpenUpgrade,
  onReset,
  locale,
  t,
}: ResultsTrayProps) {
  const { user, isPro, updateQuickCopyPrefs } = useAuth();
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedField, setCopiedField] = useState<CopyFieldKey | null>(null);
  const [toastValue, setToastValue] = useState<string | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const isRu = locale === 'ru';
  const quickCopyOn = Boolean(isPro && user?.quickCopyEnabled);
  const lotStep = user?.quickCopyLotStep ?? '0.01';

  const acct = getCurrencyByCode(accountCurrency);
  const unitLabel = locale === 'ru' ? instrument.unitLabelRu : instrument.unitLabelEn;

  const lotsText = result.valid
    ? formatNumber(result.lots, locale, result.lots < 1 ? 3 : 2, 3)
    : '—';
  const unitsText = result.valid
    ? formatNumber(result.units, locale, 0, result.units < 100 ? 3 : 2)
    : '—';
  const riskMoneyText = result.valid
    ? formatMoney(result.riskAmount, acct.symbol, acct.code, locale, acct.decimals)
    : '—';
  const riskPercentText = result.valid
    ? `${formatNumber(result.riskPercent, locale, 2, 2)}%`
    : '—';

  const rawLotsCopy = result.valid ? formatTerminalLotValue(result.lots, lotStep) : '';
  const rawEntryCopy = formatTerminalPriceValue(entryLevel, priceDecimals);
  const rawSlCopy = formatTerminalPriceValue(stopLossLevel, priceDecimals);
  const rawTpCopy =
    result.valid && result.takeProfit.enabled && result.takeProfit.valid
      ? formatTerminalPriceValue(result.takeProfit.targetPrice, priceDecimals)
      : '';

  const dailyCapNum = Number(dailyDrawdownPct);
  const exceedsDailyCap =
    isPro &&
    result.valid &&
    Number.isFinite(dailyCapNum) &&
    dailyCapNum > 0 &&
    result.riskPercent > dailyCapNum;

  const copyRawField = async (key: CopyFieldKey, value: string) => {
    if (!quickCopyOn || !value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setToastValue(value);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === key ? null : curr));
        setToastValue((curr) => (curr === value ? null : curr));
      }, 1300);
    } catch {
      // ignore clipboard denial
    }
  };

  const startLongPressCopy = (key: CopyFieldKey, value: string) => {
    if (!quickCopyOn || !value) return;
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      void copyRawField(key, value);
    }, 450);
  };

  const cancelLongPressCopy = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleToggleQuickCopy = async () => {
    if (!isPro) {
      onOpenUpgrade();
      return;
    }
    try {
      await updateQuickCopyPrefs({ quickCopyEnabled: !quickCopyOn });
    } catch {
      // ignore transient network error
    }
  };

  const handleToggleLotStep = async (nextStep: '0.01' | 'exact') => {
    if (!isPro || nextStep === lotStep) return;
    try {
      await updateQuickCopyPrefs({ quickCopyLotStep: nextStep });
    } catch {
      // ignore
    }
  };

  const handleCopySummary = async () => {
    if (!result.valid) return;
    const lines = [
      `${instrument.displaySymbol} · ${result.direction === 'long' ? 'BUY (LONG)' : 'SELL (SHORT)'}`,
      `${t.results.lotsLabel}: ${lotsText} (${unitsText} ${unitLabel})`,
      `${t.results.riskMoneyLabel}: ${riskMoneyText} (${riskPercentText})`,
      `${t.results.stopDistance}: ${formatNumber(result.stopLossPips, locale, 0, 1)} ${t.results.pipsUnit}`,
      `${t.results.pipValuePosition}: ${formatMoney(result.pipValuePosition, acct.symbol, acct.code, locale, getPipMoneyDecimals(result.pipValuePosition, acct.decimals))}`,
    ];
    if (entryPriceDisplay) {
      lines.splice(1, 0, `${t.form.entryPrice}: ${entryPriceDisplay}`);
    }
    if (result.takeProfit.enabled && result.takeProfit.valid && result.takeProfit.profitAccount !== null) {
      const tpPriceStr =
        result.takeProfit.targetPrice !== null
          ? formatPriceString(result.takeProfit.targetPrice, priceDecimals)
          : '—';
      lines.push(
        `${t.results.tpSummaryTitle}: ${tpPriceStr} (1:${formatNumber(result.takeProfit.rrRatio ?? 0, locale, 1, 2)}) · +${formatMoney(
          result.takeProfit.profitAccount,
          acct.symbol,
          acct.code,
          locale,
          acct.decimals,
        )}`,
      );
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="rounded-b-[16px] border-t border-[#29213E] bg-[#100D1A] px-5 py-5 sm:px-6">
      {/* Error Banner */}
      {!result.valid && result.error && (
        <div
          role="alert"
          className="mb-4 rounded-[10px] border border-[#5D2938] bg-[#25121B] px-3.5 py-2.5 text-xs font-medium text-[#F09EA9]"
        >
          {t.errors[result.error]}
        </div>
      )}

      {/* Prop-Firm Daily Drawdown Guardrail (Pro templates with daily cap) */}
      {exceedsDailyCap && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-[10px] border border-[#5B4323] bg-[#241A10] px-3.5 py-2 text-xs font-medium text-[#EDBE6C]"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#E5A94C]" />
          <span>
            {isRu
              ? `Риск сделки (${riskPercentText}) превышает дневной лимит шаблона (${dailyDrawdownPct}%).`
              : `Trade risk (${riskPercentText}) exceeds this template's daily drawdown limit (${dailyDrawdownPct}%).`}
          </span>
        </div>
      )}

      {/* Primary 3 KPI metrics (FXVerify-inspired dark summary tray) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Lots (supports invisible double-click / long-press copy in Pro Quick Copy mode) */}
        <div
          onDoubleClick={() => void copyRawField('lots', rawLotsCopy)}
          onTouchStart={() => startLongPressCopy('lots', rawLotsCopy)}
          onTouchEnd={cancelLongPressCopy}
          onTouchMove={cancelLongPressCopy}
          title={
            quickCopyOn && rawLotsCopy
              ? isRu
                ? `Двойной клик для копирования лота (${rawLotsCopy})`
                : `Double-click to copy lot size (${rawLotsCopy})`
              : undefined
          }
          className={`rounded-[12px] border bg-[#151123] p-4 transition-colors ${
            copiedField === 'lots'
              ? 'border-[#34C38F]'
              : quickCopyOn
                ? 'cursor-copy border-[#2F254A] hover:border-[#6E56C4]'
                : 'border-[#27203B]'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5 whitespace-nowrap text-xs font-medium text-[#9D92BC]">
            <span className="flex items-center gap-1.5">
              <span>{t.results.lotsLabel}</span>
              <InfoTooltip text={t.results.lotsTooltip} label={t.results.lotsLabel} />
            </span>
            {copiedField === 'lots' && (
              <span className="font-mono text-[10px] font-semibold text-[#34C38F]">✓</span>
            )}
          </div>
          <div className="mt-1.5 whitespace-nowrap font-mono text-xl font-bold tracking-tight text-[#F3F0FA] tabular-nums sm:text-[23px]">
            {lotsText}
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-[#7D729C] tabular-nums">
            {result.valid ? (
              instrument.category === 'forex' ? (
                <span>
                  {formatNumber(result.miniLots, locale, 1, 2)} {t.results.miniShort} ·{' '}
                  {formatNumber(result.microLots, locale, 0, 1)} {t.results.microShort}
                </span>
              ) : (
                <span>
                  {t.modal.contractLabel}: {contractSizeDisplay}
                </span>
              )
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>

        {/* Units */}
        <div className="rounded-[12px] border border-[#27203B] bg-[#151123] p-4">
          <div className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#9D92BC]">
            <span>{t.results.unitsLabel}</span>
            <InfoTooltip text={t.results.unitsTooltip} label={t.results.unitsLabel} />
          </div>
          <div className="mt-1.5 whitespace-nowrap font-mono text-xl font-bold tracking-tight text-[#F3F0FA] tabular-nums sm:text-[23px]">
            {unitsText}
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-[#7D729C] tabular-nums">
            {result.valid ? (
              <span>
                {unitLabel} · {instrument.displaySymbol}
              </span>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>

        {/* Risk Amount OR Risk % (mirrors FXVerify dynamic swap) */}
        <div className="rounded-[12px] border border-[#3B2638] bg-[#181121] p-4">
          <div className="flex items-center justify-between gap-2 whitespace-nowrap text-xs font-medium text-[#C59BA6]">
            <span>
              {riskMode === 'percent'
                ? t.results.riskMoneyLabel
                : t.results.riskPercentLabel}
            </span>
            {result.valid && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  result.direction === 'long'
                    ? 'bg-[#122B24] text-[#34C38F]'
                    : 'bg-[#2E1620] text-[#E05D6F]'
                }`}
              >
                {result.direction === 'long' ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}
                {result.direction === 'long' ? 'Long' : 'Short'}
              </span>
            )}
          </div>
          <div className="mt-1.5 whitespace-nowrap font-mono text-xl font-bold tracking-tight text-[#F3D8DD] tabular-nums sm:text-[23px]">
            {riskMode === 'percent' ? riskMoneyText : riskPercentText}
          </div>
          <div className="mt-1 truncate font-mono text-[11px] text-[#A27F8B] tabular-nums">
            {result.valid ? (
              riskMode === 'percent' ? (
                <span>{riskPercentText}</span>
              ) : (
                <span>{riskMoneyText}</span>
              )
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        </div>
      </div>

      {/* Secondary precision metrics strip */}
      {result.valid && (
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-[10px] border border-[#221B35] bg-[#130F20] px-3 py-2.5">
            <div className="text-[11px] text-[#8478A6]">{t.results.pipValuePosition}</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#E5DFF5] tabular-nums">
              {formatMoney(
                result.pipValuePosition,
                acct.symbol,
                acct.code,
                locale,
                getPipMoneyDecimals(result.pipValuePosition, acct.decimals),
              )}
            </div>
          </div>

          <div className="rounded-[10px] border border-[#221B35] bg-[#130F20] px-3 py-2.5">
            <div className="text-[11px] text-[#8478A6]">{t.results.pipValueLot}</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#E5DFF5] tabular-nums">
              {formatMoney(
                result.pipValuePerLot,
                acct.symbol,
                acct.code,
                locale,
                getPipMoneyDecimals(result.pipValuePerLot, acct.decimals),
              )}
            </div>
          </div>

          <div className="rounded-[10px] border border-[#221B35] bg-[#130F20] px-3 py-2.5">
            <div className="text-[11px] text-[#8478A6]">{t.results.stopDistance}</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#E5DFF5] tabular-nums">
              {formatNumber(result.stopLossPips, locale, 0, 1)} {t.results.pipsUnit}
            </div>
          </div>

          <div className="rounded-[10px] border border-[#221B35] bg-[#130F20] px-3 py-2.5">
            <div className="text-[11px] text-[#8478A6]">{t.results.notionalValue}</div>
            <div className="mt-0.5 font-mono text-xs font-semibold text-[#E5DFF5] tabular-nums">
              {result.notionalValueAccount !== null
                ? formatMoney(
                    result.notionalValueAccount,
                    acct.symbol,
                    acct.code,
                    locale,
                    acct.kind === 'crypto' && acct.decimals > 2 ? Math.min(acct.decimals, 4) : 0,
                  )
                : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Take Profit & R:R Ladder */}
      {result.valid && result.takeProfit.enabled && (
        <div className="mt-3 rounded-[12px] border border-[#243836] bg-[#10181F] p-4">
          {result.takeProfit.valid && result.takeProfit.profitAccount !== null ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#87D6B7]">
                    {t.results.tpSummaryTitle}
                  </span>
                  <span className="rounded-md bg-[#16312A] px-2 py-0.5 font-mono text-[11px] font-bold text-[#34C38F] tabular-nums">
                    R:R 1 : {formatNumber(result.takeProfit.rrRatio ?? 0, locale, 1, 2)}
                  </span>
                </div>

                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono tabular-nums">
                  {result.takeProfit.targetPrice !== null && (
                    <span
                      onDoubleClick={() => void copyRawField('tp', rawTpCopy)}
                      className={`whitespace-nowrap text-xs text-[#A8B7C2] ${
                        quickCopyOn && rawTpCopy ? 'cursor-copy hover:text-white' : ''
                      }`}
                    >
                      {t.results.targetPrice}:{' '}
                      <strong className="text-[#F3F0FA]">
                        {formatPriceString(
                          result.takeProfit.targetPrice,
                          priceDecimals,
                        )}
                      </strong>
                    </span>
                  )}
                  <span className="whitespace-nowrap text-sm font-bold text-[#34C38F]">
                    +
                    {formatMoney(
                      result.takeProfit.profitAccount,
                      acct.symbol,
                      acct.code,
                      locale,
                      acct.decimals,
                    )}
                  </span>
                  <span className="whitespace-nowrap text-xs text-[#6AC7A2]">
                    (+{formatNumber(result.takeProfit.profitPercent ?? 0, locale, 2, 2)}%)
                  </span>
                </div>
              </div>

              {/* Compact 1R / 2R / 3R ladder (never wraps currency symbol on mobile) */}
              <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[#1D2D30] pt-3 sm:gap-2">
                {result.rrLadder.map((row) => {
                  const isCleanWhole =
                    acct.decimals <= 2 &&
                    row.profitAccount >= 100 &&
                    Math.abs(row.profitAccount - Math.round(row.profitAccount)) < 0.005;
                  const ladderDecimals = isCleanWhole ? 0 : acct.decimals;

                  return (
                    <div
                      key={row.ratio}
                      className="min-w-0 rounded-[8px] border border-[#1E2E32] bg-[#0D131A] px-2 py-2 sm:px-2.5"
                    >
                      <div className="flex items-center justify-between gap-1 font-mono text-[10.5px] sm:text-[11px]">
                        <span className="font-semibold text-[#7DC7AB]">1:{row.ratio}</span>
                        <span className="whitespace-nowrap text-[#34C38F] tabular-nums">
                          +{formatNumber(row.profitPercent, locale, 1, 2)}%
                        </span>
                      </div>
                      <div className="mt-1 whitespace-nowrap font-mono text-[11px] font-semibold text-[#E8F3EF] tabular-nums sm:text-xs">
                        +
                        {formatMoney(
                          row.profitAccount,
                          acct.symbol,
                          acct.code,
                          locale,
                          ladderDecimals,
                        )}
                      </div>
                      {row.targetPrice !== null && (
                        <div className="mt-0.5 truncate font-mono text-[10px] text-[#7D909A] tabular-nums">
                          @ {formatPriceString(row.targetPrice, priceDecimals)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-xs text-[#E5A94C]">
              {result.takeProfit.error === 'tp_wrong_side'
                ? t.form.tpWrongSideError
                : t.form.tpInvalidError}
            </div>
          )}
        </div>
      )}

      {/* Pro Terminal Quick-Copy Order Strip (MT4 / MT5 / cTrader) */}
      {quickCopyOn && result.valid && (
        <div className="mt-3 rounded-[12px] border border-[#322750] bg-[#141022] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#C6B6F5]">
              <Zap className="h-3.5 w-3.5 text-[#9F84F2]" />
              <span>
                {isRu
                  ? 'Ордер для MT4 / MT5 / cTrader · клик = копировать'
                  : 'MT4 / MT5 / cTrader Ticket · click to copy'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {toastValue && (
                <span className="font-mono text-[10.5px] font-semibold text-[#34C38F]">
                  ✓ {toastValue}
                </span>
              )}
              <div
                role="group"
                aria-label="Lot precision"
                className="flex rounded-[7px] border border-[#2A2142] bg-[#0D0A16] p-0.5 font-mono text-[10px]"
              >
                <button
                  type="button"
                  onClick={() => void handleToggleLotStep('0.01')}
                  className={`rounded-[5px] px-1.5 py-0.5 font-semibold transition-colors ${
                    lotStep === '0.01'
                      ? 'bg-[#281F44] text-[#F3F0FA]'
                      : 'text-[#877AA8] hover:text-[#DDD6F3]'
                  }`}
                >
                  0.01
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleLotStep('exact')}
                  className={`rounded-[5px] px-1.5 py-0.5 font-semibold transition-colors ${
                    lotStep === 'exact'
                      ? 'bg-[#281F44] text-[#F3F0FA]'
                      : 'text-[#877AA8] hover:text-[#DDD6F3]'
                  }`}
                >
                  0.001
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(
              [
                {
                  key: 'lots' as const,
                  label: isRu ? 'Лоты' : 'Lots',
                  value: rawLotsCopy,
                  accent: 'text-[#F3F0FA]',
                },
                {
                  key: 'entry' as const,
                  label: isRu ? 'Вход' : 'Entry',
                  value: rawEntryCopy,
                  accent: 'text-[#C2B0F7]',
                },
                {
                  key: 'sl' as const,
                  label: 'SL',
                  value: rawSlCopy,
                  accent: 'text-[#F08C9A]',
                },
                {
                  key: 'tp' as const,
                  label: 'TP',
                  value: rawTpCopy,
                  accent: 'text-[#5FD4A7]',
                },
              ] as const
            ).map((cell) => {
              const isCopied = copiedField === cell.key;
              const disabled = !cell.value;
              return (
                <button
                  key={cell.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => void copyRawField(cell.key, cell.value)}
                  className={`group flex flex-col rounded-[8px] border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    isCopied
                      ? 'border-[#34C38F] bg-[#10261F]'
                      : 'border-[#27203D] bg-[#0E0B18] hover:border-[#8B6CE8] hover:bg-[#171229]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-[#8B7FAE]">
                    <span>{cell.label}</span>
                    {isCopied ? (
                      <Check className="h-3 w-3 text-[#34C38F]" />
                    ) : (
                      <Copy className="h-2.5 w-2.5 opacity-0 transition-opacity group-hover:opacity-80" />
                    )}
                  </div>
                  <div
                    className={`mt-0.5 truncate font-mono text-xs font-bold tabular-nums ${
                      isCopied ? 'text-[#34C38F]' : cell.accent
                    }`}
                  >
                    {cell.value || '—'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <button
            type="button"
            disabled={!result.valid}
            onClick={handleCopySummary}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-[#8B6CE8] px-2 text-[11px] font-semibold whitespace-nowrap text-white transition-colors hover:bg-[#9D82EE] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 sm:text-xs"
          >
            {copiedSummary ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{t.results.copied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" />
                <span>{t.results.copySummary}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#2C2344] bg-[#161224] px-2 text-[11px] font-medium whitespace-nowrap text-[#C0B4DF] transition-colors hover:border-[#47396D] hover:text-[#F3F0FA] sm:px-3.5 sm:text-xs"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />
                <span>{t.results.linkCopied}</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t.results.shareLink}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#28203E] bg-transparent px-2 text-[11px] font-medium whitespace-nowrap text-[#9286B2] transition-colors hover:border-[#3E325F] hover:bg-[#171226] hover:text-[#EAE4FA] sm:hidden"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span>{t.results.reset}</span>
          </button>
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => void handleToggleQuickCopy()}
            aria-pressed={quickCopyOn}
            title={
              isPro
                ? isRu
                  ? 'Быстрое копирование Лотов, Входа, SL и TP для вставки в MT4/MT5/cTrader'
                  : '1-click copy for Lots, Entry, SL & TP formatted for MT4/MT5/cTrader'
                : isRu
                  ? 'Доступно в LotMetric Pro ($5/мес)'
                  : 'Available in LotMetric Pro ($5/mo)'
            }
            className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] border px-3 text-[11px] font-semibold whitespace-nowrap transition-colors sm:flex-initial sm:text-xs ${
              quickCopyOn
                ? 'border-[#6D54C4] bg-[#241B40] text-[#EFEAFD]'
                : 'border-[#2C2344] bg-[#151123] text-[#ACA0CC] hover:border-[#493B72] hover:text-[#F3F0FA]'
            }`}
          >
            <Zap className={`h-3.5 w-3.5 shrink-0 ${quickCopyOn ? 'text-[#A98EF6]' : ''}`} />
            <span>{isRu ? 'Быстрое копир.' : 'Quick Copy'}</span>
            {!isPro && (
              <span className="inline-flex items-center gap-0.5 rounded bg-[#2A1F14] px-1 py-0.5 font-mono text-[9.5px] font-bold text-[#E5B869]">
                <Crown className="h-2.5 w-2.5" />
                PRO
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="hidden h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#28203E] bg-transparent px-3 text-xs font-medium whitespace-nowrap text-[#9286B2] transition-colors hover:border-[#3E325F] hover:bg-[#171226] hover:text-[#EAE4FA] sm:inline-flex"
          >
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            <span>{t.results.reset}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
