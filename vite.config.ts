import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SYMBOL_PATTERN = /^[A-Z0-9^.=_-]{1,20}$/;
const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '60m', '1h', '1d']);
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y']);

interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

function localQuoteProxyPlugin(): Plugin {
  return {
    name: 'local-quote-proxy',
    configureServer(server) {
      server.middlewares.use('/api/quote', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://localhost');
          const symbol = (url.searchParams.get('symbol') ?? '').trim().toUpperCase();
          const wantCandles = url.searchParams.get('candles') === '1';
          const reqInterval = (url.searchParams.get('interval') ?? '1m').trim();
          const reqRange = (url.searchParams.get('range') ?? '1d').trim();

          const interval = ALLOWED_INTERVALS.has(reqInterval) ? reqInterval : '1m';
          const range = ALLOWED_RANGES.has(reqRange) ? reqRange : '1d';

          if (!symbol || !SYMBOL_PATTERN.test(symbol)) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid symbol parameter' }));
            return;
          }

          const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
          let payload: Record<string, unknown> | null = null;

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
                },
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

                const out: Record<string, unknown> = {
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
                  out.candles = candles;
                }

                payload = out;
                break;
              }
            } catch {
              continue;
            }
          }

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'public, max-age=20');

          if (!payload) {
            res.statusCode = 502;
            res.end(JSON.stringify({ error: 'Upstream quote unavailable' }));
            return;
          }

          res.statusCode = 200;
          res.end(JSON.stringify(payload));
        } catch {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Quote proxy failure' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localQuoteProxyPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
