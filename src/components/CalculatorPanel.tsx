import { ArrowLeftRight, ChevronDown, RefreshCw, RotateCcw } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { getCurrencyByCode } from '../data/currencies';
import { getConversionPairLabel } from '../engine/calculator';
import { formatCompactDecimal, formatNumber, formatPriceString } from '../engine/parser';
import type { TranslationDictionary } from '../i18n/types';
import type { AccountProfile } from '../services/api';
import type {
  CalculationInput,
  CalculationResult,
  Instrument,
  LiveQuote,
  Locale,
  RiskMode,
  StopLossMode,
  TakeProfitMode,
  TradeDirection,
} from '../types/trading';
import { CurrencySelect } from './CurrencySelect';
import { InfoTooltip } from './InfoTooltip';
import { ProfileTabsBar } from './ProfileTabsBar';
import { ResultsTray } from './ResultsTray';

interface CalculatorPanelProps {
  instrument: Instrument;
  priceDecimals: number;
  priceDecimalsOverride: number | null;
  hasTemplateSpecOverride: boolean;
  quote: LiveQuote | null;
  loadingQuote: boolean;
  input: CalculationInput;
  result: CalculationResult;
  entryLevel: number | null;
  stopLossLevel: number | null;
  dailyDrawdownPct?: string;
  isPro: boolean;
  onSelectProfile: (profile: AccountProfile) => void;
  onChangePriceDecimalsOverride: (decimals: number | null) => void;
  onResetTemplateSpec: () => void;
  onOpenUpgrade: () => void;
  onOpenSymbolModal: () => void;
  onChangeAccountCurrency: (code: string) => void;
  onChangeStopLossMode: (mode: StopLossMode) => void;
  onChangeDirection: (dir: TradeDirection) => void;
  onUpdateField: <K extends keyof CalculationInput>(field: K, value: CalculationInput[K]) => void;
  onChangeRiskMode: (mode: RiskMode) => void;
  onSyncEntryFromLive: () => void;
  onSyncConversionRate: () => void;
  onFlipConversionConvention: () => void;
  onChangeTakeProfitMode: (mode: TakeProfitMode) => void;
  onReset: () => void;
  locale: Locale;
  t: TranslationDictionary;
}

const INPUT_CLASS =
  'h-[44px] w-full rounded-[10px] border border-[#2B2340] bg-[#0E0C17] px-3.5 font-mono text-sm text-[#F3F0FA] tabular-nums placeholder-[#5D5477] transition-colors hover:border-[#423564] focus:border-[#8B6CE8] focus:outline-none';

export function CalculatorPanel({
  instrument,
  priceDecimals,
  priceDecimalsOverride,
  hasTemplateSpecOverride,
  quote,
  loadingQuote,
  input,
  result,
  entryLevel,
  stopLossLevel,
  dailyDrawdownPct = '',
  isPro,
  onSelectProfile,
  onChangePriceDecimalsOverride,
  onResetTemplateSpec,
  onOpenUpgrade,
  onOpenSymbolModal,
  onChangeAccountCurrency,
  onChangeStopLossMode,
  onChangeDirection,
  onUpdateField,
  onChangeRiskMode,
  onSyncEntryFromLive,
  onSyncConversionRate,
  onFlipConversionConvention,
  onChangeTakeProfitMode,
  onReset,
  locale,
  t,
}: CalculatorPanelProps) {
  const acct = getCurrencyByCode(input.accountCurrency);
  const needsConversion = instrument.quoteCurrency !== input.accountCurrency;
  const conversionPairLabel = getConversionPairLabel(
    instrument.quoteCurrency,
    input.accountCurrency,
    input.conversionConvention,
  );

  const conversionExplain =
    result.valid && needsConversion
      ? `1 ${instrument.quoteCurrency} = ${formatCompactDecimal(result.quoteToAccountRate, 5)} ${input.accountCurrency}`
      : null;

  const instrumentName = locale === 'ru' ? instrument.nameRu : instrument.nameEn;

  return (
    <section className="rounded-[16px] border border-[#28213D] bg-[#14111F] shadow-[0_20px_50px_rgba(4,2,10,0.45)]">
      {/* Header inside card */}
      <div className="rounded-t-[16px] border-b border-[#231C36] px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-[#F3F0FA] sm:text-[20px]">
              {instrument.displaySymbol} · {t.form.heading}
            </h1>
            <p className="mt-0.5 text-xs text-[#9186B0]">{t.form.subtitle}</p>
          </div>
          <span className="rounded-md border border-[#2A2241] bg-[#100D1A] px-2.5 py-1 text-[11px] font-medium text-[#A89BC8]">
            {t.categories[instrument.category]}
          </span>
        </div>
      </div>

      {/* Cloud Prop-Firm / Broker Account Templates Bar (Pro) */}
      <ProfileTabsBar
        currentCurrency={input.accountCurrency}
        currentBalance={input.accountBalance}
        currentRiskMode={input.riskMode}
        currentRiskValue={input.riskValue}
        onSelectProfile={onSelectProfile}
        onOpenUpgrade={onOpenUpgrade}
        locale={locale}
      />

      {/* Form body */}
      <div className="space-y-4 px-5 py-5 sm:px-6">
        {/* Row 1: Instrument + Account Currency */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]">
              <span>{t.form.instrument}</span>
              <InfoTooltip text={t.form.instrumentTooltip} label={t.form.instrument} />
            </label>
            <button
              type="button"
              onClick={onOpenSymbolModal}
              className="flex h-[44px] w-full items-center justify-between gap-2 rounded-[10px] border border-[#2B2340] bg-[#0E0C17] px-3.5 text-left transition-colors hover:border-[#46396D] focus:border-[#8B6CE8] focus:outline-none"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#F3F0FA]">
                    {instrument.displaySymbol}
                  </span>
                  {quote && (
                    <span className="font-mono text-xs text-[#9D8FD0] tabular-nums">
                      {formatPriceString(quote.price, priceDecimals)}
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-[#7E739D]">{instrumentName}</div>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#7E739D]" />
            </button>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]">
              <span>{t.form.accountCurrency}</span>
              <InfoTooltip
                text={t.form.accountCurrencyTooltip}
                label={t.form.accountCurrency}
              />
            </label>
            <CurrencySelect
              value={input.accountCurrency}
              onChange={onChangeAccountCurrency}
              locale={locale}
              t={t}
            />
          </div>
        </div>

        {/* Row 2: Stop-Loss Mode Switch + Trade Direction */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#C6BCE0]">
              {t.form.stopLossModeLabel}
            </span>
            <div className="grid h-[40px] grid-cols-2 rounded-[10px] border border-[#29213E] bg-[#0E0C17] p-1">
              <button
                type="button"
                onClick={() => onChangeStopLossMode('pips')}
                className={`rounded-[7px] text-xs font-semibold transition-colors ${
                  input.stopLossMode === 'pips'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DED7F5]'
                }`}
              >
                {t.form.modePips}
              </button>
              <button
                type="button"
                onClick={() => onChangeStopLossMode('price')}
                className={`rounded-[7px] text-xs font-semibold transition-colors ${
                  input.stopLossMode === 'price'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DED7F5]'
                }`}
              >
                {t.form.modePrice}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#C6BCE0]">
              <span>{t.form.directionLabel}</span>
              {input.stopLossMode === 'price' && (
                <span className="text-[10px] font-normal text-[#7E739D]">
                  {t.form.autoDetected}
                </span>
              )}
            </div>
            <div className="grid h-[40px] grid-cols-2 rounded-[10px] border border-[#29213E] bg-[#0E0C17] p-1">
              <button
                type="button"
                onClick={() => onChangeDirection('long')}
                className={`rounded-[7px] text-xs font-semibold transition-colors ${
                  result.direction === 'long'
                    ? 'bg-[#143027] text-[#34C38F]'
                    : 'text-[#8F84AD] hover:text-[#DED7F5]'
                }`}
              >
                {t.form.long}
              </button>
              <button
                type="button"
                onClick={() => onChangeDirection('short')}
                className={`rounded-[7px] text-xs font-semibold transition-colors ${
                  result.direction === 'short'
                    ? 'bg-[#331722] text-[#E05D6F]'
                    : 'text-[#8F84AD] hover:text-[#DED7F5]'
                }`}
              >
                {t.form.short}
              </button>
            </div>
          </div>
        </div>

        {/* Row 3: Adaptive Stop-Loss Inputs (Pips Mode vs Price Mode) */}
        {input.stopLossMode === 'pips' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor="input-sl-pips"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
              >
                <span>{t.form.stopLossPips}</span>
                <InfoTooltip
                  text={t.form.stopLossPipsTooltip}
                  label={t.form.stopLossPips}
                />
              </label>
              <input
                id="input-sl-pips"
                type="text"
                inputMode="decimal"
                value={input.stopLossPips}
                onChange={(e) => onUpdateField('stopLossPips', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="input-pip-size"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
              >
                <span>{t.form.pipSize}</span>
                <InfoTooltip text={t.form.pipSizeTooltip} label={t.form.pipSize} />
              </label>
              <input
                id="input-pip-size"
                type="text"
                inputMode="decimal"
                value={input.pipSize}
                onChange={(e) => onUpdateField('pipSize', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="input-entry-opt"
                className="mb-1.5 flex items-center justify-between gap-1 text-xs font-semibold text-[#C6BCE0]"
              >
                <span className="flex items-center gap-1.5">
                  <span>{t.form.entryPrice}</span>
                  <InfoTooltip text={t.form.entryPriceTooltip} label={t.form.entryPrice} />
                </span>
              </label>
              <div className="relative">
                <input
                  id="input-entry-opt"
                  type="text"
                  inputMode="decimal"
                  value={input.entryPrice}
                  onChange={(e) => onUpdateField('entryPrice', e.target.value)}
                  placeholder={t.form.entryPriceOptionalHint}
                  className={`${INPUT_CLASS} pr-9`}
                />
                <button
                  type="button"
                  onClick={onSyncEntryFromLive}
                  title={t.quoteStatus.syncLivePrice}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#8275A6] transition-colors hover:bg-[#1E1833] hover:text-[#D5C9F7]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingQuote ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="input-entry-price"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
              >
                <span>{t.form.entryPrice}</span>
                <InfoTooltip text={t.form.entryPriceTooltip} label={t.form.entryPrice} />
              </label>
              <div className="relative">
                <input
                  id="input-entry-price"
                  type="text"
                  inputMode="decimal"
                  value={input.entryPrice}
                  onChange={(e) => onUpdateField('entryPrice', e.target.value)}
                  className={`${INPUT_CLASS} pr-9`}
                />
                <button
                  type="button"
                  onClick={onSyncEntryFromLive}
                  title={t.quoteStatus.syncLivePrice}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#8275A6] transition-colors hover:bg-[#1E1833] hover:text-[#D5C9F7]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingQuote ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="input-sl-price"
                className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#C6BCE0]"
              >
                <span className="flex items-center gap-1.5">
                  <span>{t.form.stopLossPrice}</span>
                  <InfoTooltip
                    text={t.form.stopLossPriceTooltip}
                    label={t.form.stopLossPrice}
                  />
                </span>
                {result.valid && (
                  <span className="font-mono text-[11px] font-normal text-[#8E82B0] tabular-nums">
                    {formatNumber(result.stopLossPips, locale, 0, 1)} {t.results.pipsUnit}
                  </span>
                )}
              </label>
              <input
                id="input-sl-price"
                type="text"
                inputMode="decimal"
                value={input.stopLossPrice}
                onChange={(e) => onUpdateField('stopLossPrice', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>
        )}

        {/* Dynamic Conversion Rate Row (shown whenever Quote Currency != Account Currency) */}
        {needsConversion && (
          <div className="rounded-[12px] border border-[#2A2242] bg-[#110D1D] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="input-conv-rate"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
              >
                <span>
                  {t.form.conversionRate}{' '}
                  <span className="font-mono text-[#B09CEB]">{conversionPairLabel}</span>
                </span>
                <InfoTooltip
                  text={t.form.conversionRateTooltip}
                  label={t.form.conversionRate}
                />
              </label>
              {conversionExplain && (
                <span className="font-mono text-[11px] text-[#8F83B0] tabular-nums">
                  {conversionExplain}
                </span>
              )}
            </div>

            <div className="mt-2 flex items-center gap-2">
              <input
                id="input-conv-rate"
                type="text"
                inputMode="decimal"
                value={input.conversionRate}
                onChange={(e) => onUpdateField('conversionRate', e.target.value)}
                className={`${INPUT_CLASS} h-[40px]`}
              />
              <button
                type="button"
                onClick={onFlipConversionConvention}
                title={t.form.flipConvention}
                className="inline-flex h-[40px] shrink-0 items-center justify-center rounded-[10px] border border-[#2C2344] bg-[#161224] px-3 text-xs text-[#ACA0CC] transition-colors hover:border-[#493B72] hover:text-[#F3F0FA]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onSyncConversionRate}
                title={t.quoteStatus.refresh}
                className="inline-flex h-[40px] shrink-0 items-center justify-center rounded-[10px] border border-[#2C2344] bg-[#161224] px-3 text-xs text-[#ACA0CC] transition-colors hover:border-[#493B72] hover:text-[#F3F0FA]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Row 4: Account Balance + Risk (% or Money) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="input-balance"
              className="mb-1.5 flex min-h-[22px] items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
            >
              <span>
                {t.form.accountBalance} ({acct.code})
              </span>
              <InfoTooltip
                text={t.form.accountBalanceTooltip}
                label={t.form.accountBalance}
              />
            </label>
            <div className="relative">
              <input
                id="input-balance"
                type="text"
                inputMode="decimal"
                value={input.accountBalance}
                onChange={(e) => onUpdateField('accountBalance', e.target.value)}
                className={`${INPUT_CLASS} pr-14`}
              />
              <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 font-mono text-xs font-semibold text-[#7F749F]">
                {acct.symbol}
              </span>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex min-h-[22px] items-center justify-between gap-2">
              <label
                htmlFor="input-risk"
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#C6BCE0]"
              >
                <span>{t.form.riskLabel}</span>
                <InfoTooltip text={t.form.riskTooltip} label={t.form.riskLabel} />
              </label>
              {input.riskMode === 'percent' && (
                <div className="flex items-center gap-1">
                  {SITE_CONFIG.riskPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateField('riskValue', preset)}
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        input.riskValue === preset
                          ? 'bg-[#8B6CE8] text-white'
                          : 'bg-[#1A152B] text-[#9589B5] hover:bg-[#241D3C] hover:text-[#EFEAFD]'
                      }`}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex overflow-hidden rounded-[10px] border border-[#2B2340] bg-[#0E0C17] transition-colors focus-within:border-[#8B6CE8] hover:border-[#423564]">
              <input
                id="input-risk"
                type="text"
                inputMode="decimal"
                value={input.riskValue}
                onChange={(e) => onUpdateField('riskValue', e.target.value)}
                className="h-[42px] w-full bg-transparent px-3.5 font-mono text-sm text-[#F3F0FA] tabular-nums focus:outline-none"
              />
              <div className="flex shrink-0 border-l border-[#28203E] bg-[#130F20] p-1">
                <button
                  type="button"
                  onClick={() => onChangeRiskMode('percent')}
                  className={`rounded-[7px] px-2.5 text-xs font-semibold transition-colors ${
                    input.riskMode === 'percent'
                      ? 'bg-[#281F44] text-[#F3F0FA]'
                      : 'text-[#897DA9] hover:text-[#DDD5F5]'
                  }`}
                >
                  %
                </button>
                <button
                  type="button"
                  onClick={() => onChangeRiskMode('money')}
                  className={`rounded-[7px] px-2.5 font-mono text-xs font-semibold transition-colors ${
                    input.riskMode === 'money'
                      ? 'bg-[#281F44] text-[#F3F0FA]'
                      : 'text-[#897DA9] hover:text-[#DDD5F5]'
                  }`}
                >
                  {acct.code}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Row 5: Contract Size + Broker Presets (+ Pro template precision override) */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="input-contract-size"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#C6BCE0]"
              >
                <span>{t.form.contractSize}</span>
                <InfoTooltip
                  text={t.form.contractSizeTooltip}
                  label={t.form.contractSize}
                />
              </label>
              {hasTemplateSpecOverride && (
                <button
                  type="button"
                  onClick={onResetTemplateSpec}
                  title={
                    locale === 'ru'
                      ? 'Сбросить спецификацию тикера к стандартной'
                      : 'Reset ticker spec override to default'
                  }
                  className="inline-flex items-center gap-1 rounded bg-[#1E1734] px-1.5 py-0.5 text-[10px] font-semibold text-[#B4A1EE] hover:bg-[#2A2049] hover:text-white"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  <span>{locale === 'ru' ? 'Шаблон' : 'Custom'}</span>
                </button>
              )}
            </div>
            <input
              id="input-contract-size"
              type="text"
              inputMode="decimal"
              value={input.contractSize}
              onChange={(e) => onUpdateField('contractSize', e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
            {instrument.contractPresets && instrument.contractPresets.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 text-[11px] whitespace-nowrap text-[#7E739C]">
                  {t.form.contractPresetsLabel}
                </span>
                {instrument.contractPresets.map((preset) => {
                  const presetStr = String(preset);
                  const active = input.contractSize.replace(/\s+/g, '') === presetStr;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onUpdateField('contractSize', presetStr)}
                      className={`rounded-[8px] border px-2 py-1 font-mono text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'border-[#8B6CE8] bg-[#241B40] text-[#F3F0FA]'
                          : 'border-[#29213E] bg-[#100D1A] text-[#9A8EB9] hover:border-[#413464] hover:text-[#E5DFF6]'
                      }`}
                    >
                      {preset.toLocaleString('en-US')}
                    </button>
                  );
                })}
              </div>
            )}

            {isPro && (
              <div className="flex items-center gap-1">
                <span className="text-[10.5px] text-[#7E739C]">
                  {locale === 'ru' ? 'Знаки:' : 'Dec:'}
                </span>
                {[1, 2, 3, 4, 5].map((dec) => {
                  const active = priceDecimals === dec;
                  return (
                    <button
                      key={dec}
                      type="button"
                      onClick={() =>
                        onChangePriceDecimalsOverride(
                          dec === instrument.priceDecimals ? null : dec,
                        )
                      }
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        active
                          ? priceDecimalsOverride !== null
                            ? 'bg-[#8B6CE8] text-white'
                            : 'bg-[#241C3D] text-[#E8E2FA]'
                          : 'bg-[#120E1E] text-[#7B7099] hover:text-[#D8CEF5]'
                      }`}
                    >
                      {dec}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Row 6: Optional Take Profit & Risk/Reward Section */}
        <div className="rounded-[12px] border border-[#261F3B] bg-[#110E1C] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={input.takeProfitEnabled}
                onChange={(e) => onUpdateField('takeProfitEnabled', e.target.checked)}
                className="h-4 w-4 rounded border-[#3A2E5C] bg-[#0D0A16] accent-[#8B6CE8]"
              />
              <span className="text-xs font-semibold text-[#DDD6F3]">
                {t.form.takeProfitSection}
              </span>
              <InfoTooltip
                text={t.form.takeProfitTooltip}
                label={t.form.takeProfitSection}
              />
            </label>

            {input.takeProfitEnabled && (
              <div className="flex rounded-[8px] border border-[#29213E] bg-[#0D0A16] p-0.5">
                <button
                  type="button"
                  onClick={() => onChangeTakeProfitMode('rr')}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    input.takeProfitMode === 'rr'
                      ? 'bg-[#261E3F] text-[#F3F0FA]'
                      : 'text-[#8D81AB] hover:text-[#DDD5F5]'
                  }`}
                >
                  {t.form.tpModeRR}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTakeProfitMode('price')}
                  className={`rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    input.takeProfitMode === 'price'
                      ? 'bg-[#261E3F] text-[#F3F0FA]'
                      : 'text-[#8D81AB] hover:text-[#DDD5F5]'
                  }`}
                >
                  {t.form.tpModePrice}
                </button>
              </div>
            )}
          </div>

          {input.takeProfitEnabled && (
            <div className="mt-3">
              {input.takeProfitMode === 'rr' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {SITE_CONFIG.rrPresets.map((rr) => {
                      const active = input.takeProfitRR === rr;
                      return (
                        <button
                          key={rr}
                          type="button"
                          onClick={() => onUpdateField('takeProfitRR', rr)}
                          className={`rounded-[8px] border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#34C38F] bg-[#132E27] text-[#34C38F]'
                              : 'border-[#29213E] bg-[#0D0A16] text-[#9A8EB9] hover:border-[#3F3360] hover:text-[#EAE4FA]'
                          }`}
                        >
                          1:{rr}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs text-[#7E739D]">1 :</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={t.form.tpRRLabel}
                      value={input.takeProfitRR}
                      onChange={(e) => onUpdateField('takeProfitRR', e.target.value)}
                      className="h-[34px] w-20 rounded-[8px] border border-[#2B2340] bg-[#0D0A16] px-2.5 font-mono text-xs text-[#F3F0FA] tabular-nums focus:border-[#8B6CE8] focus:outline-none"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="input-tp-price"
                    className="mb-1 block text-[11px] font-medium text-[#9B90BA]"
                  >
                    {t.form.tpPriceLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="input-tp-price"
                      type="text"
                      inputMode="decimal"
                      value={input.takeProfitPrice}
                      onChange={(e) => onUpdateField('takeProfitPrice', e.target.value)}
                      className={`${INPUT_CLASS} h-[40px] pr-28`}
                    />
                    {result.valid && result.takeProfit.enabled && (
                      result.takeProfit.valid && result.takeProfit.rrRatio !== null ? (
                        <span
                          aria-label="Take Profit Risk/Reward"
                          className="pointer-events-none absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-[6px] border border-[#1E4739] bg-[#102922] px-2 py-0.5 font-mono text-[11px] font-bold whitespace-nowrap text-[#34C38F] tabular-nums"
                        >
                          <span className="text-[10px] font-semibold text-[#6AC7A2]">R:R</span>
                          <span>1:{formatNumber(result.takeProfit.rrRatio, locale, 1, 2)}</span>
                        </span>
                      ) : (
                        <span className="pointer-events-none absolute top-1/2 right-2.5 inline-flex -translate-y-1/2 items-center rounded-[6px] border border-[#5D2938] bg-[#25121B] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#F09EA9]">
                          R:R —
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Anchored dark results tray */}
      <ResultsTray
        result={result}
        instrument={instrument}
        priceDecimals={priceDecimals}
        accountCurrency={input.accountCurrency}
        riskMode={input.riskMode}
        contractSizeDisplay={input.contractSize}
        entryPriceDisplay={input.entryPrice}
        entryLevel={entryLevel}
        stopLossLevel={stopLossLevel}
        dailyDrawdownPct={dailyDrawdownPct}
        onOpenUpgrade={onOpenUpgrade}
        onReset={onReset}
        locale={locale}
        t={t}
      />
    </section>
  );
}
