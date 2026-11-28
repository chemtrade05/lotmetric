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
  previousClose: number;
  changePercent: number;
  currency: string;
  marketTime: number;
  source: string;
  candles?: CandleBar[];
}

const SYMBOL_PATTERN = /^[A-Z0-9^.=_-]{1,20}$/;
const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '60m', '1h', '1d']);
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y']);

const JSON_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, { status: 204, headers: JSON_HEADERS });
}

export async function onRequestGet(context: { request: Request }): Promise<Response> {
  const url = new URL(context.request.url);
  const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
  const wantCandles = url.searchParams.get('candles') === '1';
  const reqInterval = (url.searchParams.get('interval') ?? '1m').trim();
  const reqRange = (url.searchParams.get('range') ?? '1d').trim();

  const interval = ALLOWED_INTERVALS.has(reqInterval) ? reqInterval : '1m';
  const range = ALLOWED_RANGES.has(reqRange) ? reqRange : '1d';

  if (!symbol || !SYMBOL_PATTERN.test(symbol)) {
    return new Response(JSON.stringify({ error: 'Invalid symbol parameter' }), {
      status: 400,
      headers: JSON_HEADERS,
    });
  }

  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];

  for (const host of hosts) {
    try {
      const upstream = await fetch(
        `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}`,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: 'application/json',
          },
          cf: {
            cacheTtl: wantCandles ? 60 : 30,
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
          source: 'yahoo',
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

        return new Response(JSON.stringify(payload), {
          status: 200,
          headers: {
            ...JSON_HEADERS,
            'Cache-Control': wantCandles
              ? 'public, max-age=30, s-maxage=60, stale-while-revalidate=120'
              : 'public, max-age=15, s-maxage=30, stale-while-revalidate=60',
          },
        });
      }
    } catch {
      continue;
    }
  }

  return new Response(JSON.stringify({ error: 'Upstream quote unavailable' }), {
    status: 502,
    headers: {
      ...JSON_HEADERS,
      'Cache-Control': 'no-store',
    },
  });
}
