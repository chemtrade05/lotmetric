# LotMetric

Multi-asset position size, lot volume, pip value, and Risk/Reward calculator covering **Forex, Metals & Commodities, Crypto, Indices, and Stock CFDs**.

## Features

- **Precision Math Engine (`decimal.js`)** — Eliminates IEEE-754 floating-point drift across standard/mini/micro lots, base units, cross-currency quote conversions, pip values, and Take Profit R-multiple ladders (`1R / 2R / 3R`).
- **72+ Multi-Market Instruments** — Curated specs across Forex majors/crosses/exotics, Spot Metals & Energy (`XAU/USD`, `XAG/USD`, `USOIL`, `UKOIL`), Crypto (`BTC/USD`, `ETH/USD`, `SOL/USD`, etc.), Index CFDs (`US30`, `US500`, `USTEC`, `DE40`, `UK100`, `JP225`), and Equity CFDs (`AAPL`, `NVDA`, `TSLA`, `SAP`, `ASML`).
- **Hybrid Live Market Feeds (Zero API Keys Required)** — Binance REST + WebSocket ticks for Crypto, Gold-API for spot precious metals, open FX currency matrices, and an Edge-cached `/api/quote` proxy for intraday stocks, indices, and Forex.
- **Synchronized TradingView Chart** — Embedded dark-plum Advanced Chart synced automatically to the active symbol and UI language (`RU / EN`).
- **Trader Guide & Interactive Examples** — Built-in reference tab explaining every parameter plus 5 worked cross-market setups that load directly into the calculator.
- **Zero-CLS Monetization & Portfolio Mode** — Display ad slots and broker spec cards controlled via `VITE_MONETIZATION_MODE` (`demo` | `live` | `clean`) or `?clean=1`.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173` (includes the local `/api/quote` dev middleware).  
Append `?clean=1` to preview the ad-free portfolio view.

## Verification

```bash
npm run test       # Run Vitest financial math & parser test suite
npm run typecheck  # Strict TypeScript check
npm run build      # Production Vite bundle
```

## Deployment (Cloudflare Pages)

1. Push the repository to GitHub and connect it to **Cloudflare Pages**.
2. Set build command to `npm run build` and output directory to `dist`.
3. `functions/api/quote.ts` deploys automatically as a Cloudflare Pages Function at `/api/quote` with 30-second Edge caching.
4. Configure environment variables (`VITE_MONETIZATION_MODE`, `VITE_ADSENSE_CLIENT`, slot IDs) in Cloudflare Pages Settings when enabling live advertising on a custom domain.
