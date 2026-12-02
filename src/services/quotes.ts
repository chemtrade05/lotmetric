import { ACCOUNT_CURRENCIES } from '../data/currencies';
import type { Instrument, LiveQuote } from '../types/trading';

const QUOTE_CACHE_KEY = 'lotmetric_quote_cache_v1';
const MATRIX_CACHE_KEY = 'lotmetric_fx_matrix_v1';
const QUOTE_TTL_MS = 8_000;
const MATRIX_TTL_MS = 5 * 60_000;

/**
 * Traditional OTC markets (Forex, Metals, Indices, Equities) close Friday 22:00 UTC
 * and reopen Sunday 22:00 UTC. Crypto trades 24/7.
 */
export function isTraditionalMarketClosedWeekend(now = new Date()): boolean {
  const day = now.getUTCDay(); // 0 = Sun, 5 = Fri, 6 = Sat
  const hour = now.getUTCHours();
  if (day === 6) return true;
  if (day === 5 && hour >= 22) return true;
  if (day === 0 && hour < 22) return true;
  return false;
}

interface CachedMatrix {
  rates: Record<string, number>;
  timestamp: number;
  provider: string;
}

const memoryQuotes = new Map<string, LiveQuote>();
let memoryMatrix: CachedMatrix | null = null;

function buildFallbackMatrix(): Record<string, number> {
  return Object.fromEntries(ACCOUNT_CURRENCIES.map((c) => [c.code, c.fallbackPerUsd]));
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

function readLocalQuoteCache(): Record<string, LiveQuote> {
  try {
    const raw = localStorage.getItem(QUOTE_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, LiveQuote>;
  } catch {
    return {};
  }
}

function saveLocalQuoteCache(quote: LiveQuote): void {
  try {
    const existing = readLocalQuoteCache();
    existing[quote.instrumentId] = quote;
    localStorage.setItem(QUOTE_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // ignore storage quota failures
  }
}

export async function fetchUsdRateMatrix(force = false): Promise<{
  rates: Record<string, number>;
  freshness: 'live' | 'cached' | 'fallback';
  timestamp: number;
}> {
  if (!force && memoryMatrix && Date.now() - memoryMatrix.timestamp < MATRIX_TTL_MS) {
    return {
      rates: memoryMatrix.rates,
      freshness: 'live',
      timestamp: memoryMatrix.timestamp,
    };
  }

  const baseRates: Record<string, number> = buildFallbackMatrix();
  let gotLiveFiat = false;

  // 1. Primary open fiat rates (CORS-enabled, zero API key)
  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 5500);
    if (res.ok) {
      const data = (await res.json()) as { result?: string; rates?: Record<string, number> };
      if (data.rates) {
        for (const [code, val] of Object.entries(data.rates)) {
          if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
            baseRates[code.toUpperCase()] = val;
          }
        }
        gotLiveFiat = true;
      }
    }
  } catch {
    // Fallback to jsDelivr CDN open exchange API
    try {
      const res = await fetchWithTimeout(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
        5500,
      );
      if (res.ok) {
        const data = (await res.json()) as { usd?: Record<string, number> };
        if (data.usd) {
          for (const [code, val] of Object.entries(data.usd)) {
            if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
              baseRates[code.toUpperCase()] = val;
            }
          }
          gotLiveFiat = true;
        }
      }
    } catch {
      // keep fallback rates
    }
  }

  // 2. Augment crypto account currencies (BTC, ETH, BNB, SOL) directly from Binance
  const cryptoPairs = [
    { code: 'BTC', symbol: 'BTCUSDT' },
    { code: 'ETH', symbol: 'ETHUSDT' },
    { code: 'BNB', symbol: 'BNBUSDT' },
    { code: 'SOL', symbol: 'SOLUSDT' },
  ];

  try {
    const symbolsParam = encodeURIComponent(JSON.stringify(cryptoPairs.map((p) => p.symbol)));
    const res = await fetchWithTimeout(
      `https://api.binance.com/api/v3/ticker/price?symbols=${symbolsParam}`,
      4500,
    );
    if (res.ok) {
      const arr = (await res.json()) as Array<{ symbol: string; price: string }>;
      for (const item of arr) {
        const match = cryptoPairs.find((p) => p.symbol === item.symbol);
        const priceUsd = Number(item.price);
        if (match && Number.isFinite(priceUsd) && priceUsd > 0) {
          baseRates[match.code] = 1 / priceUsd;
        }
      }
    }
  } catch {
    // ignore crypto matrix enrichment errors
  }

  baseRates.USD = 1;
  baseRates.USDT = 1;
  baseRates.USDC = 1;

  if (gotLiveFiat) {
    const now = Date.now();
    memoryMatrix = { rates: baseRates, timestamp: now, provider: 'open.er-api' };
    try {
      localStorage.setItem(MATRIX_CACHE_KEY, JSON.stringify(memoryMatrix));
    } catch {
      // ignore storage quota errors
    }
    return { rates: baseRates, freshness: 'live', timestamp: now };
  }

  // Check cached localStorage matrix before returning static fallback
  try {
    const cachedRaw = localStorage.getItem(MATRIX_CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw) as CachedMatrix;
      if (cached?.rates) {
        return { rates: { ...baseRates, ...cached.rates }, freshness: 'cached', timestamp: cached.timestamp };
      }
    }
  } catch {
    // ignore
  }

  return { rates: baseRates, freshness: 'fallback', timestamp: Date.now() };
}

async function fetchBinanceQuote(instrument: Instrument): Promise<LiveQuote | null> {
  if (!instrument.binanceSymbol) return null;
  try {
    const res = await fetchWithTimeout(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(instrument.binanceSymbol)}`,
      5000,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { lastPrice?: string; priceChangePercent?: string };
    const price = Number(data.lastPrice);
    const changePercent = Number(data.priceChangePercent);
    if (!Number.isFinite(price) || price <= 0) return null;
    return {
      instrumentId: instrument.id,
      price,
      changePercent: Number.isFinite(changePercent) ? changePercent : undefined,
      timestamp: Date.now(),
      freshness: 'live',
      provider: 'Binance',
    };
  } catch {
    return null;
  }
}

async function fetchGoldApiQuote(instrument: Instrument): Promise<LiveQuote | null> {
  if (!instrument.goldApiSymbol) return null;
  try {
    const res = await fetchWithTimeout(
      `https://api.gold-api.com/price/${encodeURIComponent(instrument.goldApiSymbol)}`,
      5000,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { price?: number; updatedAt?: string };
    if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0) {
      return null;
    }
    return {
      instrumentId: instrument.id,
      price: data.price,
      timestamp: Date.now(),
      freshness: 'live',
      provider: 'Gold-API',
    };
  } catch {
    return null;
  }
}

async function fetchProxyQuote(instrument: Instrument): Promise<LiveQuote | null> {
  const params = new URLSearchParams();
  if (instrument.yahooSymbol) params.set('symbol', instrument.yahooSymbol);
  const tvQuery = instrument.quoteTvSymbol ?? instrument.tradingViewSymbol;
  if (tvQuery) params.set('tv', tvQuery);
  if (instrument.biquoteSymbol) params.set('bq', instrument.biquoteSymbol);
  if (!params.toString()) return null;

  try {
    const res = await fetchWithTimeout(`/api/quote?${params.toString()}`, 6000);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      price?: number;
      changePercent?: number;
      marketTime?: number;
      source?: string;
    };
    if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0) {
      return null;
    }
    return {
      instrumentId: instrument.id,
      price: data.price,
      changePercent: typeof data.changePercent === 'number' ? data.changePercent : undefined,
      timestamp: Date.now(),
      freshness: 'live',
      provider: data.source || 'Market Feed',
    };
  } catch {
    return null;
  }
}

export async function fetchInstrumentQuote(
  instrument: Instrument,
  usdRates?: Record<string, number>,
  force = false,
): Promise<LiveQuote> {
  const cachedMem = memoryQuotes.get(instrument.id);
  if (!force && cachedMem && Date.now() - cachedMem.timestamp < QUOTE_TTL_MS) {
    return cachedMem;
  }

  let live: LiveQuote | null = null;

  if (instrument.quoteSource === 'binance') {
    live = await fetchBinanceQuote(instrument);
    if (!live) live = await fetchProxyQuote(instrument);
  } else if (instrument.quoteSource === 'gold-api') {
    live = await fetchGoldApiQuote(instrument);
    if (!live) live = await fetchProxyQuote(instrument);
  } else {
    live = await fetchProxyQuote(instrument);
    // For Forex pairs, fall back cleanly to open FX rate matrix if Yahoo intraday proxy is unreachable
    if (!live && instrument.category === 'forex' && usdRates) {
      const basePerUsd = instrument.baseCurrency === 'USD' ? 1 : usdRates[instrument.baseCurrency];
      const quotePerUsd = instrument.quoteCurrency === 'USD' ? 1 : usdRates[instrument.quoteCurrency];
      if (basePerUsd && quotePerUsd && basePerUsd > 0 && quotePerUsd > 0) {
        live = {
          instrumentId: instrument.id,
          price: quotePerUsd / basePerUsd,
          timestamp: Date.now(),
          freshness: 'live',
          provider: 'FX Rates',
        };
      }
    }
  }

  if (live) {
    memoryQuotes.set(instrument.id, live);
    saveLocalQuoteCache(live);
    return live;
  }

  // Fallback to localStorage cached quote
  const localCache = readLocalQuoteCache()[instrument.id];
  if (localCache && Number.isFinite(localCache.price) && localCache.price > 0) {
    return { ...localCache, freshness: 'cached' };
  }

  return {
    instrumentId: instrument.id,
    price: instrument.fallbackPrice,
    timestamp: Date.now(),
    freshness: 'fallback',
    provider: 'Reference',
  };
}

/**
 * Opens a lightweight Binance miniTicker WebSocket for sub-second live updates on Crypto instruments.
 */
export function subscribeCryptoLiveStream(
  binanceSymbol: string,
  onTick: (price: number, changePercent?: number) => void,
): () => void {
  if (typeof WebSocket === 'undefined') return () => {};

  const streamName = `${binanceSymbol.toLowerCase()}@miniTicker`;
  let ws: WebSocket | null = null;
  let closed = false;

  try {
    ws = new WebSocket(`wss://stream.binance.com:9443/ws/${streamName}`);
    ws.onmessage = (event) => {
      if (closed) return;
      try {
        const msg = JSON.parse(String(event.data)) as { c?: string; o?: string };
        const closePrice = Number(msg.c);
        const openPrice = Number(msg.o);
        if (Number.isFinite(closePrice) && closePrice > 0) {
          const pct =
            Number.isFinite(openPrice) && openPrice > 0
              ? ((closePrice - openPrice) / openPrice) * 100
              : undefined;
          onTick(closePrice, pct);
        }
      } catch {
        // ignore malformed tick
      }
    };
  } catch {
    return () => {};
  }

  return () => {
    closed = true;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  };
}

export type ChartTimeframe = '15m' | '1h' | '4h' | '1d';

export interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface CandleSeriesResponse {
  candles: CandleBar[];
  isLive: boolean;
  provider: string;
}

const candleCache = new Map<string, { data: CandleSeriesResponse; ts: number }>();
const CANDLE_TTL_MS = 20_000;

function aggregateHourlyTo4h(hourly: CandleBar[]): CandleBar[] {
  const buckets = new Map<number, CandleBar>();
  const step = 4 * 3600;
  for (const bar of hourly) {
    const bucketTime = Math.floor(bar.time / step) * step;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...bar, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

function buildFallbackCandles(
  anchorPrice: number,
  timeframe: ChartTimeframe,
  seedKey: string,
): CandleBar[] {
  const stepSeconds =
    timeframe === '15m' ? 900 : timeframe === '1h' ? 3600 : timeframe === '4h' ? 14400 : 86400;
  const nowSec = Math.floor(Date.now() / 1000 / stepSeconds) * stepSeconds;
  const count = 90;

  let seed = 0;
  for (let i = 0; i < seedKey.length; i++) {
    seed = (seed * 31 + seedKey.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  const volatility = anchorPrice * (timeframe === '1d' ? 0.008 : 0.003);
  const closes: number[] = [anchorPrice];
  for (let i = 1; i < count; i++) {
    const prev = closes[i - 1];
    const delta = (nextRand() - 0.5) * volatility;
    closes.push(Math.max(anchorPrice * 0.5, prev - delta));
  }
  closes.reverse();

  const bars: CandleBar[] = [];
  for (let i = 0; i < count; i++) {
    const close = i === count - 1 ? anchorPrice : closes[i];
    const open = i === 0 ? close * (1 + (nextRand() - 0.5) * 0.002) : bars[i - 1].close;
    const wickScale = volatility * (0.2 + nextRand() * 0.5);
    const high = Math.max(open, close) + wickScale * nextRand();
    const low = Math.max(anchorPrice * 0.1, Math.min(open, close) - wickScale * nextRand());
    bars.push({
      time: nowSec - (count - 1 - i) * stepSeconds,
      open,
      high,
      low,
      close,
    });
  }
  return bars;
}

export async function fetchInstrumentCandles(
  instrument: Instrument,
  timeframe: ChartTimeframe,
  anchorPrice: number,
): Promise<CandleSeriesResponse> {
  const cacheKey = `${instrument.id}:${timeframe}`;
  const cached = candleCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CANDLE_TTL_MS) {
    return cached.data;
  }

  // 1. Direct Binance Klines for Crypto (fast, CORS-open, exact 15m/1h/4h/1d)
  if (instrument.quoteSource === 'binance' && instrument.binanceSymbol) {
    try {
      const res = await fetchWithTimeout(
        `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(instrument.binanceSymbol)}&interval=${timeframe}&limit=150`,
        5500,
      );
      if (res.ok) {
        const raw = (await res.json()) as Array<[number, string, string, string, string]>;
        const candles: CandleBar[] = raw
          .map((row) => ({
            time: Math.floor(row[0] / 1000),
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
          }))
          .filter(
            (b) =>
              Number.isFinite(b.time) &&
              Number.isFinite(b.open) &&
              Number.isFinite(b.high) &&
              Number.isFinite(b.low) &&
              Number.isFinite(b.close),
          );
        if (candles.length >= 10) {
          const response: CandleSeriesResponse = {
            candles,
            isLive: true,
            provider: 'Binance',
          };
          candleCache.set(cacheKey, { data: response, ts: Date.now() });
          return response;
        }
      }
    } catch {
      // fall through to proxy or fallback
    }
  }

  // 2. Broker-grade MT5 candles (Biquote) with Yahoo fallback via /api/quote proxy
  if (instrument.biquoteSymbol || instrument.yahooSymbol) {
    const yahooRange =
      timeframe === '15m'
        ? '5d'
        : timeframe === '1h'
          ? '1mo'
          : timeframe === '4h'
            ? '1mo'
            : '6mo';
    const params = new URLSearchParams({
      interval: timeframe,
      range: yahooRange,
      candles: '1',
    });
    if (instrument.yahooSymbol) params.set('symbol', instrument.yahooSymbol);
    if (instrument.biquoteSymbol) params.set('bq', instrument.biquoteSymbol);

    try {
      const res = await fetchWithTimeout(`/api/quote?${params.toString()}`, 7000);
      if (res.ok) {
        const data = (await res.json()) as { candles?: CandleBar[]; source?: string };
        if (Array.isArray(data.candles) && data.candles.length >= 10) {
          const isMt5 = data.source === 'MT5 Broker Feed';
          const candles =
            !isMt5 && timeframe === '4h' ? aggregateHourlyTo4h(data.candles) : data.candles;
          const response: CandleSeriesResponse = {
            candles,
            isLive: true,
            provider: isMt5 ? 'Market Data Feed' : data.source || 'Market Data Feed',
          };
          candleCache.set(cacheKey, { data: response, ts: Date.now() });
          return response;
        }
      }
    } catch {
      // fall through
    }
  }

  return {
    candles: buildFallbackCandles(anchorPrice, timeframe, `${instrument.id}-${timeframe}`),
    isLive: false,
    provider: 'Reference',
  };
}
