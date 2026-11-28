import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, Star, X } from 'lucide-react';
import { INSTRUMENTS } from '../data/instruments';
import { formatPriceString } from '../engine/parser';
import type { TranslationDictionary } from '../i18n/types';
import type { Instrument, Locale, MarketCategory } from '../types/trading';

interface SymbolModalProps {
  open: boolean;
  onClose: () => void;
  selectedId: string;
  onSelect: (instrument: Instrument) => void;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  recents: string[];
  locale: Locale;
  t: TranslationDictionary;
}

type FilterTab = MarketCategory | 'all' | 'favorites' | 'recent';

const CATEGORY_BADGE_COLORS: Record<MarketCategory, string> = {
  forex: 'border-[#332A52] bg-[#1C1630] text-[#B8A5F0]',
  metals: 'border-[#4D3B23] bg-[#241B11] text-[#E3B76B]',
  crypto: 'border-[#254442] bg-[#122423] text-[#5ED1B7]',
  indices: 'border-[#293B57] bg-[#131E2E] text-[#7DB4F5]',
  stocks: 'border-[#4A2B45] bg-[#241322] text-[#E091C9]',
};

export function SymbolModal({
  open,
  onClose,
  selectedId,
  onSelect,
  favorites,
  onToggleFavorite,
  recents,
  locale,
  t,
}: SymbolModalProps) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      document.body.classList.add('modal-open');
      setQuery('');
      setHighlightIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => {
        document.body.classList.remove('modal-open');
      };
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let pool = INSTRUMENTS;

    if (activeTab === 'favorites') {
      const favSet = new Set(favorites);
      pool = INSTRUMENTS.filter((i) => favSet.has(i.id));
    } else if (activeTab === 'recent') {
      pool = recents
        .map((id) => INSTRUMENTS.find((i) => i.id === id))
        .filter((i): i is Instrument => Boolean(i));
    } else if (activeTab !== 'all') {
      pool = INSTRUMENTS.filter((i) => i.category === activeTab);
    }

    if (!q) return pool;

    return pool.filter((item) => {
      const haystack = `${item.id} ${item.displaySymbol} ${item.nameRu} ${item.nameEn} ${item.category} ${item.quoteCurrency}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [query, activeTab, favorites, recents]);

  useEffect(() => {
    setHighlightIndex(0);
  }, [query, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, Math.max(0, filtered.length - 1)));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
      } else if (event.key === 'Enter' && filtered[highlightIndex]) {
        event.preventDefault();
        onSelect(filtered[highlightIndex]);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, highlightIndex, onSelect, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const tabs: FilterTab[] = [
    'all',
    'favorites',
    'recent',
    'forex',
    'metals',
    'crypto',
    'indices',
    'stocks',
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-[#06040C]/82 px-3 pt-5 pb-5 backdrop-blur-sm sm:pt-10 lg:pt-14"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.nav.searchHint}
        className="flex max-h-[86vh] w-full max-w-[800px] flex-col overflow-hidden rounded-[16px] border border-[#32284E] bg-[#14111F] shadow-[0_24px_64px_rgba(3,2,8,0.85)] sm:max-h-[82vh]"
      >
        {/* Search header */}
        <div className="flex shrink-0 items-center gap-3 border-b border-[#251E39] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[#8B6CE8]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.modal.searchPlaceholder}
            className="w-full bg-transparent text-sm text-[#F3F0FA] placeholder-[#6E658A] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-md p-1 text-[#7D729C] hover:bg-[#231B38] hover:text-[#E5DEF8]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#2C2344] bg-[#100D1A] p-1.5 text-[#8E82AF] transition-colors hover:border-[#45376B] hover:text-[#F3F0FA]"
            aria-label={t.footer.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Category tabs */}
        <div className="shrink-0 border-b border-[#231C36] bg-[#100D1A]">
          <div className="modal-tabs-scroll flex items-center gap-2 overflow-x-auto overflow-y-hidden px-4 pt-3.5 pb-4 md:flex-wrap md:overflow-x-visible md:py-3.5">
            {tabs.map((tab) => {
              const active = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  className={`shrink-0 whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-xs font-semibold leading-none transition-colors ${
                    active
                      ? 'bg-[#8B6CE8] text-white'
                      : 'bg-[#191528] text-[#9A8FB9] hover:bg-[#221B36] hover:text-[#E5DEF8]'
                  }`}
                >
                  {t.categories[tab]}
                  {tab === 'favorites' && favorites.length > 0 && (
                    <span className="ml-1 opacity-75">({favorites.length})</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Symbol list */}
        <div className="min-h-0 flex-1 divide-y divide-[#1D172E] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-[#7C729B]">
              {t.modal.noResults}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = item.id === selectedId;
              const isHighlighted = idx === highlightIndex;
              const isFav = favorites.includes(item.id);
              const name = locale === 'ru' ? item.nameRu : item.nameEn;

              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setHighlightIndex(idx)}
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition-colors ${
                    isHighlighted
                      ? 'bg-[#1E1833]'
                      : isSelected
                        ? 'bg-[#181329]'
                        : 'hover:bg-[#191529]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.id);
                      }}
                      aria-label="Favorite"
                      className={`shrink-0 rounded p-1 transition-colors ${
                        isFav
                          ? 'text-[#E5A94C]'
                          : 'text-[#4C4269] hover:text-[#9E90C4]'
                      }`}
                    >
                      <Star
                        className="h-3.5 w-3.5"
                        fill={isFav ? 'currentColor' : 'none'}
                      />
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-[#F3F0FA]">
                          {item.displaySymbol}
                        </span>
                        <span
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${CATEGORY_BADGE_COLORS[item.category]}`}
                        >
                          {t.categories[item.category]}
                        </span>
                      </div>
                      <p className="truncate text-xs text-[#9186B0]">{name}</p>
                    </div>
                  </div>

                  <div className="hidden shrink-0 items-center gap-3 text-right font-mono text-[11px] text-[#8478A6] sm:flex">
                    <span>
                      {t.modal.contractLabel}:{' '}
                      <strong className="font-medium text-[#C5BBE2]">
                        {item.defaultContractSize.toLocaleString('en-US')}
                      </strong>
                    </span>
                    <span>
                      {t.modal.pipLabel}:{' '}
                      <strong className="font-medium text-[#C5BBE2]">
                        {formatPriceString(item.pipSize, item.priceDecimals)}
                      </strong>
                    </span>
                    <span className="rounded bg-[#0E0C17] px-1.5 py-0.5 text-[#A79BC7]">
                      {item.quoteCurrency}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer hint */}
        <div className="flex shrink-0 items-center justify-between border-t border-[#221C35] bg-[#100D1A] px-4 py-2 text-[11px] text-[#756A94]">
          <span>{t.modal.keyboardHint}</span>
          <span className="font-mono">{filtered.length}</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
