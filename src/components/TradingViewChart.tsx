import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  TickMarkType,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Link2,
  Lock,
  MoveVertical,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import { formatPriceString } from '../engine/parser';
import type { TranslationDictionary } from '../i18n/types';
import {
  fetchInstrumentCandles,
  isTraditionalMarketClosedWeekend,
  type CandleBar,
  type ChartTimeframe,
} from '../services/quotes';
import type { EntryDragMode, Instrument, LiveQuote, Locale } from '../types/trading';

interface TradingViewChartProps {
  instrument: Instrument;
  quote: LiveQuote | null;
  loadingQuote: boolean;
  onRefreshQuote: () => void;
  entryLevel: number | null;
  stopLossLevel: number | null;
  takeProfitLevel: number | null;
  rrLabel: string | null;
  onDragEntry: (nextPrice: number, mode: Exclude<EntryDragMode, 'locked'>) => void;
  onDragStopLoss: (nextPrice: number) => void;
  onDragTakeProfit: (nextPrice: number) => void;
  onLatestCandlePrice?: (instrumentId: string, price: number) => void;
  autoScaleSignal?: number;
  locale: Locale;
  t: TranslationDictionary;
}

type DragTarget = 'entry' | 'sl' | 'tp';

interface ContextMenuState {
  x: number;
  y: number;
}

interface CandleDataset {
  instrumentId: string;
  timeframe: ChartTimeframe;
  bars: CandleBar[];
  provider: string;
}

const TIMEFRAMES: ChartTimeframe[] = ['15m', '1h', '4h', '1d'];
const HIT_RADIUS_PX = 10;

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC';
  } catch {
    return 'Etc/UTC';
  }
}

function formatLocalTime(unixSec: number, locale: Locale, includeTime: boolean): string {
  const loc = locale === 'ru' ? 'ru-RU' : 'en-US';
  const date = new Date(unixSec * 1000);
  if (!includeTime) {
    return new Intl.DateTimeFormat(loc, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  }
  return new Intl.DateTimeFormat(loc, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatAxisTick(time: Time, tickMarkType: TickMarkType, locale: Locale): string {
  if (typeof time !== 'number') return String(time);
  const loc = locale === 'ru' ? 'ru-RU' : 'en-US';
  const date = new Date(time * 1000);

  if (tickMarkType === TickMarkType.Year) {
    return new Intl.DateTimeFormat(loc, { year: 'numeric' }).format(date);
  }
  if (tickMarkType === TickMarkType.Month) {
    return new Intl.DateTimeFormat(loc, { month: 'short' }).format(date);
  }
  if (tickMarkType === TickMarkType.DayOfMonth) {
    return new Intl.DateTimeFormat(loc, { day: '2-digit', month: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat(loc, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function TradingViewChart({
  instrument,
  quote,
  loadingQuote,
  onRefreshQuote,
  entryLevel,
  stopLossLevel,
  takeProfitLevel,
  rrLabel,
  onDragEntry,
  onDragStopLoss,
  onDragTakeProfit,
  onLatestCandlePrice,
  autoScaleSignal = 0,
  locale,
  t,
}: TradingViewChartProps) {
  const [chartEngine, setChartEngine] = useState<'levels' | 'tv-widget'>('levels');
  const [timeframe, setTimeframe] = useState<ChartTimeframe>('1h');
  const [collapsed, setCollapsed] = useState(false);
  const [candleDataset, setCandleDataset] = useState<CandleDataset>({
    instrumentId: '',
    timeframe: '1h',
    bars: [],
    provider: '',
  });
  const [loadingCandles, setLoadingCandles] = useState(false);
  const [chartGeneration, setChartGeneration] = useState(0);

  // Interactive level drag & independent lock state for SL/TP and Entry
  const [levelsLocked, setLevelsLocked] = useState(false);
  const [entryDragMode, setEntryDragMode] = useState<EntryDragMode>('fixed-distance');
  const [hoveredTarget, setHoveredTarget] = useState<DragTarget | null>(null);
  const [draggingTarget, setDraggingTarget] = useState<DragTarget | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const localTimezone = useMemo(() => getBrowserTimezone(), []);
  const lwContainerRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const seriesHydratedRef = useRef(false);

  // Persistent price line handles (updated in-place with applyOptions for 60fps dragging)
  const entryLineRef = useRef<IPriceLine | null>(null);
  const slLineRef = useRef<IPriceLine | null>(null);
  const tpLineRef = useRef<IPriceLine | null>(null);

  const tvWidgetContainerRef = useRef<HTMLDivElement>(null);

  // Latest values stored in refs so pointer handlers and chart mount never depend on locale
  const localeRef = useRef<Locale>(locale);
  const entryLevelRef = useRef<number | null>(entryLevel);
  const slLevelRef = useRef<number | null>(stopLossLevel);
  const tpLevelRef = useRef<number | null>(takeProfitLevel);
  const lockedRef = useRef<boolean>(levelsLocked);
  const entryModeRef = useRef<EntryDragMode>(entryDragMode);
  const draggingRef = useRef<DragTarget | null>(null);
  const onDragEntryRef = useRef(onDragEntry);
  const onDragSlRef = useRef(onDragStopLoss);
  const onDragTpRef = useRef(onDragTakeProfit);

  localeRef.current = locale;
  entryLevelRef.current = entryLevel;
  slLevelRef.current = stopLossLevel;
  tpLevelRef.current = takeProfitLevel;
  lockedRef.current = levelsLocked;
  entryModeRef.current = entryDragMode;
  onDragEntryRef.current = onDragEntry;
  onDragSlRef.current = onDragStopLoss;
  onDragTpRef.current = onDragTakeProfit;

  const anchorPrice = quote?.price ?? instrument.fallbackPrice;
  const anchorPriceRef = useRef<number>(anchorPrice);
  anchorPriceRef.current = anchorPrice;

  const isCurrentDataset =
    candleDataset.instrumentId === instrument.id &&
    candleDataset.timeframe === timeframe &&
    candleDataset.bars.length > 0;
  const candles = isCurrentDataset ? candleDataset.bars : [];
  const candleProvider = isCurrentDataset ? candleDataset.provider : '';

  const isWeekendClosed =
    instrument.category !== 'crypto' && isTraditionalMarketClosedWeekend();

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return;
    const onClose = () => setContextMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('mousedown', onClose);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClose);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu]);

  // 1. Fetch broker-grade OHLC candles when instrument or timeframe changes
  useEffect(() => {
    let cancelled = false;
    setLoadingCandles(true);

    fetchInstrumentCandles(instrument, timeframe, anchorPriceRef.current).then((res) => {
      if (cancelled) return;
      setCandleDataset({
        instrumentId: instrument.id,
        timeframe,
        bars: res.candles,
        provider: res.provider,
      });
      if (res.isLive && res.candles.length > 0 && onLatestCandlePrice) {
        onLatestCandlePrice(instrument.id, res.candles[res.candles.length - 1].close);
      }
      setLoadingCandles(false);
    });

    return () => {
      cancelled = true;
    };
  }, [instrument, timeframe, onLatestCandlePrice]);

  // 2. Mount TradingView Lightweight Charts canvas instance (does NOT remount on locale changes!)
  useEffect(() => {
    const container = lwContainerRef.current;
    if (!container || chartEngine !== 'levels' || collapsed) return;

    const minMove = Number(
      (1 / Math.pow(10, instrument.priceDecimals)).toFixed(instrument.priceDecimals),
    );
    const initLocale = localeRef.current;

    const chart = createChart(container, {
      width: container.clientWidth || 560,
      height: container.clientHeight || 480,
      layout: {
        background: { type: ColorType.Solid, color: '#110D1C' },
        textColor: '#988BB8',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      localization: {
        locale: initLocale === 'ru' ? 'ru-RU' : 'en-US',
        timeFormatter: (time: Time) =>
          typeof time === 'number'
            ? formatLocalTime(time, localeRef.current, timeframe !== '1d')
            : String(time),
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
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#241D37',
        timeVisible: timeframe !== '1d',
        secondsVisible: false,
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatAxisTick(time, tickMarkType, localeRef.current),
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
    seriesHydratedRef.current = false;
    entryLineRef.current = null;
    slLineRef.current = null;
    tpLineRef.current = null;
    setChartGeneration((g) => g + 1);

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
      seriesHydratedRef.current = false;
      entryLineRef.current = null;
      slLineRef.current = null;
      tpLineRef.current = null;
      seriesRef.current = null;
      chartApiRef.current = null;
      chart.remove();
    };
  }, [instrument.id, instrument.priceDecimals, timeframe, chartEngine, collapsed]);

  // 2b. Update axis date/time localization in-place on language toggle without destroying candles
  useEffect(() => {
    const chart = chartApiRef.current;
    if (!chart || chartEngine !== 'levels' || collapsed) return;

    chart.applyOptions({
      localization: {
        locale: locale === 'ru' ? 'ru-RU' : 'en-US',
        timeFormatter: (time: Time) =>
          typeof time === 'number'
            ? formatLocalTime(time, locale, timeframe !== '1d')
            : String(time),
      },
      timeScale: {
        tickMarkFormatter: (time: Time, tickMarkType: TickMarkType) =>
          formatAxisTick(time, tickMarkType, locale),
      },
    });
  }, [locale, timeframe, chartEngine, collapsed, chartGeneration]);

  // 3. Push OHLC bars whenever dataset updates OR a fresh chart instance mounts
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartApiRef.current;
    if (
      !series ||
      !chart ||
      chartEngine !== 'levels' ||
      collapsed ||
      candleDataset.instrumentId !== instrument.id ||
      candleDataset.timeframe !== timeframe ||
      candleDataset.bars.length === 0
    ) {
      return;
    }

    const bars = candleDataset.bars;
    series.setData(
      bars.map((bar) => ({
        time: bar.time as UTCTimestamp,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
      })),
    );
    seriesHydratedRef.current = true;

    if (bars.length > 90) {
      chart.timeScale().setVisibleLogicalRange({
        from: bars.length - 85,
        to: bars.length + 4,
      });
    } else {
      chart.timeScale().fitContent();
    }
  }, [candleDataset, chartGeneration, instrument.id, timeframe, chartEngine, collapsed]);

  // 4. Stream live tick updates into latest candle ONLY after full candle history is hydrated
  useEffect(() => {
    const series = seriesRef.current;
    if (
      !series ||
      !seriesHydratedRef.current ||
      !quote ||
      chartEngine !== 'levels' ||
      collapsed ||
      candleDataset.instrumentId !== instrument.id ||
      candleDataset.timeframe !== timeframe ||
      candleDataset.bars.length === 0
    ) {
      return;
    }
    const last = candleDataset.bars[candleDataset.bars.length - 1];
    if (Math.abs(quote.price - last.close) / last.close < 0.08) {
      series.update({
        time: last.time as UTCTimestamp,
        open: last.open,
        high: Math.max(last.high, quote.price),
        low: Math.min(last.low, quote.price),
        close: quote.price,
      });
    }
  }, [quote?.price, candleDataset, chartGeneration, instrument.id, timeframe, chartEngine, collapsed]);

  // 4b. Re-enable vertical auto-scale whenever the user clicks the Sync Entry to Live Price button
  useEffect(() => {
    if (autoScaleSignal <= 0) return;
    const chart = chartApiRef.current;
    if (!chart || chartEngine !== 'levels' || collapsed) return;
    chart.priceScale('right').applyOptions({ autoScale: true });
  }, [autoScaleSignal, chartEngine, collapsed]);

  // 5. Create / smoothly update Entry, SL, and TP horizontal price lines in-place
  useEffect(() => {
    const series = seriesRef.current;
    if (!series || chartEngine !== 'levels') return;

    const syncLine = (
      ref: { current: IPriceLine | null },
      price: number | null,
      options: {
        color: string;
        lineWidth: 1 | 2 | 3 | 4;
        lineStyle: LineStyle;
        title: string;
      },
    ) => {
      if (price !== null && Number.isFinite(price) && price > 0) {
        if (ref.current) {
          ref.current.applyOptions({ price, ...options, axisLabelVisible: true });
        } else {
          ref.current = series.createPriceLine({
            price,
            ...options,
            axisLabelVisible: true,
          });
        }
      } else if (ref.current) {
        try {
          series.removePriceLine(ref.current);
        } catch {
          // ignore if already removed
        }
        ref.current = null;
      }
    };

    const entryActive = draggingTarget === 'entry' || hoveredTarget === 'entry';
    const slActive = draggingTarget === 'sl' || hoveredTarget === 'sl';
    const tpActive = draggingTarget === 'tp' || hoveredTarget === 'tp';

    syncLine(entryLineRef, entryLevel, {
      color: entryActive ? '#C1ACFF' : '#9F84F2',
      lineWidth: entryActive ? 3 : 2,
      lineStyle: LineStyle.Dashed,
      title:
        entryDragMode === 'locked'
          ? 'ENTRY 🔒'
          : entryDragMode === 'within-bounds'
            ? 'ENTRY ↕'
            : 'ENTRY',
    });

    syncLine(slLineRef, stopLossLevel, {
      color: slActive ? '#FF7588' : '#E05D6F',
      lineWidth: slActive ? 3 : 2,
      lineStyle: LineStyle.Solid,
      title: levelsLocked ? 'SL 🔒' : 'SL',
    });

    syncLine(tpLineRef, takeProfitLevel, {
      color: tpActive ? '#4DE0A8' : '#34C38F',
      lineWidth: tpActive ? 3 : 2,
      lineStyle: LineStyle.Solid,
      title: rrLabel
        ? levelsLocked
          ? `TP (${rrLabel}) 🔒`
          : `TP (${rrLabel})`
        : levelsLocked
          ? 'TP 🔒'
          : 'TP',
    });
  }, [
    entryLevel,
    stopLossLevel,
    takeProfitLevel,
    rrLabel,
    hoveredTarget,
    draggingTarget,
    levelsLocked,
    entryDragMode,
    candleDataset,
    chartGeneration,
    chartEngine,
    collapsed,
  ]);

  // 6. Interactive pointer hit-testing & 60fps dragging for Entry, SL, and TP lines
  useEffect(() => {
    const container = lwContainerRef.current;
    if (!container || chartEngine !== 'levels' || collapsed) return;

    const hitTestTarget = (clientX: number, clientY: number): DragTarget | null => {
      const series = seriesRef.current;
      if (!series) return null;

      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;

      // Leave price scale (right ~76px) and time axis (bottom ~28px) completely native
      if (x < 0 || x > rect.width - 76 || y < 0 || y > rect.height - 28) {
        return null;
      }

      const entryPrice = entryLevelRef.current;
      const slPrice = slLevelRef.current;
      const tpPrice = tpLevelRef.current;

      const candidates: Array<{ target: DragTarget; dist: number }> = [];
      if (entryModeRef.current !== 'locked' && entryPrice !== null) {
        const yCoord = series.priceToCoordinate(entryPrice);
        if (yCoord !== null) candidates.push({ target: 'entry', dist: Math.abs(y - yCoord) });
      }
      if (!lockedRef.current && slPrice !== null) {
        const yCoord = series.priceToCoordinate(slPrice);
        if (yCoord !== null) candidates.push({ target: 'sl', dist: Math.abs(y - yCoord) });
      }
      if (!lockedRef.current && tpPrice !== null) {
        const yCoord = series.priceToCoordinate(tpPrice);
        if (yCoord !== null) candidates.push({ target: 'tp', dist: Math.abs(y - yCoord) });
      }

      candidates.sort((a, b) => a.dist - b.dist);
      if (candidates.length > 0 && candidates[0].dist <= HIT_RADIUS_PX) {
        return candidates[0].target;
      }
      return null;
    };

    const setChartInteraction = (enabled: boolean) => {
      chartApiRef.current?.applyOptions({
        handleScroll: enabled,
        handleScale: enabled,
      });
    };

    const onPointerMove = (e: PointerEvent) => {
      const series = seriesRef.current;
      if (!series) return;

      if (draggingRef.current) {
        const rect = container.getBoundingClientRect();
        const clampedY = Math.max(4, Math.min(rect.height - 30, e.clientY - rect.top));
        const price = series.coordinateToPrice(clampedY);
        if (price !== null && Number.isFinite(price) && price > 0) {
          if (draggingRef.current === 'entry') {
            const activeEntryMode = entryModeRef.current;
            if (activeEntryMode !== 'locked') {
              onDragEntryRef.current(Number(price), activeEntryMode);
            }
          } else if (draggingRef.current === 'sl') {
            onDragSlRef.current(Number(price));
          } else {
            onDragTpRef.current(Number(price));
          }
        }
        return;
      }

      const hit = hitTestTarget(e.clientX, e.clientY);
      setHoveredTarget((prev) => {
        if (prev !== hit) {
          setChartInteraction(hit === null);
        }
        return hit;
      });
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const hit = hitTestTarget(e.clientX, e.clientY);
      if (!hit) return;

      e.preventDefault();
      e.stopPropagation();
      draggingRef.current = hit;
      setDraggingTarget(hit);
      setContextMenu(null);
      setChartInteraction(false);

      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
    };

    const finishDrag = (e?: PointerEvent) => {
      if (!draggingRef.current) return;
      draggingRef.current = null;
      setDraggingTarget(null);
      if (e) {
        try {
          if (container.hasPointerCapture(e.pointerId)) {
            container.releasePointerCapture(e.pointerId);
          }
        } catch {
          // ignore
        }
      }
      setChartInteraction(true);
    };

    const onMouseDownCapture = (e: MouseEvent) => {
      if (e.button !== 0) return;
      if (draggingRef.current || hitTestTarget(e.clientX, e.clientY)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onPointerLeave = () => {
      if (!draggingRef.current) {
        setHoveredTarget(null);
        setChartInteraction(true);
      }
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerdown', onPointerDown, true);
    container.addEventListener('mousedown', onMouseDownCapture, true);
    container.addEventListener('pointerup', finishDrag);
    container.addEventListener('pointercancel', finishDrag);
    container.addEventListener('pointerleave', onPointerLeave);

    return () => {
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onPointerDown, true);
      container.removeEventListener('mousedown', onMouseDownCapture, true);
      container.removeEventListener('pointerup', finishDrag);
      container.removeEventListener('pointercancel', finishDrag);
      container.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [instrument.id, timeframe, chartEngine, collapsed]);

  // Clear hover/drag state cleanly if user locks the active target
  useEffect(() => {
    if (
      (levelsLocked && (draggingRef.current === 'sl' || draggingRef.current === 'tp')) ||
      (entryDragMode === 'locked' && draggingRef.current === 'entry')
    ) {
      draggingRef.current = null;
      setDraggingTarget(null);
      setHoveredTarget(null);
      chartApiRef.current?.applyOptions({ handleScroll: true, handleScale: true });
    } else if (levelsLocked && entryDragMode === 'locked') {
      setHoveredTarget(null);
      chartApiRef.current?.applyOptions({ handleScroll: true, handleScale: true });
    }
  }, [levelsLocked, entryDragMode]);

  // 7. Full TradingView Advanced Chart embed widget (FXCM / FOREXCOM + drawing tools + local timezone)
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
        timezone: localTimezone,
        theme: 'dark',
        style: '1',
        locale: locale === 'ru' ? 'ru' : 'en',
        backgroundColor: 'rgba(17, 13, 28, 1)',
        gridColor: 'rgba(54, 43, 86, 0.35)',
        hide_top_toolbar: false,
        hide_side_toolbar: false,
        withdateranges: true,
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
  }, [instrument.tradingViewSymbol, locale, localTimezone, chartEngine, collapsed]);

  const handleChartContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    if (chartEngine !== 'levels') return;
    e.preventDefault();
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;

    const menuWidth = 284;
    const menuHeight = 276;
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;
    const x = Math.max(8, Math.min(rect.width - menuWidth - 8, rawX));
    const y = Math.max(8, Math.min(rect.height - menuHeight - 8, rawY));
    setContextMenu({ x, y });
  };

  const handleResetChartScale = () => {
    const chart = chartApiRef.current;
    if (!chart) return;
    if (candles.length > 90) {
      chart.timeScale().setVisibleLogicalRange({
        from: candles.length - 85,
        to: candles.length + 4,
      });
    } else {
      chart.timeScale().fitContent();
    }
    chart.priceScale('right').applyOptions({ autoScale: true });
    setContextMenu(null);
  };

  const statusText = isWeekendClosed
    ? locale === 'ru'
      ? 'Закрыт'
      : 'Closed'
    : quote?.freshness === 'live'
      ? t.quoteStatus.live
      : quote?.freshness === 'cached'
        ? t.quoteStatus.cached
        : t.quoteStatus.fallback;

  const statusDotColor = isWeekendClosed
    ? 'bg-[#8E82AF]'
    : quote?.freshness === 'live'
      ? 'bg-[#34C38F]'
      : quote?.freshness === 'cached'
        ? 'bg-[#E5A94C]'
        : 'bg-[#7D729B]';

  const externalUrl = `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(instrument.tradingViewSymbol)}`;
  const activeTarget = draggingTarget ?? hoveredTarget;
  const isNsCursor =
    activeTarget === 'entry'
      ? entryDragMode !== 'locked'
      : activeTarget !== null && !levelsLocked;

  return (
    <section
      className={`relative z-0 isolate flex flex-col overflow-hidden rounded-[16px] border border-[#27203A] bg-[#14111F] ${
        collapsed
          ? 'h-auto'
          : 'h-[470px] lg:h-[calc(100vh-108px)] lg:min-h-[520px] lg:max-h-[700px]'
      }`}
    >
      {/* Compact single-row chart header bar (identical layout in RU and EN) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#241D37] bg-[#110E1B] px-3.5 py-2.5 sm:flex-nowrap">
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-sm font-bold text-[#F3F0FA]">
            {instrument.displaySymbol}
          </span>
          <span className="hidden truncate rounded-md border border-[#2A2242] bg-[#181328] px-2 py-0.5 font-mono text-[11px] text-[#9A8DBB] sm:inline-block">
            {instrument.tradingViewSymbol}
          </span>
          {quote && (
            <span
              title={
                isWeekendClosed
                  ? locale === 'ru'
                    ? 'Рынок закрыт на выходные (Пт 22:00 – Вс 22:00 UTC). Показана цена закрытия.'
                    : 'Market closed for the weekend (Fri 22:00 – Sun 22:00 UTC). Showing closing price.'
                  : `${quote.provider}`
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#28213D] bg-[#151123] px-2 py-0.5 text-[11px] text-[#C8BEE3]"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusDotColor}`} />
              <span className="font-medium">{statusText}</span>
              <span className="font-mono tabular-nums text-[#F3F0FA]">
                {formatPriceString(quote.price, instrument.priceDecimals)}
              </span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex rounded-[8px] border border-[#2A2240] bg-[#0D0A16] p-0.5">
            <button
              type="button"
              onClick={() => setChartEngine('levels')}
              className={`rounded-[6px] px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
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
              className={`rounded-[6px] px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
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
            className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#2A2240] bg-[#161224] text-[#9E92BF] transition-colors hover:border-[#433668] hover:text-[#F3F0FA]"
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
            aria-label={t.chart.openExternal}
            className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[#2A2240] bg-[#161224] text-[#B0A4CF] transition-colors hover:border-[#433668] hover:text-[#F3F0FA]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="inline-flex h-7 items-center gap-1 rounded-[8px] border border-[#2A2240] bg-[#161224] px-2 text-xs text-[#9E92BF] hover:border-[#433668] hover:text-[#F3F0FA] lg:hidden"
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

      {/* Sub-toolbar for Levels chart: Timeframe pills + Lock/Free toggle + Level readout */}
      {!collapsed && chartEngine === 'levels' && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#201933] bg-[#130F20] px-3.5 py-1.5">
          <div className="flex items-center gap-1.5">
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

            <span className="h-3.5 w-px bg-[#28203E]" aria-hidden="true" />

            <button
              type="button"
              onClick={() => setLevelsLocked((prev) => !prev)}
              title={
                locale === 'ru'
                  ? 'Правый клик по графику или нажмите сюда, чтобы закрепить или освободить уровни SL/TP'
                  : 'Right-click on chart or click here to lock/unlock dragging SL/TP levels'
              }
              className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                levelsLocked
                  ? 'border-[#4D3B28] bg-[#211A14] text-[#E5B869]'
                  : 'border-[#2E2548] bg-[#181329] text-[#B9A7EE] hover:border-[#4D3E78]'
              }`}
            >
              {levelsLocked ? (
                <>
                  <Lock className="h-3 w-3" />
                  <span>{locale === 'ru' ? 'Закреплено' : 'Locked'}</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" />
                  <span>{locale === 'ru' ? 'Свободно' : 'Drag SL/TP'}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
            {entryLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#BBA5F7]">
                <span className="h-1.5 w-2.5 rounded-full bg-[#9F84F2]" />
                <span>Entry {formatPriceString(entryLevel, instrument.priceDecimals)}</span>
              </span>
            )}
            {stopLossLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#EA8A97]">
                <span className="h-1.5 w-2.5 rounded-full bg-[#E05D6F]" />
                <span>SL {formatPriceString(stopLossLevel, instrument.priceDecimals)}</span>
              </span>
            )}
            {takeProfitLevel !== null && (
              <span className="inline-flex items-center gap-1 text-[#66D2A9]">
                <span className="h-1.5 w-2.5 rounded-full bg-[#34C38F]" />
                <span>TP {formatPriceString(takeProfitLevel, instrument.priceDecimals)}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Chart canvas / widget viewport filling the exact remaining card height */}
      {!collapsed && (
        <div
          ref={viewportRef}
          onContextMenu={handleChartContextMenu}
          className="relative min-h-0 flex-1 bg-[#110D1C]"
        >
          {chartEngine === 'levels' ? (
            <>
              <div
                ref={lwContainerRef}
                className={`absolute inset-0 h-full w-full ${isNsCursor ? 'chart-drag-ns' : ''}`}
              />

              {/* Subtle top-left feed badge + interactive drag status */}
              <div className="pointer-events-none absolute top-2 left-2.5 z-10 flex items-center gap-1.5">
                <span className="rounded-md border border-[#241D37]/80 bg-[#0E0B18]/78 px-2 py-0.5 text-[10px] text-[#8B7FAE] backdrop-blur-xs">
                  {candleProvider === 'MT5 Broker Feed'
                    ? 'Market Data Feed'
                    : candleProvider || 'Market Data Feed'}
                </span>

                {activeTarget && isNsCursor && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#44356B] bg-[#1B1530]/92 px-2 py-0.5 text-[10px] font-medium text-[#E5DEF8] shadow-sm">
                    <MoveVertical className="h-3 w-3 text-[#A58BF2]" />
                    <span>
                      {activeTarget === 'entry'
                        ? entryDragMode === 'within-bounds'
                          ? locale === 'ru'
                            ? 'Entry · внутри SL и TP'
                            : 'Entry · between SL & TP'
                          : locale === 'ru'
                            ? 'Entry · с фиксир. SL и TP'
                            : 'Entry · fixed SL & TP distance'
                        : activeTarget === 'sl'
                          ? locale === 'ru'
                            ? 'Перетащите Stop-Loss'
                            : 'Drag Stop-Loss'
                          : locale === 'ru'
                            ? 'Перетащите Take Profit'
                            : 'Drag Take Profit'}
                    </span>
                  </span>
                )}
              </div>

              {/* Custom Right-Click Context Menu: SL/TP lock + 3 Entry movement modes */}
              {contextMenu && (
                <div
                  role="menu"
                  onMouseDown={(e) => e.stopPropagation()}
                  style={{ left: contextMenu.x, top: contextMenu.y }}
                  className="absolute z-30 w-[284px] overflow-hidden rounded-[12px] border border-[#382C58] bg-[#181328]/97 p-1.5 text-xs text-[#E4DDF7] shadow-[0_18px_46px_rgba(4,2,10,0.88)] backdrop-blur-md"
                >
                  <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#7F739F]">
                    {locale === 'ru' ? 'Стоп-лосс и Тейк-профит' : 'Stop-Loss & Take Profit'}
                  </div>

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={!levelsLocked}
                    onClick={() => {
                      setLevelsLocked(false);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-[#261E40]"
                  >
                    <span className="flex items-center gap-2">
                      <Unlock className="h-3.5 w-3.5 shrink-0 text-[#A48BF2]" />
                      <span>
                        {locale === 'ru'
                          ? 'Свободное перемещение SL / TP'
                          : 'Free movement (SL / TP)'}
                      </span>
                    </span>
                    {!levelsLocked && <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />}
                  </button>

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={levelsLocked}
                    onClick={() => {
                      setLevelsLocked(true);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-[#261E40]"
                  >
                    <span className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#E5B869]" />
                      <span>
                        {locale === 'ru' ? 'Зафиксировать SL / TP' : 'Lock SL / TP'}
                      </span>
                    </span>
                    {levelsLocked && <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />}
                  </button>

                  <div className="my-1.5 border-t border-[#2A2242]" />

                  <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#7F739F]">
                    {locale === 'ru' ? 'Точка входа (Entry)' : 'Entry Level'}
                  </div>

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={entryDragMode === 'locked'}
                    onClick={() => {
                      setEntryDragMode('locked');
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-[#261E40]"
                  >
                    <span className="flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[#E5B869]" />
                      <span>
                        {locale === 'ru' ? 'Зафиксировать Entry' : 'Lock Entry'}
                      </span>
                    </span>
                    {entryDragMode === 'locked' && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={entryDragMode === 'fixed-distance'}
                    onClick={() => {
                      setEntryDragMode('fixed-distance');
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-[#261E40]"
                  >
                    <span className="flex items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 shrink-0 text-[#A48BF2]" />
                      <span>
                        {locale === 'ru'
                          ? 'С фиксир. расстоянием SL / TP'
                          : 'Fixed distance to SL & TP'}
                      </span>
                    </span>
                    {entryDragMode === 'fixed-distance' && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={entryDragMode === 'within-bounds'}
                    onClick={() => {
                      setEntryDragMode('within-bounds');
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-[#261E40]"
                  >
                    <span className="flex items-center gap-2">
                      <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#66D2A9]" />
                      <span>
                        {locale === 'ru'
                          ? 'Внутри выставленных SL и TP'
                          : 'Slide between fixed SL & TP'}
                      </span>
                    </span>
                    {entryDragMode === 'within-bounds' && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[#34C38F]" />
                    )}
                  </button>

                  <div className="my-1.5 border-t border-[#2A2242]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleResetChartScale}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[#B8AED4] transition-colors hover:bg-[#261E40] hover:text-[#F3F0FA]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {locale === 'ru' ? 'Сбросить масштаб графика' : 'Reset chart view'}
                    </span>
                  </button>
                </div>
              )}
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
