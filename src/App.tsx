import Decimal from 'decimal.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdSlot } from './components/AdSlot';
import { AuthModal } from './components/AuthModal';
import { BrokerComparison } from './components/BrokerComparison';
import { CalculatorPanel } from './components/CalculatorPanel';
import { Footer } from './components/Footer';
import { GuidePanel } from './components/GuidePanel';
import { Header, type AppPage } from './components/Header';
import { LegalPage } from './components/LegalPage';
import { PricingPage } from './components/PricingPage';
import { SymbolModal } from './components/SymbolModal';
import { TradingViewChart } from './components/TradingViewChart';
import { UpgradeModal } from './components/UpgradeModal';
import { getMonetizationConfig } from './config/monetization';
import { SITE_CONFIG } from './config/site';
import { useAuth } from './context/AuthContext';
import { ACCOUNT_CURRENCIES, CURRENCY_MAP } from './data/currencies';
import { INSTRUMENT_MAP, findInstrumentByQuery } from './data/instruments';
import {
  calculatePositionSize,
  deriveConversionRateFromUsdMatrix,
  getPreferredConversionConvention,
} from './engine/calculator';
import { formatCompactDecimal, formatPriceString, parseNumericInput } from './engine/parser';
import { getDictionary } from './i18n';
import type { GuideExampleItem } from './i18n/types';
import type { AccountProfile } from './services/api';
import {
  fetchInstrumentQuote,
  fetchUsdRateMatrix,
  isTraditionalMarketClosedWeekend,
  subscribeCryptoLiveStream,
} from './services/quotes';
import type {
  CalculationInput,
  EntryDragMode,
  Instrument,
  LiveQuote,
  Locale,
  RiskMode,
  StopLossMode,
  TakeProfitMode,
  TradeDirection,
} from './types/trading';

const PREFS_STORAGE_KEY = 'lotmetric_prefs_v1';

interface StoredPrefs {
  locale?: Locale;
  accountCurrency?: string;
  accountBalance?: string;
  favorites?: string[];
  recents?: string[];
}

function readStoredPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredPrefs;
  } catch {
    return {};
  }
}

function saveStoredPrefs(prefs: StoredPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function buildFallbackUsdRates(): Record<string, number> {
  return Object.fromEntries(ACCOUNT_CURRENCIES.map((c) => [c.code, c.fallbackPerUsd]));
}

function defaultStopLossPriceFor(
  entryPrice: number,
  instrument: Instrument,
  direction: TradeDirection = 'long',
): string {
  const pctMove = instrument.category === 'forex' ? 0.005 : 0.02;
  const raw =
    direction === 'long' ? entryPrice * (1 - pctMove) : entryPrice * (1 + pctMove);
  return formatPriceString(raw, instrument.priceDecimals);
}

function parsePageFromPath(pathname: string): AppPage {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/guide') return 'guide';
  if (clean === '/pricing') return 'pricing';
  if (clean === '/terms') return 'terms';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/refund') return 'refund';
  return 'calculator';
}

function pageToPath(page: AppPage): string {
  return page === 'calculator' ? '/' : `/${page}`;
}

function detectInitialLocale(urlLang: string | null, savedLocale?: Locale): Locale {
  if (urlLang === 'ru' || urlLang === 'en') return urlLang;
  if (savedLocale === 'ru' || savedLocale === 'en') return savedLocale;
  if (typeof navigator !== 'undefined' && navigator.language) {
    return /^(ru|uk|be|kk)\b/i.test(navigator.language) ? 'ru' : 'en';
  }
  return 'en';
}

export function App() {
  const initialPrefs = useMemo(() => readStoredPrefs(), []);
  const monetization = useMemo(() => getMonetizationConfig(), []);

  const initialUrlParams = useMemo(
    () => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams()),
    [],
  );

  const [locale, setLocale] = useState<Locale>(() =>
    detectInitialLocale(initialUrlParams.get('lang'), initialPrefs.locale),
  );

  const [activePage, setActivePage] = useState<AppPage>(() =>
    typeof window !== 'undefined' ? parsePageFromPath(window.location.pathname) : 'calculator',
  );

  const navigate = useCallback((targetPath: string) => {
    const nextPage = parsePageFromPath(targetPath);
    setActivePage(nextPage);
    if (typeof window !== 'undefined') {
      const normalized = pageToPath(nextPage);
      if (window.location.pathname !== normalized) {
        window.history.pushState(null, '', normalized);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      setActivePage(parsePageFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [symbolModalOpen, setSymbolModalOpen] = useState(false);
  const [authModalState, setAuthModalState] = useState<{
    open: boolean;
    mode: 'login' | 'register' | 'forgot' | 'reset';
  }>({ open: false, mode: 'login' });
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);

  const {
    isPro,
    activeProfile,
    setActiveProfileId,
    updateProfile,
    saveInstrumentSpec,
    resetInstrumentSpec,
    emailNotice,
    clearEmailNotice,
    resetTokenFromUrl,
    clearResetToken,
  } = useAuth();

  const [priceDecimalsOverride, setPriceDecimalsOverride] = useState<number | null>(null);

  const [instrument, setInstrument] = useState<Instrument>(() =>
    findInstrumentByQuery(initialUrlParams.get('s')),
  );

  const [usdRates, setUsdRates] = useState<Record<string, number>>(() =>
    buildFallbackUsdRates(),
  );

  const [quote, setQuote] = useState<LiveQuote | null>(() => ({
    instrumentId: instrument.id,
    price: instrument.fallbackPrice,
    timestamp: Date.now(),
    freshness: 'fallback',
    provider: 'Reference',
  }));
  const [loadingQuote, setLoadingQuote] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(
    () => initialPrefs.favorites ?? ['EURUSD', 'XAUUSD', 'BTCUSD', 'US30'],
  );
  const [recents, setRecents] = useState<string[]>(
    () => initialPrefs.recents ?? ['EURUSD', 'USDJPY', 'XAUUSD', 'BTCUSD'],
  );

  const initialAccountCurrency = useMemo(() => {
    const fromUrl = initialUrlParams.get('acct')?.toUpperCase();
    if (fromUrl && CURRENCY_MAP[fromUrl]) return fromUrl;
    if (initialPrefs.accountCurrency && CURRENCY_MAP[initialPrefs.accountCurrency]) {
      return initialPrefs.accountCurrency;
    }
    return SITE_CONFIG.defaultAccountCurrency;
  }, [initialPrefs.accountCurrency, initialUrlParams]);

  const [input, setInput] = useState<CalculationInput>(() => {
    const conv = getPreferredConversionConvention(
      instrument.quoteCurrency,
      initialAccountCurrency,
    );
    const rate =
      deriveConversionRateFromUsdMatrix(
        buildFallbackUsdRates(),
        instrument.quoteCurrency,
        initialAccountCurrency,
        conv,
      ) ?? 1;

    return {
      accountBalance: initialPrefs.accountBalance || SITE_CONFIG.defaultBalance,
      riskMode: 'percent',
      riskValue: SITE_CONFIG.defaultRiskPercent,
      stopLossMode: instrument.defaultStopLossMode,
      stopLossPips: String(instrument.defaultStopLossPips),
      entryPrice: formatPriceString(instrument.fallbackPrice, instrument.priceDecimals),
      stopLossPrice: defaultStopLossPriceFor(instrument.fallbackPrice, instrument, 'long'),
      pipSize: formatPriceString(instrument.pipSize, instrument.priceDecimals),
      contractSize: String(instrument.defaultContractSize),
      quoteCurrency: instrument.quoteCurrency,
      accountCurrency: initialAccountCurrency,
      conversionRate: formatCompactDecimal(rate, 5),
      conversionConvention: conv,
      direction: 'long',
      takeProfitEnabled: true,
      takeProfitMode: 'rr',
      takeProfitRR: '2',
      takeProfitPrice: formatPriceString(
        instrument.fallbackPrice * 1.02,
        instrument.priceDecimals,
      ),
    };
  });

  // Guard flags so async live ticks don't clobber manually edited inputs or loaded examples
  const manualEntryRef = useRef(false);
  const manualConversionRef = useRef(false);
  const latestChartPriceRef = useRef<{ instrumentId: string; price: number } | null>(null);
  const [entrySyncNonce, setEntrySyncNonce] = useState(0);

  // Snapshot refs prevent redundant server autosaves right after hydrating a Pro profile
  const lastSavedAccountKeyRef = useRef<string>('');
  const lastSavedSpecKeyRef = useRef<string>('');

  // Open password reset modal automatically when user arrives from ?reset_token=... email link
  useEffect(() => {
    if (resetTokenFromUrl) {
      setAuthModalState({ open: true, mode: 'reset' });
    }
  }, [resetTokenFromUrl]);

  const effectivePriceDecimals =
    isPro && priceDecimalsOverride !== null ? priceDecimalsOverride : instrument.priceDecimals;

  const activeTemplateSpec = isPro ? activeProfile?.specs[instrument.id] ?? null : null;

  const applyProfileToCalculator = useCallback(
    (profile: AccountProfile, targetInstrument: Instrument) => {
      const spec = profile.specs[targetInstrument.id];
      const nextContract = spec?.contractSize || String(targetInstrument.defaultContractSize);
      const nextDec = spec?.priceDecimals ?? null;
      const effDec = nextDec ?? targetInstrument.priceDecimals;
      const nextPip =
        spec?.pipSize || formatPriceString(targetInstrument.pipSize, targetInstrument.priceDecimals);

      setPriceDecimalsOverride(nextDec);

      lastSavedAccountKeyRef.current = `${profile.id}|${profile.accountCurrency}|${profile.accountBalance}|${profile.riskMode}|${profile.riskValue}`;
      lastSavedSpecKeyRef.current = `${profile.id}|${targetInstrument.id}|${nextContract}|${nextPip}|${nextDec ?? ''}`;

      manualConversionRef.current = false;
      setInput((prev) => {
        const conv = getPreferredConversionConvention(
          targetInstrument.quoteCurrency,
          profile.accountCurrency,
        );
        const derived =
          deriveConversionRateFromUsdMatrix(
            usdRates,
            targetInstrument.quoteCurrency,
            profile.accountCurrency,
            conv,
          ) ?? 1;

        return {
          ...prev,
          accountCurrency: profile.accountCurrency,
          accountBalance: profile.accountBalance,
          riskMode: profile.riskMode,
          riskValue: profile.riskValue,
          contractSize: nextContract,
          pipSize: nextPip,
          conversionConvention: conv,
          conversionRate: formatCompactDecimal(derived, 5),
          entryPrice:
            prev.entryPrice && parseNumericInput(prev.entryPrice)
              ? formatPriceString(parseNumericInput(prev.entryPrice)!.toNumber(), effDec)
              : prev.entryPrice,
        };
      });
    },
    [usdRates],
  );

  // Hydrate calculator whenever Pro user switches active profile tab or active profile first loads
  const lastHydratedProfileIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isPro || !activeProfile) {
      lastHydratedProfileIdRef.current = null;
      setPriceDecimalsOverride(null);
      return;
    }
    if (lastHydratedProfileIdRef.current !== activeProfile.id) {
      lastHydratedProfileIdRef.current = activeProfile.id;
      applyProfileToCalculator(activeProfile, instrument);
    }
  }, [isPro, activeProfile, instrument, applyProfileToCalculator]);

  // Dynamic cloud auto-save for active Pro profile account fields (balance, currency, risk)
  useEffect(() => {
    if (!isPro || !activeProfile) return;
    const balDec = parseNumericInput(input.accountBalance);
    const riskDec = parseNumericInput(input.riskValue);
    if (!balDec || balDec.lte(0) || !riskDec || riskDec.lte(0)) return;

    const cleanBalance = balDec.toString();
    const cleanRisk = riskDec.toString();
    const key = `${activeProfile.id}|${input.accountCurrency}|${cleanBalance}|${input.riskMode}|${cleanRisk}`;
    if (key === lastSavedAccountKeyRef.current) return;

    const timer = window.setTimeout(() => {
      lastSavedAccountKeyRef.current = key;
      void updateProfile(activeProfile.id, {
        accountCurrency: input.accountCurrency,
        accountBalance: cleanBalance,
        riskMode: input.riskMode,
        riskValue: cleanRisk,
      }).catch(() => {
        // syncStatus already shows error cleanly
      });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    isPro,
    activeProfile,
    input.accountCurrency,
    input.accountBalance,
    input.riskMode,
    input.riskValue,
    updateProfile,
  ]);

  // Dynamic cloud auto-save for per-instrument specs (contractSize, pipSize, priceDecimals) in active Pro profile
  useEffect(() => {
    if (!isPro || !activeProfile) return;
    const contractDec = parseNumericInput(input.contractSize);
    const pipDec = parseNumericInput(input.pipSize);
    if (!contractDec || contractDec.lte(0) || !pipDec || pipDec.lte(0)) return;

    const cleanContract = contractDec.toString();
    const cleanPip = pipDec.toFixed();
    const key = `${activeProfile.id}|${instrument.id}|${cleanContract}|${cleanPip}|${priceDecimalsOverride ?? ''}`;
    if (key === lastSavedSpecKeyRef.current) return;

    // Avoid persisting unmodified default specs unless the user explicitly changed them
    const defaultPipStr = formatPriceString(instrument.pipSize, instrument.priceDecimals);
    const matchesDefault =
      cleanContract === String(instrument.defaultContractSize) &&
      cleanPip === defaultPipStr &&
      priceDecimalsOverride === null;
    if (matchesDefault && !activeProfile.specs[instrument.id]) {
      lastSavedSpecKeyRef.current = key;
      return;
    }

    const timer = window.setTimeout(() => {
      lastSavedSpecKeyRef.current = key;
      void saveInstrumentSpec(activeProfile.id, instrument.id, {
        contractSize: cleanContract,
        pipSize: cleanPip,
        priceDecimals: priceDecimalsOverride,
      }).catch(() => {
        // handled via syncStatus
      });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [
    isPro,
    activeProfile,
    instrument,
    input.contractSize,
    input.pipSize,
    priceDecimalsOverride,
    saveInstrumentSpec,
  ]);

  const handleSelectProfile = useCallback(
    (profile: AccountProfile) => {
      setActiveProfileId(profile.id);
      lastHydratedProfileIdRef.current = profile.id;
      applyProfileToCalculator(profile, instrument);
    },
    [setActiveProfileId, applyProfileToCalculator, instrument],
  );

  const handleResetTemplateSpec = useCallback(() => {
    if (!isPro || !activeProfile) return;
    const defaultContract = String(instrument.defaultContractSize);
    const defaultPip = formatPriceString(instrument.pipSize, instrument.priceDecimals);
    setPriceDecimalsOverride(null);
    lastSavedSpecKeyRef.current = `${activeProfile.id}|${instrument.id}|${defaultContract}|${defaultPip}|`;
    setInput((prev) => ({
      ...prev,
      contractSize: defaultContract,
      pipSize: defaultPip,
    }));
    void resetInstrumentSpec(activeProfile.id, instrument.id).catch(() => {});
  }, [isPro, activeProfile, instrument, resetInstrumentSpec]);

  const t = useMemo(() => getDictionary(locale), [locale]);

  // Update document language and title per active route
  useEffect(() => {
    document.documentElement.lang = locale;
    const isRu = locale === 'ru';
    if (activePage === 'pricing') {
      document.title = isRu ? 'Тарифы · LotMetric Pro' : 'Pricing · LotMetric Pro';
    } else if (activePage === 'terms') {
      document.title = isRu ? 'Условия использования · LotMetric' : 'Terms of Service · LotMetric';
    } else if (activePage === 'privacy') {
      document.title = isRu ? 'Политика конфиденциальности · LotMetric' : 'Privacy Policy · LotMetric';
    } else if (activePage === 'refund') {
      document.title = isRu ? 'Политика возврата · LotMetric' : 'Refund Policy · LotMetric';
    } else if (activePage === 'guide') {
      document.title = isRu ? 'Справочник и примеры · LotMetric' : 'Guide & Examples · LotMetric';
    } else {
      document.title = `${instrument.displaySymbol} · ${t.meta.title}`;
    }
  }, [locale, activePage, instrument.displaySymbol, t.meta.title]);

  // Persist user preferences in localStorage
  useEffect(() => {
    saveStoredPrefs({
      locale,
      accountCurrency: input.accountCurrency,
      accountBalance: input.accountBalance,
      favorites,
      recents,
    });
  }, [locale, input.accountCurrency, input.accountBalance, favorites, recents]);

  // Keep clean URL query params in sync (?s=EUR.USD&acct=USD) on the Calculator view only
  useEffect(() => {
    if (typeof window === 'undefined' || activePage !== 'calculator') return;
    const params = new URLSearchParams(window.location.search);
    params.set('s', instrument.urlSlug);
    params.set('acct', input.accountCurrency);
    const nextUrl = `/?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activePage, instrument.urlSlug, input.accountCurrency]);

  // Global "/" shortcut to open Symbol Search Modal
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      event.preventDefault();
      setSymbolModalOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load USD FX/Crypto rate matrix on startup
  useEffect(() => {
    let active = true;
    fetchUsdRateMatrix().then((matrix) => {
      if (!active) return;
      setUsdRates(matrix.rates);
      if (!manualConversionRef.current) {
        setInput((prev) => {
          if (prev.quoteCurrency === prev.accountCurrency) return prev;
          const derived = deriveConversionRateFromUsdMatrix(
            matrix.rates,
            prev.quoteCurrency,
            prev.accountCurrency,
            prev.conversionConvention,
          );
          if (!derived) return prev;
          return { ...prev, conversionRate: formatCompactDecimal(derived, 5) };
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const applyLiveEntryPrice = useCallback(
    (
      livePrice: number,
      targetInstrument: Instrument,
      preserveUserBracket: boolean,
    ) => {
      if (!Number.isFinite(livePrice) || livePrice <= 0) return;

      setInput((prev) => {
        const nextEntryDec = new Decimal(livePrice);
        const formattedEntry = formatPriceString(livePrice, targetInstrument.priceDecimals);
        const oldEntryDec = parseNumericInput(prev.entryPrice);
        const oldSlDec = parseNumericInput(prev.stopLossPrice);
        const pipDec = parseNumericInput(prev.pipSize) ?? new Decimal(targetInstrument.pipSize);

        let nextSl = defaultStopLossPriceFor(livePrice, targetInstrument, prev.direction);
        if (prev.stopLossMode === 'pips') {
          const slPipsDec = parseNumericInput(prev.stopLossPips);
          if (slPipsDec && slPipsDec.gt(0) && pipDec.gt(0)) {
            const dist = slPipsDec.mul(pipDec);
            const shiftedSl =
              prev.direction === 'long' ? nextEntryDec.minus(dist) : nextEntryDec.plus(dist);
            if (shiftedSl.gt(0)) {
              nextSl = formatPriceString(shiftedSl.toNumber(), targetInstrument.priceDecimals);
            }
          }
        } else if (
          preserveUserBracket &&
          oldEntryDec &&
          oldEntryDec.gt(0) &&
          oldSlDec &&
          oldSlDec.gt(0) &&
          !oldEntryDec.eq(oldSlDec)
        ) {
          const slOffset = oldSlDec.minus(oldEntryDec);
          const shiftedSl = nextEntryDec.plus(slOffset);
          if (shiftedSl.gt(0)) {
            nextSl = formatPriceString(shiftedSl.toNumber(), targetInstrument.priceDecimals);
          }
        }

        let nextTpPrice = prev.takeProfitPrice;
        if (
          preserveUserBracket &&
          prev.takeProfitEnabled &&
          prev.takeProfitMode === 'price' &&
          oldEntryDec &&
          oldEntryDec.gt(0)
        ) {
          const oldTpDec = parseNumericInput(prev.takeProfitPrice);
          if (oldTpDec && oldTpDec.gt(0) && !oldTpDec.eq(oldEntryDec)) {
            const tpOffset = oldTpDec.minus(oldEntryDec);
            const shiftedTp = nextEntryDec.plus(tpOffset);
            if (shiftedTp.gt(0)) {
              nextTpPrice = formatPriceString(shiftedTp.toNumber(), targetInstrument.priceDecimals);
            }
          }
        }

        const nextConvRate =
          targetInstrument.quoteCurrency !== prev.accountCurrency &&
          !manualConversionRef.current
            ? (() => {
                // If instrument itself is the conversion pair (e.g. USD/JPY on USD acct), use live quote!
                if (
                  targetInstrument.baseCurrency === prev.accountCurrency &&
                  targetInstrument.quoteCurrency === prev.quoteCurrency &&
                  prev.conversionConvention === 'account-to-quote'
                ) {
                  return formatCompactDecimal(livePrice, 5);
                }
                const derived = deriveConversionRateFromUsdMatrix(
                  usdRates,
                  targetInstrument.quoteCurrency,
                  prev.accountCurrency,
                  prev.conversionConvention,
                );
                return derived ? formatCompactDecimal(derived, 5) : prev.conversionRate;
              })()
            : prev.conversionRate;

        return {
          ...prev,
          entryPrice: formattedEntry,
          stopLossPrice: nextSl,
          takeProfitPrice: nextTpPrice,
          conversionRate: nextConvRate,
        };
      });
    },
    [usdRates],
  );

  // Fetch live instrument quote when instrument changes or user requests explicit sync
  const refreshCurrentQuote = useCallback(
    async (targetInstrument: Instrument, force = false, forceSyncEntry = false) => {
      setLoadingQuote(true);
      const q = await fetchInstrumentQuote(targetInstrument, usdRates, force);
      let effectiveQuote = q;
      const chartSnap = latestChartPriceRef.current;
      if (
        q.freshness === 'fallback' &&
        chartSnap &&
        chartSnap.instrumentId === targetInstrument.id &&
        Number.isFinite(chartSnap.price) &&
        chartSnap.price > 0
      ) {
        effectiveQuote = {
          ...q,
          price: chartSnap.price,
          freshness: 'cached',
        };
      }
      setQuote(effectiveQuote);
      setLoadingQuote(false);

      if (forceSyncEntry || !manualEntryRef.current) {
        applyLiveEntryPrice(effectiveQuote.price, targetInstrument, forceSyncEntry);
        if (forceSyncEntry) {
          setEntrySyncNonce((n) => n + 1);
        }
      }
    },
    [usdRates, applyLiveEntryPrice],
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingQuote(true);

    fetchInstrumentQuote(instrument, usdRates, false).then((q) => {
      if (cancelled) return;
      setQuote(q);
      setLoadingQuote(false);

      if (!manualEntryRef.current) {
        setInput((prev) => {
          const formattedEntry = formatPriceString(q.price, instrument.priceDecimals);
          const nextSl = defaultStopLossPriceFor(q.price, instrument, prev.direction);

          let nextConv = prev.conversionRate;
          if (
            instrument.quoteCurrency !== prev.accountCurrency &&
            !manualConversionRef.current
          ) {
            if (
              instrument.baseCurrency === prev.accountCurrency &&
              instrument.quoteCurrency === prev.quoteCurrency &&
              prev.conversionConvention === 'account-to-quote'
            ) {
              nextConv = formatCompactDecimal(q.price, 5);
            } else {
              const derived = deriveConversionRateFromUsdMatrix(
                usdRates,
                instrument.quoteCurrency,
                prev.accountCurrency,
                prev.conversionConvention,
              );
              if (derived) nextConv = formatCompactDecimal(derived, 5);
            }
          }

          return {
            ...prev,
            entryPrice: formattedEntry,
            stopLossPrice: nextSl,
            conversionRate: nextConv,
          };
        });
      }
    });

    // Live WebSocket stream for Binance Crypto instruments; 12s live auto-polling during market hours for non-crypto
    let unsubscribe = () => {};
    let pollTimer: number | null = null;

    if (instrument.quoteSource === 'binance' && instrument.binanceSymbol) {
      unsubscribe = subscribeCryptoLiveStream(
        instrument.binanceSymbol,
        (livePrice, changePercent) => {
          if (cancelled) return;
          setQuote({
            instrumentId: instrument.id,
            price: livePrice,
            changePercent,
            timestamp: Date.now(),
            freshness: 'live',
            provider: 'Binance WS',
          });
        },
      );
    } else if (!isTraditionalMarketClosedWeekend()) {
      pollTimer = window.setInterval(() => {
        if (cancelled || document.visibilityState !== 'visible') return;
        fetchInstrumentQuote(instrument, usdRates, true).then((liveQ) => {
          if (!cancelled) setQuote(liveQ);
        });
      }, 12_000);
    }

    return () => {
      cancelled = true;
      unsubscribe();
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [instrument, usdRates]);

  // Pure Decimal.js position size calculation
  const result = useMemo(() => calculatePositionSize(input), [input]);

  // Derived numeric price levels to overlay directly on the live candlestick chart
  const chartLevels = useMemo(() => {
    const entryDec = parseNumericInput(input.entryPrice);
    const entryLevel = entryDec && entryDec.gt(0) ? entryDec.toNumber() : null;

    let stopLossLevel: number | null = null;
    if (input.stopLossMode === 'price') {
      const slDec = parseNumericInput(input.stopLossPrice);
      stopLossLevel = slDec && slDec.gt(0) ? slDec.toNumber() : null;
    } else if (entryDec && entryDec.gt(0) && result.valid) {
      const slCalc =
        result.direction === 'long'
          ? entryDec.minus(result.stopLossDistance)
          : entryDec.plus(result.stopLossDistance);
      stopLossLevel = slCalc.gt(0) ? slCalc.toNumber() : null;
    }

    const takeProfitLevel =
      result.valid && result.takeProfit.enabled && result.takeProfit.valid
        ? result.takeProfit.targetPrice
        : null;
    const rrLabel =
      result.valid &&
      result.takeProfit.enabled &&
      result.takeProfit.valid &&
      result.takeProfit.rrRatio !== null
        ? `1:${Number(result.takeProfit.rrRatio.toFixed(2))}`
        : null;

    return { entryLevel, stopLossLevel, takeProfitLevel, rrLabel };
  }, [input.entryPrice, input.stopLossMode, input.stopLossPrice, result]);

  const handleSelectInstrument = useCallback(
    (next: Instrument) => {
      manualEntryRef.current = false;
      manualConversionRef.current = false;
      setInstrument(next);
      setRecents((prev) => [next.id, ...prev.filter((id) => id !== next.id)].slice(0, 8));

      const spec = isPro ? activeProfile?.specs[next.id] : undefined;
      const nextContract = spec?.contractSize || String(next.defaultContractSize);
      const nextDec = spec?.priceDecimals ?? null;
      const effDec = nextDec ?? next.priceDecimals;
      const nextPip = spec?.pipSize || formatPriceString(next.pipSize, next.priceDecimals);

      setPriceDecimalsOverride(nextDec);
      if (isPro && activeProfile) {
        lastSavedSpecKeyRef.current = `${activeProfile.id}|${next.id}|${nextContract}|${nextPip}|${nextDec ?? ''}`;
      }

      setInput((prev) => {
        const conv = getPreferredConversionConvention(
          next.quoteCurrency,
          prev.accountCurrency,
        );
        const derived =
          deriveConversionRateFromUsdMatrix(
            usdRates,
            next.quoteCurrency,
            prev.accountCurrency,
            conv,
          ) ?? 1;

        return {
          ...prev,
          stopLossMode: next.defaultStopLossMode,
          stopLossPips: String(next.defaultStopLossPips),
          entryPrice: formatPriceString(next.fallbackPrice, effDec),
          stopLossPrice: defaultStopLossPriceFor(next.fallbackPrice, next, 'long'),
          pipSize: nextPip,
          contractSize: nextContract,
          quoteCurrency: next.quoteCurrency,
          conversionConvention: conv,
          conversionRate: formatCompactDecimal(derived, 5),
          direction: 'long',
          takeProfitMode: 'rr',
        };
      });
    },
    [usdRates, isPro, activeProfile],
  );

  const handleChangeAccountCurrency = useCallback(
    (code: string) => {
      manualConversionRef.current = false;
      setInput((prev) => {
        const conv = getPreferredConversionConvention(instrument.quoteCurrency, code);
        let derived = deriveConversionRateFromUsdMatrix(
          usdRates,
          instrument.quoteCurrency,
          code,
          conv,
        );
        if (
          instrument.baseCurrency === code &&
          instrument.quoteCurrency !== code &&
          conv === 'account-to-quote' &&
          quote?.price
        ) {
          derived = quote.price;
        }
        return {
          ...prev,
          accountCurrency: code,
          conversionConvention: conv,
          conversionRate: formatCompactDecimal(derived ?? 1, 5),
        };
      });
    },
    [instrument, usdRates, quote?.price],
  );

  const handleChangeStopLossMode = useCallback(
    (nextMode: StopLossMode) => {
      setInput((prev) => {
        if (prev.stopLossMode === nextMode) return prev;
        const pipDec = parseNumericInput(prev.pipSize) ?? new Decimal(instrument.pipSize);

        if (nextMode === 'price') {
          const entryDec =
            parseNumericInput(prev.entryPrice) ??
            new Decimal(quote?.price ?? instrument.fallbackPrice);
          const pipsDec =
            parseNumericInput(prev.stopLossPips) ??
            new Decimal(instrument.defaultStopLossPips);
          const dist = pipsDec.mul(pipDec);
          const slPriceDec =
            prev.direction === 'long' ? entryDec.minus(dist) : entryDec.plus(dist);
          const safeSl = slPriceDec.gt(0)
            ? slPriceDec.toNumber()
            : entryDec.mul(0.98).toNumber();

          return {
            ...prev,
            stopLossMode: 'price',
            entryPrice: formatPriceString(entryDec.toNumber(), instrument.priceDecimals),
            stopLossPrice: formatPriceString(safeSl, instrument.priceDecimals),
          };
        }

        // Switching Price -> Pips: derive exact pips from current Entry & SL
        const entryDec = parseNumericInput(prev.entryPrice);
        const slDec = parseNumericInput(prev.stopLossPrice);
        let derivedPips = prev.stopLossPips;
        if (entryDec && slDec && pipDec.gt(0) && !entryDec.eq(slDec)) {
          derivedPips = formatCompactDecimal(
            entryDec.minus(slDec).abs().div(pipDec).toNumber(),
            2,
          );
        }
        return {
          ...prev,
          stopLossMode: 'pips',
          stopLossPips: derivedPips,
          direction: entryDec && slDec ? (entryDec.gt(slDec) ? 'long' : 'short') : prev.direction,
        };
      });
    },
    [instrument, quote?.price],
  );

  const handleChangeDirection = useCallback(
    (dir: TradeDirection) => {
      setInput((prev) => {
        if (prev.stopLossMode === 'price') {
          const entryDec = parseNumericInput(prev.entryPrice);
          const slDec = parseNumericInput(prev.stopLossPrice);
          if (entryDec && slDec && !entryDec.eq(slDec)) {
            const dist = entryDec.minus(slDec).abs();
            const mirroredSl = dir === 'long' ? entryDec.minus(dist) : entryDec.plus(dist);
            if (mirroredSl.gt(0)) {
              return {
                ...prev,
                direction: dir,
                stopLossPrice: formatPriceString(
                  mirroredSl.toNumber(),
                  instrument.priceDecimals,
                ),
              };
            }
          }
        }
        return { ...prev, direction: dir };
      });
    },
    [instrument.priceDecimals],
  );

  const handleUpdateField = useCallback(
    <K extends keyof CalculationInput>(field: K, value: CalculationInput[K]) => {
      if (field === 'entryPrice' || field === 'stopLossPrice') {
        manualEntryRef.current = true;
      }
      if (field === 'conversionRate') {
        manualConversionRef.current = true;
      }
      setInput((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const handleChangeRiskMode = useCallback(
    (nextMode: RiskMode) => {
      setInput((prev) => {
        if (prev.riskMode === nextMode) return prev;
        const balance = parseNumericInput(prev.accountBalance);
        const currentVal = parseNumericInput(prev.riskValue);

        if (balance && balance.gt(0) && currentVal && currentVal.gt(0)) {
          if (nextMode === 'money') {
            const money = balance.mul(currentVal).div(100);
            return {
              ...prev,
              riskMode: 'money',
              riskValue: formatCompactDecimal(money.toNumber(), 2),
            };
          }
          const pct = currentVal.div(balance).mul(100);
          return {
            ...prev,
            riskMode: 'percent',
            riskValue: formatCompactDecimal(pct.toNumber(), 2),
          };
        }
        return { ...prev, riskMode: nextMode };
      });
    },
    [],
  );

  const handleChangeTakeProfitMode = useCallback(
    (nextMode: TakeProfitMode) => {
      setInput((prev) => {
        if (prev.takeProfitMode === nextMode) return prev;
        if (nextMode === 'price' && result.valid && result.takeProfit.targetPrice !== null) {
          return {
            ...prev,
            takeProfitMode: 'price',
            takeProfitPrice: formatPriceString(
              result.takeProfit.targetPrice,
              instrument.priceDecimals,
            ),
          };
        }
        if (
          nextMode === 'rr' &&
          result.valid &&
          result.takeProfit.valid &&
          result.takeProfit.rrRatio !== null
        ) {
          return {
            ...prev,
            takeProfitMode: 'rr',
            takeProfitRR: formatCompactDecimal(Math.max(0.01, result.takeProfit.rrRatio), 2),
          };
        }
        return { ...prev, takeProfitMode: nextMode };
      });
    },
    [instrument.priceDecimals, result],
  );

  const handleSyncEntryFromLive = useCallback(() => {
    manualEntryRef.current = false;
    // Immediately snap to the current known quote (or latest live candle) for zero-latency feedback,
    // then refresh fresh upstream quote with force=true and forceSyncEntry=true
    const chartSnap = latestChartPriceRef.current;
    const immediatePrice =
      quote && quote.instrumentId === instrument.id && quote.freshness !== 'fallback'
        ? quote.price
        : chartSnap && chartSnap.instrumentId === instrument.id
          ? chartSnap.price
          : null;
    if (immediatePrice !== null && Number.isFinite(immediatePrice) && immediatePrice > 0) {
      applyLiveEntryPrice(immediatePrice, instrument, true);
      setEntrySyncNonce((n) => n + 1);
    }
    refreshCurrentQuote(instrument, true, true);
  }, [instrument, quote, applyLiveEntryPrice, refreshCurrentQuote]);

  const handleLatestCandlePrice = useCallback((instrumentId: string, price: number) => {
    if (Number.isFinite(price) && price > 0) {
      latestChartPriceRef.current = { instrumentId, price };
    }
  }, []);

  const handleSyncConversionRate = useCallback(async () => {
    manualConversionRef.current = false;
    const matrix = await fetchUsdRateMatrix(true);
    setUsdRates(matrix.rates);
    setInput((prev) => {
      const derived = deriveConversionRateFromUsdMatrix(
        matrix.rates,
        instrument.quoteCurrency,
        prev.accountCurrency,
        prev.conversionConvention,
      );
      if (!derived) return prev;
      return { ...prev, conversionRate: formatCompactDecimal(derived, 5) };
    });
  }, [instrument.quoteCurrency]);

  const handleFlipConversionConvention = useCallback(() => {
    setInput((prev) => {
      const nextConv =
        prev.conversionConvention === 'quote-to-account'
          ? 'account-to-quote'
          : 'quote-to-account';
      const current = parseNumericInput(prev.conversionRate);
      const inverted =
        current && current.gt(0) ? new Decimal(1).div(current).toNumber() : 1;
      return {
        ...prev,
        conversionConvention: nextConv,
        conversionRate: formatCompactDecimal(inverted, 5),
      };
    });
  }, []);

  const handleReset = useCallback(() => {
    manualEntryRef.current = false;
    manualConversionRef.current = false;
    const livePrice = quote?.price ?? instrument.fallbackPrice;
    const conv = getPreferredConversionConvention(
      instrument.quoteCurrency,
      input.accountCurrency,
    );
    const derived =
      deriveConversionRateFromUsdMatrix(
        usdRates,
        instrument.quoteCurrency,
        input.accountCurrency,
        conv,
      ) ?? 1;

    setInput({
      accountBalance: SITE_CONFIG.defaultBalance,
      riskMode: 'percent',
      riskValue: SITE_CONFIG.defaultRiskPercent,
      stopLossMode: instrument.defaultStopLossMode,
      stopLossPips: String(instrument.defaultStopLossPips),
      entryPrice: formatPriceString(livePrice, instrument.priceDecimals),
      stopLossPrice: defaultStopLossPriceFor(livePrice, instrument, 'long'),
      pipSize: formatPriceString(instrument.pipSize, instrument.priceDecimals),
      contractSize: String(instrument.defaultContractSize),
      quoteCurrency: instrument.quoteCurrency,
      accountCurrency: input.accountCurrency,
      conversionRate: formatCompactDecimal(derived, 5),
      conversionConvention: conv,
      direction: 'long',
      takeProfitEnabled: true,
      takeProfitMode: 'rr',
      takeProfitRR: '2',
      takeProfitPrice: formatPriceString(livePrice * 1.02, instrument.priceDecimals),
    });
  }, [instrument, quote?.price, input.accountCurrency, usdRates]);

  const handleLoadExample = useCallback(
    (example: GuideExampleItem) => {
      const target = INSTRUMENT_MAP[example.instrumentId];
      if (!target) return;

      manualEntryRef.current = true;
      manualConversionRef.current = Boolean(example.conversionRate);
      setInstrument(target);
      setRecents((prev) => [target.id, ...prev.filter((id) => id !== target.id)].slice(0, 8));

      const conv =
        example.conversionConvention ??
        getPreferredConversionConvention(target.quoteCurrency, example.accountCurrency);
      const rateStr =
        example.conversionRate ??
        formatCompactDecimal(
          deriveConversionRateFromUsdMatrix(
            usdRates,
            target.quoteCurrency,
            example.accountCurrency,
            conv,
          ) ?? 1,
          5,
        );

      const entryVal = parseNumericInput(example.entryPrice);
      const slVal = parseNumericInput(example.stopLossPrice);
      const inferredDir: TradeDirection =
        entryVal && slVal && slVal.gt(entryVal) ? 'short' : 'long';

      setInput({
        accountBalance: example.accountBalance,
        riskMode: example.riskMode,
        riskValue: example.riskValue,
        stopLossMode: example.stopLossMode,
        stopLossPips: example.stopLossPips,
        entryPrice: example.entryPrice,
        stopLossPrice: example.stopLossPrice,
        pipSize: formatPriceString(target.pipSize, target.priceDecimals),
        contractSize: example.contractSize,
        quoteCurrency: target.quoteCurrency,
        accountCurrency: example.accountCurrency,
        conversionRate: rateStr,
        conversionConvention: conv,
        direction: inferredDir,
        takeProfitEnabled: example.takeProfitEnabled,
        takeProfitMode: 'rr',
        takeProfitRR: example.takeProfitRR,
        takeProfitPrice: example.entryPrice,
      });

      navigate('/');
    },
    [usdRates, navigate],
  );

  const handleToggleFavorite = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  // Interactive chart dragging for Entry supporting 2 active movement modes:
  // - 'fixed-distance': moves Entry + SL + TP rigidly together (distances, lots & R:R stay invariant)
  // - 'within-bounds': slides Entry strictly between fixed SL & TP (recalculates stop pips, lots, units & R:R)
  const handleDragEntry = useCallback(
    (rawPrice: number, mode: Exclude<EntryDragMode, 'locked'>) => {
      if (!Number.isFinite(rawPrice) || rawPrice <= 0) return;
      manualEntryRef.current = true;

      setInput((prev) => {
        const oldEntryDec = parseNumericInput(prev.entryPrice);
        if (!oldEntryDec || oldEntryDec.lte(0)) {
          return {
            ...prev,
            entryPrice: formatPriceString(rawPrice, instrument.priceDecimals),
          };
        }

        const currentCalc = calculatePositionSize(prev);
        const dir: TradeDirection = currentCalc.valid ? currentCalc.direction : prev.direction;
        const pipDec = parseNumericInput(prev.pipSize) ?? new Decimal(instrument.pipSize);
        const minTick = new Decimal(1).div(new Decimal(10).pow(instrument.priceDecimals));
        const minStep = pipDec.gt(0) ? pipDec : minTick;

        // Current effective SL & TP prices on chart
        let currentSlDec: Decimal | null = null;
        if (prev.stopLossMode === 'price') {
          const parsed = parseNumericInput(prev.stopLossPrice);
          if (parsed && parsed.gt(0)) currentSlDec = parsed;
        } else {
          const slPipsDec = parseNumericInput(prev.stopLossPips);
          if (slPipsDec && slPipsDec.gt(0)) {
            const dist = slPipsDec.mul(pipDec);
            const candidate = dir === 'long' ? oldEntryDec.minus(dist) : oldEntryDec.plus(dist);
            if (candidate.gt(0)) currentSlDec = candidate;
          }
        }

        let currentTpDec: Decimal | null = null;
        if (prev.takeProfitEnabled) {
          if (currentCalc.valid && currentCalc.takeProfit.targetPrice !== null) {
            currentTpDec = new Decimal(currentCalc.takeProfit.targetPrice);
          } else {
            const parsed = parseNumericInput(prev.takeProfitPrice);
            if (parsed && parsed.gt(0)) currentTpDec = parsed;
          }
        }

        // MODE 3: Move Entry strictly inside fixed SL and TP levels (SL & TP do not move)
        if (mode === 'within-bounds') {
          let nextEntryDec = new Decimal(rawPrice);

          if (currentSlDec && currentTpDec) {
            const lowBound = Decimal.min(currentSlDec, currentTpDec).plus(minStep);
            const highBound = Decimal.max(currentSlDec, currentTpDec).minus(minStep);
            if (lowBound.gt(highBound)) return prev;
            nextEntryDec = Decimal.min(Decimal.max(nextEntryDec, lowBound), highBound);
          } else if (currentSlDec) {
            if (dir === 'long') {
              nextEntryDec = Decimal.max(nextEntryDec, currentSlDec.plus(minStep));
            } else {
              const upper = currentSlDec.minus(minStep);
              if (upper.lte(0)) return prev;
              nextEntryDec = Decimal.min(nextEntryDec, upper);
            }
          }

          if (nextEntryDec.lte(0)) return prev;

          const nextEntryStr = formatPriceString(nextEntryDec.toNumber(), instrument.priceDecimals);
          const nextSlStr = currentSlDec
            ? formatPriceString(currentSlDec.toNumber(), instrument.priceDecimals)
            : prev.stopLossPrice;
          const nextSlDist = currentSlDec ? nextEntryDec.minus(currentSlDec).abs() : null;
          const nextSlPips =
            nextSlDist && pipDec.gt(0)
              ? formatCompactDecimal(nextSlDist.div(pipDec).toNumber(), 1)
              : prev.stopLossPips;

          let nextTpStr = prev.takeProfitPrice;
          let nextTpRR = prev.takeProfitRR;
          if (prev.takeProfitEnabled && currentTpDec && nextSlDist && nextSlDist.gt(0)) {
            const nextTpDist = currentTpDec.minus(nextEntryDec).abs();
            const computedRR = Math.max(0.01, nextTpDist.div(nextSlDist).toNumber());
            nextTpStr = formatPriceString(currentTpDec.toNumber(), instrument.priceDecimals);
            nextTpRR = formatCompactDecimal(computedRR, 2);
          }

          // Preserve takeProfitMode (rr or price) while syncing both R:R and TP price cleanly
          return {
            ...prev,
            entryPrice: nextEntryStr,
            stopLossPrice: nextSlStr,
            stopLossPips: nextSlPips,
            takeProfitPrice: nextTpStr,
            takeProfitRR: nextTpRR,
          };
        }

        // MODE 2: Fixed distance from Entry to SL and TP (rigid bracket translation; R:R invariant)
        const slOffset = currentSlDec ? currentSlDec.minus(oldEntryDec) : null;
        const tpOffset = currentTpDec ? currentTpDec.minus(oldEntryDec) : null;

        let minAllowedEntry = minTick;
        if (slOffset && slOffset.lt(0)) {
          minAllowedEntry = Decimal.max(minAllowedEntry, slOffset.abs().plus(minTick));
        }
        if (tpOffset && tpOffset.lt(0)) {
          minAllowedEntry = Decimal.max(minAllowedEntry, tpOffset.abs().plus(minTick));
        }

        const nextEntryDec = Decimal.max(new Decimal(rawPrice), minAllowedEntry);
        const nextEntryStr = formatPriceString(nextEntryDec.toNumber(), instrument.priceDecimals);

        const nextSlStr = slOffset
          ? formatPriceString(nextEntryDec.plus(slOffset).toNumber(), instrument.priceDecimals)
          : prev.stopLossPrice;

        const nextTpStr = tpOffset
          ? formatPriceString(nextEntryDec.plus(tpOffset).toNumber(), instrument.priceDecimals)
          : prev.takeProfitPrice;

        return {
          ...prev,
          entryPrice: nextEntryStr,
          stopLossPrice: nextSlStr,
          takeProfitPrice: nextTpStr,
        };
      });
    },
    [instrument.pipSize, instrument.priceDecimals],
  );

  // Interactive chart dragging: sync SL while preserving current takeProfitMode (R:R or TP Price)
  const handleDragStopLoss = useCallback(
    (rawPrice: number) => {
      if (!Number.isFinite(rawPrice) || rawPrice <= 0) return;
      manualEntryRef.current = true;

      setInput((prev) => {
        const entryDec = parseNumericInput(prev.entryPrice);
        const pipDec = parseNumericInput(prev.pipSize) ?? new Decimal(instrument.pipSize);
        const minStep = pipDec.gt(0)
          ? pipDec
          : new Decimal(1).div(new Decimal(10).pow(instrument.priceDecimals));

        let nextSlDec = new Decimal(rawPrice);
        let nextDirection: TradeDirection = prev.direction;

        if (entryDec && entryDec.gt(0)) {
          const diff = entryDec.minus(nextSlDec);
          if (diff.abs().lt(minStep)) {
            nextSlDec =
              prev.direction === 'long' ? entryDec.minus(minStep) : entryDec.plus(minStep);
          }
          if (nextSlDec.lte(0)) return prev;
          nextDirection = nextSlDec.lt(entryDec) ? 'long' : 'short';
        }

        const nextSlStr = formatPriceString(nextSlDec.toNumber(), instrument.priceDecimals);
        const nextSlPips =
          entryDec && entryDec.gt(0) && pipDec.gt(0)
            ? formatCompactDecimal(entryDec.minus(nextSlDec).abs().div(pipDec).toNumber(), 1)
            : prev.stopLossPips;

        // Keep TP pinned at its current chart level and dynamically update BOTH takeProfitRR & takeProfitPrice
        // WITHOUT switching prev.takeProfitMode!
        let nextTpPrice = prev.takeProfitPrice;
        let nextTpRR = prev.takeProfitRR;

        if (prev.takeProfitEnabled && entryDec && entryDec.gt(0)) {
          const currentCalc = calculatePositionSize(prev);
          const currentTpPrice = currentCalc.valid ? currentCalc.takeProfit.targetPrice : null;
          const newSlDist = entryDec.minus(nextSlDec).abs();

          if (currentTpPrice !== null && Number.isFinite(currentTpPrice) && newSlDist.gt(0)) {
            const tpOnProfitSide =
              nextDirection === 'long'
                ? currentTpPrice > entryDec.toNumber()
                : currentTpPrice < entryDec.toNumber();

            if (tpOnProfitSide) {
              const tpDist = new Decimal(currentTpPrice).minus(entryDec).abs();
              const computedRR = Math.max(0.01, tpDist.div(newSlDist).toNumber());
              nextTpPrice = formatPriceString(currentTpPrice, instrument.priceDecimals);
              nextTpRR = formatCompactDecimal(computedRR, 2);
            } else {
              // If SL crossed Entry flipping Long <-> Short, mirror TP cleanly onto the new profit side
              const rrFallback = parseNumericInput(prev.takeProfitRR) ?? new Decimal(2);
              const mirroredTp =
                nextDirection === 'long'
                  ? entryDec.plus(newSlDist.mul(rrFallback))
                  : entryDec.minus(newSlDist.mul(rrFallback));
              if (mirroredTp.gt(0)) {
                nextTpPrice = formatPriceString(mirroredTp.toNumber(), instrument.priceDecimals);
                nextTpRR = formatCompactDecimal(Math.max(0.01, rrFallback.toNumber()), 2);
              }
            }
          }
        }

        return {
          ...prev,
          direction: nextDirection,
          stopLossPrice: nextSlStr,
          stopLossPips: nextSlPips,
          takeProfitPrice: nextTpPrice,
          takeProfitRR: nextTpRR,
        };
      });
    },
    [instrument.pipSize, instrument.priceDecimals],
  );

  // Interactive chart dragging: sync TP while preserving current takeProfitMode (R:R or TP Price)
  const handleDragTakeProfit = useCallback(
    (rawPrice: number) => {
      if (!Number.isFinite(rawPrice) || rawPrice <= 0) return;

      setInput((prev) => {
        const entryDec = parseNumericInput(prev.entryPrice);
        const pipDec = parseNumericInput(prev.pipSize) ?? new Decimal(instrument.pipSize);
        const minStep = pipDec.gt(0)
          ? pipDec
          : new Decimal(1).div(new Decimal(10).pow(instrument.priceDecimals));

        const currentCalc = calculatePositionSize(prev);
        let dir: TradeDirection = currentCalc.valid ? currentCalc.direction : prev.direction;
        if (prev.stopLossMode === 'price' && entryDec) {
          const slDec = parseNumericInput(prev.stopLossPrice);
          if (slDec && !slDec.eq(entryDec)) {
            dir = entryDec.gt(slDec) ? 'long' : 'short';
          }
        }

        let nextTpDec = new Decimal(rawPrice);
        if (entryDec && entryDec.gt(0)) {
          if (dir === 'long' && nextTpDec.lte(entryDec.plus(minStep))) {
            nextTpDec = entryDec.plus(minStep);
          } else if (dir === 'short' && nextTpDec.gte(entryDec.minus(minStep))) {
            nextTpDec = entryDec.minus(minStep);
          }
        }
        if (nextTpDec.lte(0)) return prev;

        // Compute synced R:R from current stop distance so BOTH takeProfitRR and takeProfitPrice stay in sync
        let nextTpRR = prev.takeProfitRR;
        if (entryDec && entryDec.gt(0) && currentCalc.valid && currentCalc.stopLossDistance > 0) {
          const tpDist = nextTpDec.minus(entryDec).abs();
          const computedRR = Math.max(
            0.01,
            tpDist.div(new Decimal(currentCalc.stopLossDistance)).toNumber(),
          );
          nextTpRR = formatCompactDecimal(computedRR, 2);
        }

        return {
          ...prev,
          takeProfitEnabled: true,
          takeProfitPrice: formatPriceString(nextTpDec.toNumber(), instrument.priceDecimals),
          takeProfitRR: nextTpRR,
        };
      });
    },
    [instrument.pipSize, instrument.priceDecimals],
  );

  return (
    <div className="relative min-h-screen flex flex-col">
      <div className="app-ambient-backdrop" aria-hidden="true" />

      <div className="relative z-10 flex min-h-screen flex-col">
        <Header
          locale={locale}
          onLocaleChange={setLocale}
          activePage={activePage}
          onNavigate={navigate}
          instrument={instrument}
          quote={quote}
          onOpenSymbolModal={() => setSymbolModalOpen(true)}
          onOpenAuth={(mode) => setAuthModalState({ open: true, mode })}
          onOpenUpgrade={() => setUpgradeModalOpen(true)}
          t={t}
        />

        {emailNotice && (
          <div className="mx-auto mt-3 w-full max-w-[1360px] px-4 sm:px-6">
            <div
              className={`flex items-center justify-between gap-3 rounded-[10px] border px-4 py-2 text-xs font-medium ${
                emailNotice === 'verified'
                  ? 'border-[#244439] bg-[#10221C] text-[#7CE0B9]'
                  : 'border-[#5D2938] bg-[#25121B] text-[#F09EA9]'
              }`}
            >
              <span>
                {emailNotice === 'verified'
                  ? locale === 'ru'
                    ? 'Email успешно подтверждён!'
                    : 'Your email address has been verified!'
                  : locale === 'ru'
                    ? 'Ссылка подтверждения недействительна или истекла.'
                    : 'Verification link is invalid or expired.'}
              </span>
              <button
                type="button"
                onClick={clearEmailNotice}
                className="text-xs underline opacity-80 hover:opacity-100"
              >
                {t.footer.close}
              </button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:py-6">
          {activePage === 'calculator' ? (
            <div className="space-y-6">
              {/* Primary 2-column tool workspace: Calculator + Exact-Aligned Sticky Chart */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-6">
                  <CalculatorPanel
                    instrument={instrument}
                    priceDecimals={effectivePriceDecimals}
                    priceDecimalsOverride={priceDecimalsOverride}
                    hasTemplateSpecOverride={Boolean(activeTemplateSpec)}
                    quote={quote}
                    loadingQuote={loadingQuote}
                    input={input}
                    result={result}
                    entryLevel={chartLevels.entryLevel}
                    stopLossLevel={chartLevels.stopLossLevel}
                    dailyDrawdownPct={isPro ? activeProfile?.dailyDrawdownPct ?? '' : ''}
                    isPro={isPro}
                    onSelectProfile={handleSelectProfile}
                    onChangePriceDecimalsOverride={setPriceDecimalsOverride}
                    onResetTemplateSpec={handleResetTemplateSpec}
                    onOpenUpgrade={() => setUpgradeModalOpen(true)}
                    onOpenSymbolModal={() => setSymbolModalOpen(true)}
                    onChangeAccountCurrency={handleChangeAccountCurrency}
                    onChangeStopLossMode={handleChangeStopLossMode}
                    onChangeDirection={handleChangeDirection}
                    onUpdateField={handleUpdateField}
                    onChangeRiskMode={handleChangeRiskMode}
                    onSyncEntryFromLive={handleSyncEntryFromLive}
                    onSyncConversionRate={handleSyncConversionRate}
                    onFlipConversionConvention={handleFlipConversionConvention}
                    onChangeTakeProfitMode={handleChangeTakeProfitMode}
                    onReset={handleReset}
                    locale={locale}
                    t={t}
                  />
                </div>

                <div className="lg:col-span-6 lg:sticky lg:top-[84px]">
                  <TradingViewChart
                    instrument={instrument}
                    quote={quote}
                    loadingQuote={loadingQuote}
                    onRefreshQuote={() => refreshCurrentQuote(instrument, true)}
                    entryLevel={chartLevels.entryLevel}
                    stopLossLevel={chartLevels.stopLossLevel}
                    takeProfitLevel={chartLevels.takeProfitLevel}
                    rrLabel={chartLevels.rrLabel}
                    onDragEntry={handleDragEntry}
                    onDragStopLoss={handleDragStopLoss}
                    onDragTakeProfit={handleDragTakeProfit}
                    onLatestCandlePrice={handleLatestCandlePrice}
                    autoScaleSignal={entrySyncNonce}
                    locale={locale}
                    t={t}
                  />
                </div>
              </div>

              {/* Harmonious display ad slot below primary tool (zero CLS, hidden for Pro & ?clean=1) */}
              <AdSlot variant="leaderboard" config={monetization} isPro={isPro} t={t} />

              {/* Native broker specifications comparison block (hidden for Pro & ?clean=1) */}
              <BrokerComparison config={monetization} isPro={isPro} locale={locale} t={t} />
            </div>
          ) : activePage === 'guide' ? (
            <div className="space-y-6">
              <GuidePanel onLoadExample={handleLoadExample} t={t} />
              <AdSlot variant="leaderboard" config={monetization} isPro={isPro} t={t} />
            </div>
          ) : activePage === 'pricing' ? (
            <PricingPage
              locale={locale}
              onNavigate={navigate}
              onOpenAuth={(mode) => setAuthModalState({ open: true, mode })}
            />
          ) : (
            <LegalPage doc={activePage} locale={locale} onNavigate={navigate} />
          )}
        </main>

        <Footer locale={locale} onNavigate={navigate} t={t} />
      </div>

      <SymbolModal
        open={symbolModalOpen}
        onClose={() => setSymbolModalOpen(false)}
        selectedId={instrument.id}
        onSelect={handleSelectInstrument}
        favorites={favorites}
        onToggleFavorite={handleToggleFavorite}
        recents={recents}
        locale={locale}
        t={t}
      />

      <AuthModal
        open={authModalState.open}
        initialMode={authModalState.mode}
        resetToken={resetTokenFromUrl}
        onClose={() => setAuthModalState((s) => ({ ...s, open: false }))}
        onClearResetToken={clearResetToken}
        locale={locale}
      />

      <UpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        onOpenAuth={(mode) => setAuthModalState({ open: true, mode })}
        onNavigate={navigate}
        locale={locale}
      />
    </div>
  );
}

export default App;
