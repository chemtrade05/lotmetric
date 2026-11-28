import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, RefreshCw } from 'lucide-react';
import { formatPriceString } from '../engine/parser';
import type { TranslationDictionary } from '../i18n/types';
import {
  fetchInstrumentCandles,
  type CandleBar,
  type ChartTimeframe,
} from '../services/quotes';
import type { Instrument, LiveQuote, Locale } from '../types/trading';

interface TradingViewChartProps {
  instrument: Instrument;
  quote: LiveQuote | null;
  loadingQuote: boolean;
  onRefreshQuote: () => void;
  entryLevel: number | null;
  stopLossLevel: number | null;
  takeProfitLevel: number | null;
  rrLabel: string | null;
  locale: Locale;
  t: TranslationDictionary;
}

const TIMEFRAMES: ChartTimeframe[] = ['15m', '1h', '4h', '1d'];

export function TradingViewChart({
  instrument,
  quote,
  loadingQuote,
  onRefreshQuote,
  entryLevel,
  stopLossLevel,
  takeProfitLevel,
  rrLabel,
  locale,
  t,
}: TradingViewChartProps) {
  const [chartEngine, setChartEngine] = useState<'levels' | 'tv-widget'>('levels');
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('1h');
  const [collapsed, setCollapsed] = useState(false);
  const [candles, setCandles] = useState<CandleBar[]>([]);
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [candleProvider, setCandleProvider] = useState<string>('');

  const lwContainerRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const tvWidgetContainerRef = useRef<HTMLDivElement>(null);

  const anchorPrice = quote?.price ?? instrument.fallbackPrice;

  // 1. Fetch OHLC candles when instrument or timeframe changes
  useEffect(() => {
    if (chartEngine !== 'levels' || collapsed) return;
    let cancelled = false;
    setLoadingCandles(true);

    fetchInstrumentCandles(instrument, timeframe, anchorPrice).then((res) => {
      if (cancelled) return;
      setCandles(res.candles);
      setCandleProvider(res.provider);
      setLoadingCandles(false);
    });

    return () => {
      cancelled = true;
    };
  }, [instrument, timeframe, chartEngine, collapsed]);

  // 2. Mount TradingView Lightweight Charts canvas instance
  useEffect(() => {
    const container = lwContainerRef.current;
    if (!container || chartEngine !== 'levels' || collapsed) return;

    const minMove = Number((1 / Math.pow(10, instrument.priceDecimals)).toFixed(instrument.priceDecimals));

    const chart = createChart(container, {
      width: container.clientWidth || 560,
      height: container.clientHeight || 560,
      layout: {
        background: { type: ColorType.Solid, color: '#110D1C' },
        textColor: '#988BB8',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(52, 41, 84, 0.36)' },
        horzLines: { color: 'rgba(52, 41, 84, 0.36)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(159, 132, 242, 0.45)',
          labelBackgroundColor: '#271E42',
        },
        horzLine: {
          color: 'rgba(159, 132, 242, 0.45)',
          labelBackgroundColor: '#271E42',
        },
      },
      rightPriceScale: {
        borderColor: '#241D37',
        scaleMargins: { top: 0.14, bottom: 0.14 },
      },
      timeScale: {
        borderColor: '#241D37',
        timeVisible: timeframe !== '1d',
        secondsVisible: false,
      },
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#34C38F',
      downColor: '#E05D6F',
      borderVisible: false,
      wickUpColor: '#34C38F',
      wickDownColor: '#E05D6F',
      priceFormat: {
        type: 'price',
        precision: instrument.priceDecimals,
        minMove,
      },
    });

    chartApiRef.current = chart;
    seriesRef.current = series;
    priceLinesRef.current = [];

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      priceLinesRef.current = [];
      seriesRef.current = null;
      chartApiRef.current = null;
      chart.remove();
    };
  }, [instrument.id, instrument.priceDecimals, timeframe, chartEngine, collapsed]);

  // 3. Push OHLC bars to series
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartApiRef.current;
    if (!series || !chart || candles.length === 0) return;

    series.setData(
      candles.map((bar) => ({
        time: bar.time as UTCTimestamp,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      })),
    );
    chart.timeScale().fitContent();
  }, [candles]);

  // 4. Stream live tick updates into latest candle (e.g., Binance WebSocket)
  useEffect(() => {
    const series = seriesRef.current;
    if (!series || !quote || candles.length === 0 || chartEngine !== 'levels') return;
    const last = candles[candles.length - 1];
    // Only live-update latest bar when quote is close to chart feed scale
    if (Math.abs(quote.price - last.close) / last.close < 0.08) {
      series.update({
        time: last.time as UTCTimestamp,
        open: last.open,
        high: Math.max(last.high, quote.price),
        low: Math.min(last.low, quote.price),
        close: quote.price,
      });
    }
  }, [quote?.price, candles, chartEngine]);

  // 5. Draw reactive Entry / Stop-Loss / Take-Profit price lines right on the chart
  useEffect(() => {
    const series = seriesRef.current;
    if (!series || chartEngine !== 'levels') return;

    for (const oldLine of priceLinesRef.current) {
      try {
        series.removePriceLine(oldLine);
      } catch {
        // ignore if already removed
      }
    }
    priceLinesRef.current = [];

    if (entryLevel !== null && Number.isFinite(entryLevel) && entryLevel > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: entryLevel,
          color: '#9F84F2',
          lineWidth: 2,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'ENTRY',
        }),
      );
    }

    if (stopLossLevel !== null && Number.isFinite(stopLossLevel) && stopLossLevel > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: stopLossLevel,
          color: '#E05D6F',
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: 'SL',
        }),
      );
    }

    if (takeProfitLevel !== null && Number.isFinite(takeProfitLevel) && takeProfitLevel > 0) {
      priceLinesRef.current.push(
        series.createPriceLine({
          price: takeProfitLevel,
          color: '#34C38F',
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          axisLabelVisible: true,
          title: rrLabel ? `TP (${rrLabel})` : 'TP',
        }),
      );
    }
  }, [entryLevel, stopLossLevel, takeProfitLevel, rrLabel, candles, chartEngine]);

  // 6. Optional full TradingView Advanced Chart embed widget
  useEffect(() => {
    const container = tvWidgetContainerRef.current;
    if (!container || chartEngine !== 'tv-widget' || collapsed) return;

    const mountTimer = window.setTimeout(() => {
      if (!container.isConnected) return;
      container.innerHTML = '';

      const widgetHost = document.createElement('div');
      widgetHost.className = 'tradingview-widget-container__widget';
      widgetHost.style.height = '100%';
      widgetHost.style.width = '100%';

      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
      script.type = 'text/javascript';
      script.async = true;
      script.innerHTML = JSON.stringify({
        autosize: true,
        symbol: instrument.tradingViewSymbol,
        interval: '60',
        timezone: 'Etc/UTC',
        theme: 'dark',
        style: '1',
        locale: locale === 'ru' ? 'ru' : 'en',
        backgroundColor: 'rgba(17, 13, 28, 1)',
        gridColor: 'rgba(54, 43, 86, 0.35)',
        hide_top_toolbar: false,
        hide_legend: false,
        allow_symbol_change: true,
        save_image: false,
        calendar: false,
        support_host: 'https://www.tradingview.com',
      });

      container.appendChild(widgetHost);
      container.appendChild(script);
    }, 0);

    return () => {
      window.clearTimeout(mountTimer);
      container.innerHTML = '';
    };
  }, [instrument.tradingViewSymbol, locale, chartEngine, collapsed]);

  const freshnessLabel =
    quote?.freshness === 'live'
      ? t.quoteStatus.live
      : quote?.freshness === 'cached'
        ? t.quoteStatus.cached
        : t.quoteStatus.fallback;

  const freshnessColor =
    quote?.freshness === 'live'
      ? 'bg-[#34C38F]'
      : quote?.freshness === 'cached'
        ? 'bg-[#E5A94C]'
        : 'bg-[#7D729B]';

  const externalUrl = `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(instrument.tradingViewSymbol)}`;

  return (
    <section className="relative z-0 isolate flex h-full flex-col overflow-hidden rounded-[16px] border border-[#27203A] bg-[#14111F]">
      {/* Chart header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#241D37] bg-[#110E1B] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-bold text-[#F3F0FA]">
            {instrument.displaySymbol}
          </span>
          <span className="rounded-md border border-[#2A2242] bg-[#181328] px-2 py-0.5 font-mono text-[11px] text-[#9A8DBB]">
            {instrument.tradingViewSymbol}
          </span>
          {quote && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#28213D] bg-[#151123] px-2.5 py-0.5 text-[11px] text-[#C8BEE3]">
              <span className={`h-1.5 w-1.5 rounded-full ${freshnessColor}`} />
              <span className="font-medium">{freshnessLabel}</span>
              <span className="font-mono tabular-nums text-[#F3F0FA]">
                {formatPriceString(quote.price, instrument.priceDecimals)}
              </span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {/* Chart mode switcher: Interactive Levels (Lightweight Charts) vs Full TradingView Widget */}
          <div className="flex rounded-[8px] border border-[#2A2240] bg-[#0D0A16] p-0.5">
            <button
              type="button"
              onClick={() => setChartEngine('levels')}
              className={`rounded-[6px] px-2 py-1 text-[11px] font-semibold transition-colors ${
                chartEngine === 'levels'
                  ? 'bg-[#261E3F] text-[#F3F0FA]'
                  : 'text-[#8C80AB] hover:text-[#DDD6F3]'
              }`}
            >
              {locale === 'ru' ? 'Уровни' : 'Levels'}
            </button>
            <button
              type="button"
              onClick={() => setChartEngine('tv-widget')}
              className={`rounded-[6px] px-2 py-1 text-[11px] font-semibold transition-colors ${
                chartEngine === 'tv-widget'
                  ? 'bg-[#261E3F] text-[#F3F0FA]'
                  : 'text-[#8C80AB] hover:text-[#DDD6F3]'
              }`}
            >
              TradingView
            </button>
          </div>

          <button
            type="button"
            onClick={onRefreshQuote}
            title={t.quoteStatus.refresh}
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#2A2240] bg-[#161224] text-[#9E92BF] transition-colors hover:border-[#433668] hover:text-[#F3F0FA]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loadingQuote || loadingCandles ? 'animate-spin' : ''}`}
            />
          </button>

          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={t.chart.openExternal}
            className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-[#2A2240] bg-[#161224] px-2.5 text-xs font-medium text-[#B0A4CF] transition-colors hover:border-[#433668] hover:text-[#F3F0FA]"
          >
            <span className="hidden xl:inline">{t.chart.openExternal}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[#2A2240] bg-[#161224] px-2 text-xs text-[#9E92BF] hover:border-[#433668] hover:text-[#F3F0FA] lg:hidden"
          >
            {collapsed ? (
              <>
                <span>{t.chart.expand}</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <span>{t.chart.collapse}</span>
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Sub-toolbar for Lightweight Charts: Timeframe pills + Live Entry / SL / TP level chips */}
      {!collapsed && chartEngine === 'levels' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#201933] bg-[#130F20] px-4 py-2">
          <div className="flex items-center gap-1">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-[6px] px-2 py-0.5 font-mono text-[11px] font-semibold uppercase transition-colors ${
                  timeframe === tf
                    ? 'bg-[#8B6CE8] text-white'
                    : 'text-[#8C80AB] hover:bg-[#1E1833] hover:text-[#EAE4FA]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            {entryLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#BBA5F7]">
                <span className="h-1.5 w-3 rounded-full bg-[#9F84F2]" />
                <span>Entry {formatPriceString(entryLevel, instrument.priceDecimals)}</span>
              </span>
            )}
            {stopLossLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#EA8A97]">
                <span className="h-1.5 w-3 rounded-full bg-[#E05D6F]" />
                <span>SL {formatPriceString(stopLossLevel, instrument.priceDecimals)}</span>
              </span>
            )}
            {takeProfitLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#66D2A9]">
                <span className="h-1.5 w-3 rounded-full bg-[#34C38F]" />
                <span>TP {formatPriceString(takeProfitLevel, instrument.priceDecimals)}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Chart canvas / widget viewport */}
      {!collapsed && (
        <div className="relative min-h-[420px] flex-1 bg-[#110D1C] lg:min-h-[580px]">
          {chartEngine === 'levels' ? (
            <>
              <div ref={lwContainerRef} className="absolute inset-0 h-full w-full" />
              <div className="pointer-events-none absolute bottom-2 left-3 z-10 flex items-center gap-2 rounded-md bg-[#0E0B18]/80 px-2 py-1 text-[10px] text-[#7D729C]">
                <span>TradingView Lightweight Charts</span>
                {candleProvider && (
                  <>
                    <span>·</span>
                    <span>{candleProvider}</span>
                  </>
                )}
              </div>
            </>
          ) : (
            <div
              key={`${instrument.tradingViewSymbol}-${locale}`}
              ref={tvWidgetContainerRef}
              className="tradingview-widget-container tv-iframe-host absolute inset-0 h-full w-full"
            />
          )}
        </div>
      )}
    </section>
  );
}
