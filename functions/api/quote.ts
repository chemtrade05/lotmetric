interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface QuotePayload {
  symbol: string;
  price: number;
  previousClose?: number;
  changePercent?: number;
  currency?: string;
  marketTime: number;
  source: string;
  candles?: CandleBar[];
}

const SYMBOL_PATTERN = /^[A-Z0-9^.=_-]{1,24}$/;
const TV_SYMBOL_PATTERN = /^[A-Z0-9_]+:[A-Z0-9._!-]{1,20}$/;
const BQ_SYMBOL_PATTERN = /^[A-Z0-9]{2,16}$/;
const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '60m', '1h', '4h', '1d']);
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y']);

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

async function fetchTradingViewScannerQuote(tvSymbol: string): Promise<QuotePayload | null> {
  try {
    const res = await fetch('https://scanner.tradingview.com/global/scan', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      body: JSON.stringify({
        symbols: { tickers: [tvSymbol] },
        columns: ['close', 'change'],
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: Array<{ s: string; d: Array<number | null> }>;
    };
    const row = json.data?.[0];
    const close = row?.d?.[0];
    const change = row?.d?.[1];
    if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) return null;
    const exchange = tvSymbol.split(':')[0] ?? 'TradingView';
    const provider =
      exchange === 'FX' ? 'FXCM' : exchange === 'FOREXCOM' ? 'FOREX.com' : exchange;

    return {
      symbol: tvSymbol,
      price: close,
      changePercent: typeof change === 'number' && Number.isFinite(change) ? change : undefined,
      marketTime: Date.now(),
      source: provider,
    };
  } catch {
    return null;
  }
}

async function fetchBiquoteCandles(
  bqSymbol: string,
  interval: string,
  limit = 180,
): Promise<CandleBar[] | null> {
  const bqInterval =
    interval === '15m' || interval === '1h' || interval === '4h' || interval === '1d'
      ? interval
      : '1h';
  try {
    const res = await fetch(
      `https://biquote.io/api/${encodeURIComponent(bqSymbol)}/ohlc?interval=${bqInterval}&limit=${limit}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Accept: 'application/json',
        },
        cf: {
          cacheTtl: 10,
          cacheEverything: true,
        },
      } as RequestInit,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      bars?: Array<{
        openTime?: string;
        open?: number;
        high?: number;
        low?: number;
        close?: number;
      }>;
    };
    if (!Array.isArray(data.bars) || data.bars.length < 2) return null;

    const parsed: CandleBar[] = [];
    for (const b of data.bars) {
      const ts = b.openTime ? Math.floor(Date.parse(b.openTime) / 1000) : NaN;
      if (
        Number.isFinite(ts) &&
        typeof b.open === 'number' &&
        typeof b.high === 'number' &&
        typeof b.low === 'number' &&
        typeof b.close === 'number' &&
        b.open > 0 &&
        b.high > 0 &&
        b.low > 0 &&
        b.close > 0
      ) {
        parsed.push({ time: ts, open: b.open, high: b.high, low: b.low, close: b.close });
      }
    }
    parsed.sort((a, b) => a.time - b.time);

    const deduped: CandleBar[] = [];
    let lastTime = -1;
    for (const bar of parsed) {
      if (bar.time > lastTime) {
        deduped.push(bar);
        lastTime = bar.time;
      }
    }
    return deduped.length >= 2 ? deduped : null;
  } catch {
    return null;
  }
}

async function fetchYahooData(
  symbol: string,
  interval: string,
  range: string,
  wantCandles: boolean,
): Promise<QuotePayload | null> {
  const yahooInterval = interval === '4h' ? '1h' : interval;
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

  for (const host of hosts) {
    try {
      const upstream = await fetch(
        `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(yahooInterval)}&range=${encodeURIComponent(range)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
          cf: {
            cacheTtl: wantCandles ? 15 : 8,
            cacheEverything: true,
          },
        } as RequestInit,
      );
      if (!upstream.ok) continue;

      const raw = (await upstream.json()) as {
        chart?: {
          result?: Array<{
            meta?: {
              symbol?: string;
              regularMarketPrice?: number;
              previousClose?: number;
              chartPreviousClose?: number;
              currency?: string;
              regularMarketTime?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
              }>;
            };
          }>;
        };
      };

      const first = raw.chart?.result?.[0];
      const meta = first?.meta;
      if (meta && typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)) {
        const prev = meta.previousClose ?? meta.chartPreviousClose ?? meta.regularMarketPrice;
        const changePercent = prev > 0 ? ((meta.regularMarketPrice - prev) / prev) * 100 : 0;

        const payload: QuotePayload = {
          symbol: meta.symbol ?? symbol,
          price: meta.regularMarketPrice,
          previousClose: prev,
          changePercent,
          currency: meta.currency ?? 'USD',
          marketTime: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
          source: 'Market Feed',
        };

        if (wantCandles) {
          const timestamps = first.timestamp ?? [];
          const q = first.indicators?.quote?.[0];
          const candles: CandleBar[] = [];
          let lastTime = -1;

          for (let i = 0; i < timestamps.length; i++) {
            const t = timestamps[i];
            const o = q?.open?.[i];
            const h = q?.high?.[i];
            const l = q?.low?.[i];
            const c = q?.close?.[i];
            if (
              typeof t === 'number' &&
              t > lastTime &&
              typeof o === 'number' &&
              typeof h === 'number' &&
              typeof l === 'number' &&
              typeof c === 'number' &&
              Number.isFinite(o) &&
              Number.isFinite(h) &&
              Number.isFinite(l) &&
              Number.isFinite(c) &&
              o > 0 &&
              h > 0 &&
              l > 0 &&
              c > 0
            ) {
              candles.push({ time: t, open: o, high: h, low: l, close: c });
              lastTime = t;
            }
          }
          payload.candles = candles;
        }
        return payload;
      }
    } catch {
      continue;
    }
  }
  return null;
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url);
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  const tvSymbol = (url.searchParams.get('tv') ?? '').trim().toUpperCase();
  const bqSymbol = (url.searchParams.get('bq') ?? '').trim().toUpperCase();
  const wantCandles = url.searchParams.get('candles') === '1';
  const reqInterval = (url.searchParams.get('interval') ?? '1h').trim();
  const reqRange = (url.searchParams.get('range') ?? '1d').trim();

  const interval = ALLOWED_INTERVALS.has(reqInterval) ? reqInterval : '1h';
  const range = ALLOWED_RANGES.has(reqRange) ? reqRange : '1d';

  const validYahoo = Boolean(symbol && SYMBOL_PATTERN.test(symbol));
  const validTv = Boolean(tvSymbol && TV_SYMBOL_PATTERN.test(tvSymbol));
  const validBq = Boolean(bqSymbol && BQ_SYMBOL_PATTERN.test(bqSymbol));

  if (!validYahoo && !validTv && !validBq) {
    return new Response(JSON.stringify({ error: 'Invalid symbol parameter' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  let payload: QuotePayload | null = null;

  if (wantCandles) {
    if (validBq) {
      const bqCandles = await fetchBiquoteCandles(bqSymbol, interval, 180);
      if (bqCandles && bqCandles.length >= 10) {
        const lastBar = bqCandles[bqCandles.length - 1];
        payload = {
          symbol: bqSymbol,
          price: lastBar.close,
          marketTime: lastBar.time * 1000,
          source: 'MT5 Broker Feed',
          candles: bqCandles,
        };
      }
    }
    if (!payload && validYahoo) {
      payload = await fetchYahooData(symbol, interval, range, true);
    }
  } else {
    if (validTv) {
      payload = await fetchTradingViewScannerQuote(tvSymbol);
    }
    if (!payload && validBq) {
      const bqLatest = await fetchBiquoteCandles(bqSymbol, '15m', 2);
      if (bqLatest && bqLatest.length > 0) {
        const lastBar = bqLatest[bqLatest.length - 1];
        payload = {
          symbol: bqSymbol,
          price: lastBar.close,
          marketTime: lastBar.time * 1000,
          source: 'MT5 Feed',
        };
      }
    }
    if (!payload && validYahoo) {
      payload = await fetchYahooData(symbol, '1m', '1d', false);
    }
  }

  if (!payload) {
    return new Response(JSON.stringify({ error: 'Upstream quote unavailable' }), {
      status: 502,
      headers: {
        ...JSON_HEADERS,
        'Cache-Control': 'no-store',
      },
    });
  }

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      ...JSON_HEADERS,
      'Cache-Control': wantCandles
        ? 'public, max-age=10, s-maxage=15, stale-while-revalidate=30'
        : 'public, max-age=3, s-maxage=5, stale-while-revalidate=10',
    },
  });
}
