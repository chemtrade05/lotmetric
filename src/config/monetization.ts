import type { MonetizationMode } from '../types/trading';

export interface BrokerPartnerCard {
  id: string;
  name: string;
  badgeRu: string;
  badgeEn: string;
  spreadFrom: string;
  minLot: string;
  maxLeverage: string;
  platforms: string;
  notesRu: string;
  notesEn: string;
  url: string;
}

export interface MonetizationConfig {
  mode: MonetizationMode;
  adsenseClient: string;
  showBrokers: boolean;
  slots: {
    leaderboard: string;
    companion: string;
  };
  brokers: BrokerPartnerCard[];
}

const DEFAULT_ADSENSE_CLIENT = 'ca-pub-3619537630762529';
const DEFAULT_ADSENSE_SLOT_LEADERBOARD = '9041892160';

function resolveMode(): MonetizationMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const cleanParam = params.get('clean');
    if (cleanParam === '1' || cleanParam === 'true') {
      return 'clean';
    }
    const modeParam = params.get('ads');
    if (modeParam === 'demo' || modeParam === 'live' || modeParam === 'clean') {
      return modeParam;
    }
  }

  const raw = (import.meta.env.VITE_MONETIZATION_MODE as string | undefined)?.toLowerCase();
  if (raw === 'clean' || raw === 'demo' || raw === 'live') {
    return raw;
  }
  return 'live';
}

export function getMonetizationConfig(): MonetizationConfig {
  const mode = resolveMode();
  const explicitBrokers = import.meta.env.VITE_SHOW_AFFILIATE_BROKERS === '1';
  const adsenseClient =
    (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined) || DEFAULT_ADSENSE_CLIENT;
  const leaderboardSlot =
    (import.meta.env.VITE_ADSENSE_SLOT_LEADERBOARD as string | undefined) ||
    DEFAULT_ADSENSE_SLOT_LEADERBOARD;

  return {
    mode,
    adsenseClient,
    showBrokers: mode === 'demo' || (mode === 'live' && explicitBrokers),
    slots: {
      leaderboard: leaderboardSlot,
      companion: (import.meta.env.VITE_ADSENSE_SLOT_COMPANION as string | undefined) ?? '',
    },
    brokers: [
      {
        id: 'ic-raw',
        name: 'IC Markets',
        badgeRu: 'Raw Spread · ECN',
        badgeEn: 'Raw Spread · ECN',
        spreadFrom: '0.0 pip',
        minLot: '0.01',
        maxLeverage: '1:500',
        platforms: 'MT4 / MT5 / cTrader',
        notesRu: 'Контракт 100 oz по XAU/USD и 1 контракт по индексам US30/USTEC.',
        notesEn: 'Standard 100 oz XAU/USD contracts and 1-unit US30/USTEC index CFDs.',
        url: 'https://www.icmarkets.com/global/en/trading-markets/forex',
      },
      {
        id: 'pepperstone',
        name: 'Pepperstone',
        badgeRu: 'Интеграция TradingView',
        badgeEn: 'TradingView Execution',
        spreadFrom: '0.1 pip',
        minLot: '0.01',
        maxLeverage: '1:500',
        platforms: 'TradingView / MT5 / cTrader',
        notesRu: 'Прямая торговля с графиков TradingView, узкие спреды на мажорах и золоте.',
        notesEn: 'Direct execution from TradingView charts with tight major and gold spreads.',
        url: 'https://pepperstone.com/en/trading/markets/',
      },
      {
        id: 'tickmill',
        name: 'Tickmill',
        badgeRu: 'Низкая комиссия',
        badgeEn: 'Low Commission',
        spreadFrom: '0.0 pip',
        minLot: '0.01',
        maxLeverage: '1:500',
        platforms: 'MT4 / MT5 / TradingView',
        notesRu: 'Комиссия от $2 за сторону на Raw-счетах, прозрачные спецификации контрактов.',
        notesEn: 'Commissions from $2 per side on Raw accounts with transparent contract specs.',
        url: 'https://www.tickmill.com/trading/forex',
      },
    ],
  };
}
