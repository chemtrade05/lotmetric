import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const SYMBOL_PATTERN = /^[A-Z0-9^.=_-]{1,24}$/;
const TV_SYMBOL_PATTERN = /^[A-Z0-9_]+:[A-Z0-9._!-]{1,20}$/;
const BQ_SYMBOL_PATTERN = /^[A-Z0-9]{2,16}$/;
const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '60m', '1h', '4h', '1d']);
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y']);

interface CandleBar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

async function fetchTradingViewScannerQuote(tvSymbol: string): Promise<{
  price: number;
  changePercent?: number;
  provider: string;
} | null> {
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
      price: close,
      changePercent: typeof change === 'number' && Number.isFinite(change) ? change : undefined,
      provider,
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
      },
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

    // Deduplicate identical timestamps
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
): Promise<Record<string, unknown> | null> {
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
          out.candles = candles;
        }

        return out;
      }
    } catch {
      continue;
    }
  }
  return null;
}

function localQuoteProxyPlugin(): Plugin {
  return {
    name: 'local-quote-proxy',
    configureServer(server) {
      server.middlewares.use('/api/quote', async (req, res) => {
        try {
          const url = new URL(req.url ?? '', 'http://localhost');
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
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Invalid symbol parameter' }));
            return;
          }

          let payload: Record<string, unknown> | null = null;

          if (wantCandles) {
            // Priority 1: True 5-digit liquid MT5 broker candles via Biquote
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
            // Priority 2: Yahoo intraday/daily candles (stocks & European indices)
            if (!payload && validYahoo) {
              payload = await fetchYahooData(symbol, interval, range, true);
            }
          } else {
            // Priority 1: Exact TradingView FXCM / FOREX.com / Exchange scanner price
            if (validTv) {
              const tvQuote = await fetchTradingViewScannerQuote(tvSymbol);
              if (tvQuote) {
                payload = {
                  symbol: tvSymbol,
                  price: tvQuote.price,
                  changePercent: tvQuote.changePercent,
                  marketTime: Date.now(),
                  source: tvQuote.provider,
                };
              }
            }
            // Priority 2: Biquote MT5 latest bar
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
            // Priority 3: Yahoo fallback
            if (!payload && validYahoo) {
              payload = await fetchYahooData(symbol, '1m', '1d', false);
            }
          }

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'public, max-age=5');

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

function localSaasApiPlugin(): Plugin {
  return {
    name: 'local-saas-api',
    async configureServer(server) {
      const [{ resolve }, { createLocalSqliteD1 }] = await Promise.all([
        import('node:path'),
        import('./scripts/localSqliteD1'),
      ]);
      const dbPath = resolve(process.cwd(), '.local-dev.sqlite');
      const { d1 } = createLocalSqliteD1(dbPath);
      const env = {
        DB: d1,
        APP_ORIGIN: 'http://localhost:5173',
        RESEND_API_KEY: process.env.RESEND_API_KEY,
        RESEND_FROM: process.env.RESEND_FROM,
        BILLING_WEBHOOK_SECRET: process.env.BILLING_WEBHOOK_SECRET,
        BILLING_CHECKOUT_MONTHLY_URL: process.env.BILLING_CHECKOUT_MONTHLY_URL,
        BILLING_CHECKOUT_ANNUAL_URL: process.env.BILLING_CHECKOUT_ANNUAL_URL,
      };

      const routes = {
        register: await import('./functions/api/auth/register'),
        login: await import('./functions/api/auth/login'),
        logout: await import('./functions/api/auth/logout'),
        me: await import('./functions/api/auth/me'),
        verifyEmail: await import('./functions/api/auth/verify-email'),
        resendVerification: await import('./functions/api/auth/resend-verification'),
        forgotPassword: await import('./functions/api/auth/forgot-password'),
        resetPassword: await import('./functions/api/auth/reset-password'),
        preferences: await import('./functions/api/preferences'),
        profilesIndex: await import('./functions/api/profiles/index'),
        profilesId: await import('./functions/api/profiles/[id]'),
        profilesSpec: await import('./functions/api/profiles/[id]/specs/[instrumentId]'),
        billingCheckout: await import('./functions/api/billing/checkout'),
        billingWebhook: await import('./functions/api/billing/webhook'),
      };

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (
          !rawUrl.startsWith('/api/auth/') &&
          !rawUrl.startsWith('/api/profiles') &&
          !rawUrl.startsWith('/api/preferences') &&
          !rawUrl.startsWith('/api/billing/')
        ) {
          next();
          return;
        }

        const method = (req.method ?? 'GET').toUpperCase();
        const urlObj = new URL(rawUrl, 'http://localhost:5173');
        const pathname = urlObj.pathname;

        const chunks: Buffer[] = [];
        if (method !== 'GET' && method !== 'HEAD') {
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
        }
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === 'string') headers.set(k, v);
          else if (Array.isArray(v)) headers.set(k, v.join(', '));
        }
        const webReq = new Request(urlObj.toString(), {
          method,
          headers,
          body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
        });

        let response: Response | null = null;
        try {
          if (pathname === '/api/auth/register' && method === 'POST') {
            response = await routes.register.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/login' && method === 'POST') {
            response = await routes.login.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/logout' && method === 'POST') {
            response = await routes.logout.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/me' && method === 'GET') {
            response = await routes.me.onRequestGet({ request: webReq, env });
          } else if (pathname === '/api/auth/verify-email' && method === 'POST') {
            response = await routes.verifyEmail.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/resend-verification' && method === 'POST') {
            response = await routes.resendVerification.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/forgot-password' && method === 'POST') {
            response = await routes.forgotPassword.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/auth/reset-password' && method === 'POST') {
            response = await routes.resetPassword.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/preferences' && method === 'PATCH') {
            response = await routes.preferences.onRequestPatch({ request: webReq, env });
          } else if (pathname === '/api/profiles' && method === 'GET') {
            response = await routes.profilesIndex.onRequestGet({ request: webReq, env });
          } else if (pathname === '/api/profiles' && method === 'POST') {
            response = await routes.profilesIndex.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/billing/checkout' && method === 'POST') {
            response = await routes.billingCheckout.onRequestPost({ request: webReq, env });
          } else if (pathname === '/api/billing/webhook' && method === 'POST') {
            response = await routes.billingWebhook.onRequestPost({ request: webReq, env });
          } else {
            const specMatch = pathname.match(/^\/api\/profiles\/([^/]+)\/specs\/([^/]+)$/);
            const profMatch = pathname.match(/^\/api\/profiles\/([^/]+)$/);
            if (specMatch) {
              const params = {
                id: decodeURIComponent(specMatch[1]),
                instrumentId: decodeURIComponent(specMatch[2]),
              };
              if (method === 'PUT') {
                response = await routes.profilesSpec.onRequestPut({ request: webReq, env, params });
              } else if (method === 'DELETE') {
                response = await routes.profilesSpec.onRequestDelete({ request: webReq, env, params });
              }
            } else if (profMatch) {
              const params = { id: decodeURIComponent(profMatch[1]) };
              if (method === 'PATCH') {
                response = await routes.profilesId.onRequestPatch({ request: webReq, env, params });
              } else if (method === 'DELETE') {
                response = await routes.profilesId.onRequestDelete({ request: webReq, env, params });
              }
            }
          }
        } catch (err) {
          console.error('[local-saas-api]', err);
          response = new Response(JSON.stringify({ error: 'Local API failure' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          });
        }

        if (!response) {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        res.statusCode = response.status;
        response.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        const outBuf = Buffer.from(await response.arrayBuffer());
        res.end(outBuf);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localQuoteProxyPlugin(), localSaasApiPlugin()],
  server: {
    port: 5173,
    strictPort: false,
  },
});
