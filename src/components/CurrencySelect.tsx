import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { ACCOUNT_CURRENCIES, getCurrencyByCode } from '../data/currencies';
import type { TranslationDictionary } from '../i18n/types';
import type { Locale } from '../types/trading';

interface CurrencySelectProps {
  value: string;
  onChange: (code: string) => void;
  locale: Locale;
  t: TranslationDictionary;
}

export function CurrencySelect({ value, onChange, locale, t }: CurrencySelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<'all' | 'fiat' | 'crypto'>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selected = getCurrencyByCode(value);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    window.setTimeout(() => searchInputRef.current?.focus(), 20);

    const onOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ACCOUNT_CURRENCIES.filter((c) => {
      if (kind !== 'all' && c.kind !== kind) return false;
      if (!q) return true;
      return `${c.code} ${c.nameRu} ${c.nameEn} ${c.symbol}`.toLowerCase().includes(q);
    });
  }, [search, kind]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-[44px] w-full items-center justify-between gap-2 rounded-[10px] border border-[#2B2340] bg-[#0E0C17] px-3.5 text-left transition-colors hover:border-[#44376A] focus:border-[#8B6CE8] focus:outline-none"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-6 min-w-[28px] items-center justify-center rounded-md bg-[#1B162C] px-1.5 font-mono text-xs font-bold text-[#B6A3EE]">
            {selected.symbol}
          </span>
          <span className="truncate text-sm font-semibold text-[#F3F0FA]">
            {selected.code}
          </span>
          <span className="hidden truncate text-xs text-[#857A9F] sm:inline">
            {locale === 'ru' ? selected.nameRu : selected.nameEn}
          </span>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#7E739D] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-[12px] border border-[#352A52] bg-[#161224] shadow-[0_18px_48px_rgba(4,2,10,0.82)]">
          <div className="flex items-center gap-2 border-b border-[#251E3A] px-3 py-2.5">
            <Search className="h-3.5 w-3.5 text-[#877AA8]" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.modal.currencyPlaceholder}
              className="w-full bg-transparent text-xs text-[#F3F0FA] placeholder-[#6D638A] focus:outline-none"
            />
          </div>

          <div className="flex gap-1 border-b border-[#221B35] bg-[#110E1C] px-2.5 py-1.5">
            {(['all', 'fiat', 'crypto'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setKind(tab)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  kind === tab
                    ? 'bg-[#8B6CE8] text-white'
                    : 'text-[#9286B2] hover:bg-[#1E1833] hover:text-[#E5DEF8]'
                }`}
              >
                {tab === 'all'
                  ? t.modal.allCurrencies
                  : tab === 'fiat'
                    ? t.modal.fiatCurrencies
                    : t.modal.cryptoCurrencies}
              </button>
            ))}
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filtered.map((currency) => {
              const active = currency.code === value;
              return (
                <button
                  key={currency.code}
                  type="button"
                  onClick={() => {
                    onChange(currency.code);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                    active
                      ? 'bg-[#251D3E] text-[#F3F0FA]'
                      : 'text-[#CFC7E6] hover:bg-[#1D1730]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-[#B8A6EE]">
                      {currency.code}
                    </span>
                    <span className="text-[#9287B2]">
                      {locale === 'ru' ? currency.nameRu : currency.nameEn}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#7D729D]">
                    {currency.symbol}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
