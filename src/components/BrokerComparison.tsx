import { ArrowUpRight } from 'lucide-react';
import type { MonetizationConfig } from '../config/monetization';
import type { TranslationDictionary } from '../i18n/types';
import type { Locale } from '../types/trading';

interface BrokerComparisonProps {
  config: MonetizationConfig;
  locale: Locale;
  t: TranslationDictionary;
}

export function BrokerComparison({ config, locale, t }: BrokerComparisonProps) {
  if (config.mode === 'clean' || config.brokers.length === 0) {
    return null;
  }

  return (
    <section className="rounded-[16px] border border-[#261F3B] bg-[#14111F]/90 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#F3F0FA]">
            {t.monetization.brokersTitle}
          </h2>
          <p className="mt-0.5 text-xs text-[#8E82AE]">
            {t.monetization.brokersSubtitle}
          </p>
        </div>
        <span className="rounded-md border border-[#2D2446] bg-[#110D1C] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#8578A6]">
          {t.monetization.sponsoredBadge}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {config.brokers.map((broker) => (
          <div
            key={broker.id}
            className="flex flex-col justify-between rounded-[12px] border border-[#261F3B] bg-[#100D1A] p-4 transition-colors hover:border-[#3E3261]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#F3F0FA]">{broker.name}</h3>
                <span className="rounded bg-[#1B162C] px-2 py-0.5 text-[10px] font-semibold text-[#B3A1EA]">
                  {locale === 'ru' ? broker.badgeRu : broker.badgeEn}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-y border-[#1F1932] py-2.5 text-center font-mono">
                <div>
                  <div className="text-[10px] text-[#7D729B]">
                    {t.monetization.spreadLabel}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-[#E8E2FA]">
                    {broker.spreadFrom}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7D729B]">
                    {t.monetization.minLotLabel}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-[#E8E2FA]">
                    {broker.minLot}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#7D729B]">
                    {t.monetization.leverageLabel}
                  </div>
                  <div className="mt-0.5 text-xs font-semibold text-[#E8E2FA]">
                    {broker.maxLeverage}
                  </div>
                </div>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#9A8FB9]">
                {locale === 'ru' ? broker.notesRu : broker.notesEn}
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-[#796E98]">
                {broker.platforms}
              </span>
              <a
                href={broker.url}
                rel="nofollow sponsored noopener noreferrer"
                onClick={(e) => {
                  if (broker.url.startsWith('#')) e.preventDefault();
                }}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[#342A54] bg-[#19142A] px-2.5 py-1.5 text-xs font-semibold text-[#D5CBF2] transition-colors hover:border-[#8B6CE8] hover:text-white"
              >
                <span>{t.monetization.openSpecs}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
