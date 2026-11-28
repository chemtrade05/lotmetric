import { Search } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { formatPriceString } from '../engine/parser';
import type { TranslationDictionary } from '../i18n/types';
import type { Instrument, LiveQuote, Locale } from '../types/trading';

interface HeaderProps {
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  activeTab: 'calculator' | 'guide';
  onTabChange: (tab: 'calculator' | 'guide') => void;
  instrument: Instrument;
  quote: LiveQuote | null;
  onOpenSymbolModal: () => void;
  t: TranslationDictionary;
}

export function Header({
  locale,
  onLocaleChange,
  activeTab,
  onTabChange,
  instrument,
  quote,
  onOpenSymbolModal,
  t,
}: HeaderProps) {
  const delta = quote?.changePercent;
  const hasDelta = typeof delta === 'number' && Number.isFinite(delta);

  return (
    <header
      data-app-header="true"
      className="sticky top-0 z-40 border-b border-[#241D37]/90 bg-[#0B0912]/96 backdrop-blur-md md:h-[60px]"
    >
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 md:h-full md:py-0">
        {/* Brand + primary workspace tabs */}
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => onTabChange('calculator')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#382C59] bg-[#161224]">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M5 17V6.5h2.6V14.5h4.2V17H5z"
                  fill="#F3F0FA"
                />
                <rect x="14.5" y="10" width="2.4" height="7" rx="0.8" fill="#8B6CE8" />
                <rect x="18.2" y="6.5" width="2.4" height="10.5" rx="0.8" fill="#34C38F" />
              </svg>
            </span>
            <span className="text-[16px] font-bold tracking-tight text-[#F3F0FA]">
              {SITE_CONFIG.brandName}
            </span>
          </button>

          <nav
            aria-label="Workspace sections"
            className="hidden items-center rounded-[10px] border border-[#251E39] bg-[#120F1D] p-0.5 md:flex"
          >
            <button
              type="button"
              onClick={() => onTabChange('calculator')}
              className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'calculator'
                  ? 'bg-[#241C3B] text-[#F3F0FA]'
                  : 'text-[#978CB5] hover:text-[#DDD6F3]'
              }`}
            >
              {t.nav.calculator}
            </button>
            <button
              type="button"
              onClick={() => onTabChange('guide')}
              className={`rounded-[8px] px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
                activeTab === 'guide'
                  ? 'bg-[#241C3B] text-[#F3F0FA]'
                  : 'text-[#978CB5] hover:text-[#DDD6F3]'
              }`}
            >
              {t.nav.guide}
            </button>
          </nav>
        </div>

        {/* Right utility bar: quick ticker switcher + locale toggle */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSymbolModal}
            className="group flex items-center gap-2.5 rounded-[10px] border border-[#2A2240] bg-[#14111F] px-3 py-1.5 text-left transition-colors hover:border-[#4A3B73] hover:bg-[#191428]"
          >
            <Search className="h-3.5 w-3.5 text-[#877AA8] group-hover:text-[#B9A7EE]" />
            <span className="font-mono text-[13px] font-semibold text-[#F3F0FA]">
              {instrument.displaySymbol}
            </span>
            {quote && (
              <span className="hidden items-center gap-1.5 border-l border-[#2B2342] pl-2.5 font-mono text-[12px] tabular-nums sm:inline-flex">
                <span className="text-[#D4CCE8]">
                  {formatPriceString(quote.price, instrument.priceDecimals)}
                </span>
                {hasDelta && (
                  <span
                    className={
                      delta >= 0 ? 'text-[#34C38F]' : 'text-[#E05D6F]'
                    }
                  >
                    {delta >= 0 ? '+' : ''}
                    {delta.toFixed(2)}%
                  </span>
                )}
              </span>
            )}
            <kbd className="hidden rounded border border-[#2F2647] bg-[#0D0A16] px-1.5 py-0.5 font-mono text-[10px] text-[#7A6E99] lg:inline-block">
              /
            </kbd>
          </button>

          <div
            role="group"
            aria-label="Language"
            className="flex items-center rounded-[10px] border border-[#27203A] bg-[#13101E] p-0.5"
          >
            <button
              type="button"
              onClick={() => onLocaleChange('ru')}
              className={`rounded-[7px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                locale === 'ru'
                  ? 'bg-[#8B6CE8] text-white'
                  : 'text-[#8F84AD] hover:text-[#E2DCF5]'
              }`}
            >
              RU
            </button>
            <button
              type="button"
              onClick={() => onLocaleChange('en')}
              className={`rounded-[7px] px-2.5 py-1 text-xs font-semibold transition-colors ${
                locale === 'en'
                  ? 'bg-[#8B6CE8] text-white'
                  : 'text-[#8F84AD] hover:text-[#E2DCF5]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>

      {/* Mobile workspace tabs */}
      <div className="border-t border-[#1E1830] px-4 py-2 md:hidden">
        <div className="grid grid-cols-2 rounded-[10px] border border-[#251E39] bg-[#120F1D] p-0.5">
          <button
            type="button"
            onClick={() => onTabChange('calculator')}
            className={`rounded-[8px] py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'calculator'
                ? 'bg-[#241C3B] text-[#F3F0FA]'
                : 'text-[#978CB5]'
            }`}
          >
            {t.nav.calculator}
          </button>
          <button
            type="button"
            onClick={() => onTabChange('guide')}
            className={`rounded-[8px] py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'guide'
                ? 'bg-[#241C3B] text-[#F3F0FA]'
                : 'text-[#978CB5]'
            }`}
          >
            {t.nav.guide}
          </button>
        </div>
      </div>
    </header>
  );
}
