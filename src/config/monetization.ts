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
  const adsenseClient =
    (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined) || DEFAULT_ADSENSE_CLIENT;
  const leaderboardSlot =
    (import.meta.env.VITE_ADSENSE_SLOT_LEADERBOARD as string | undefined) ||
    DEFAULT_ADSENSE_SLOT_LEADERBOARD;

  return {
    mode,
    adsenseClient,
    showBrokers: false,
    slots: {
      leaderboard: leaderboardSlot,
      companion: (import.meta.env.VITE_ADSENSE_SLOT_COMPANION as string | undefined) ?? '',
    },
    brokers: [],
  };
}
