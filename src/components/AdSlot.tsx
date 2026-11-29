import { useEffect } from 'react';
import type { MonetizationConfig } from '../config/monetization';
import type { TranslationDictionary } from '../i18n/types';

interface AdSlotProps {
  variant: 'leaderboard' | 'companion';
  config: MonetizationConfig;
  isPro?: boolean;
  t: TranslationDictionary;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function AdSlot({ variant, config, isPro = false, t }: AdSlotProps) {
  const slotId =
    variant === 'leaderboard' ? config.slots.leaderboard : config.slots.companion;
  const isLiveConfigured =
    !isPro && config.mode === 'live' && Boolean(config.adsenseClient) && Boolean(slotId);

  useEffect(() => {
    if (!isLiveConfigured) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // ignore adblock / adsense init rejections
    }
  }, [isLiveConfigured]);

  if (isPro || config.mode === 'clean') {
    return null;
  }

  const minHeightClass =
    variant === 'leaderboard'
      ? 'min-h-[96px] sm:min-h-[98px]'
      : 'min-h-[250px]';

  return (
    <aside
      aria-label={t.monetization.adLabel}
      className={`relative flex flex-col items-center justify-center overflow-hidden rounded-[14px] border border-dashed border-[#2B2342] bg-[#120F1D]/85 px-5 py-4 text-center ${minHeightClass}`}
    >
      <span className="absolute top-2 right-3 rounded bg-[#1B162C] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#7A6E99]">
        {t.monetization.adLabel}
      </span>

      {isLiveConfigured ? (
        <ins
          className="adsbygoogle block w-full"
          style={{ display: 'block' }}
          data-ad-client={config.adsenseClient}
          data-ad-slot={slotId}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        <div className="max-w-xl">
          <div className="font-mono text-xs font-semibold text-[#9E91C2]">
            {variant === 'leaderboard'
              ? t.monetization.adSlotLeaderboardTitle
              : t.monetization.adSlotCompanionTitle}
          </div>
          <p className="mt-1 text-[11px] text-[#6E648B]">
            {variant === 'leaderboard'
              ? t.monetization.adSlotLeaderboardDesc
              : t.monetization.adSlotCompanionDesc}
          </p>
        </div>
      )}
    </aside>
  );
}
