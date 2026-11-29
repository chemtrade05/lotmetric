import { useEffect, useRef } from 'react';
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

let adsenseScriptInjectedFor: string | null = null;

function ensureAdsenseScript(clientId: string): void {
  if (typeof document === 'undefined' || !clientId) return;
  if (adsenseScriptInjectedFor === clientId) return;
  const src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
  if (document.querySelector(`script[src^="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]`)) {
    adsenseScriptInjectedFor = clientId;
    return;
  }
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = src;
  document.head.appendChild(script);
  adsenseScriptInjectedFor = clientId;
}

export function AdSlot({ variant, config, isPro = false, t }: AdSlotProps) {
  const pushedRef = useRef(false);
  const slotId =
    variant === 'leaderboard' ? config.slots.leaderboard : config.slots.companion;
  const shouldLoadAdsense = !isPro && config.mode === 'live' && Boolean(config.adsenseClient);
  const isLiveConfigured = shouldLoadAdsense && Boolean(slotId);

  useEffect(() => {
    if (!shouldLoadAdsense) return;
    ensureAdsenseScript(config.adsenseClient);
  }, [shouldLoadAdsense, config.adsenseClient]);

  useEffect(() => {
    if (!isLiveConfigured || pushedRef.current) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // ignore adblock / adsense init rejections
    }
  }, [isLiveConfigured]);

  if (isPro || config.mode === 'clean') {
    return null;
  }

  // Never show empty placeholder ad boxes in live mode before a real AdSense slot ID is assigned
  if (config.mode === 'live' && !isLiveConfigured) {
    return null;
  }

  const minHeightClass =
    variant === 'leaderboard'
      ? 'min-h-[96px] sm:min-h-[98px]'
      : 'min-h-[250px]';

  return (
    <aside
      aria-label={t.monetization.adLabel}
      className={`relative flex flex-col items-center justify-center overflow-hidden rounded-[14px] border border-[#261F3B] bg-[#120F1D]/85 px-5 py-4 text-center ${minHeightClass}`}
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
