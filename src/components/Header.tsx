import { useEffect, useRef, useState } from 'react';
import { Check, Crown, LogOut, MailWarning, Search, User } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { useAuth } from '../context/AuthContext';
import { formatPriceString } from '../engine/parser';
import { saasApi } from '../services/api';
import type { TranslationDictionary } from '../i18n/types';
import type { Instrument, LiveQuote, Locale } from '../types/trading';

export type AppPage = 'calculator' | 'guide' | 'pricing' | 'terms' | 'privacy' | 'refund';

interface HeaderProps {
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
  activePage: AppPage;
  onNavigate: (path: string) => void;
  instrument: Instrument;
  quote: LiveQuote | null;
  onOpenSymbolModal: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenUpgrade: () => void;
  t: TranslationDictionary;
}

export function Header({
  locale,
  onLocaleChange,
  activePage,
  onNavigate,
  instrument,
  quote,
  onOpenSymbolModal,
  onOpenAuth,
  onOpenUpgrade,
  t,
}: HeaderProps) {
  const { user, isPro, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const menuRef = useRef<HTMLDivElement>(null);

  const delta = quote?.changePercent;
  const hasDelta = typeof delta === 'number' && Number.isFinite(delta);
  const isRu = locale === 'ru';

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  const handleResendVerification = async () => {
    setResendState('sending');
    try {
      await saasApi.resendVerification(locale);
      setResendState('sent');
    } catch {
      setResendState('idle');
    }
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const guideShortLabel = isRu ? 'Справочник' : 'Guide';
  const pricingLabel = isRu ? 'Тарифы' : 'Pricing';

  return (
    <header
      data-app-header="true"
      className="sticky top-0 z-40 border-b border-[#241D37]/90 bg-[#0B0912]/96 backdrop-blur-md"
    >
      <div className="mx-auto flex h-[54px] max-w-[1360px] flex-nowrap items-center justify-between gap-2 px-3.5 sm:px-6 md:h-[60px]">
        {/* Brand + primary workspace tabs */}
        <div className="flex min-w-0 shrink-0 items-center gap-3 lg:gap-5">
          <a
            href="/"
            onClick={(e) => handleNavClick(e, '/')}
            className="flex shrink-0 items-center gap-2 text-left focus:outline-none sm:gap-2.5"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#382C59] bg-[#161224]">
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
            <span className="whitespace-nowrap text-[15px] font-bold tracking-tight text-[#F3F0FA] sm:text-[16px]">
              {SITE_CONFIG.brandName}
            </span>
          </a>

          <nav
            aria-label="Workspace sections"
            className="hidden shrink-0 items-center rounded-[10px] border border-[#251E39] bg-[#120F1D] p-0.5 md:flex"
          >
            <a
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className={`whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors lg:px-3.5 lg:text-[13px] ${
                activePage === 'calculator'
                  ? 'bg-[#241C3B] text-[#F3F0FA]'
                  : 'text-[#978CB5] hover:text-[#DDD6F3]'
              }`}
            >
              {t.nav.calculator}
            </a>
            <a
              href="/guide"
              onClick={(e) => handleNavClick(e, '/guide')}
              className={`whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors lg:px-3.5 lg:text-[13px] ${
                activePage === 'guide'
                  ? 'bg-[#241C3B] text-[#F3F0FA]'
                  : 'text-[#978CB5] hover:text-[#DDD6F3]'
              }`}
            >
              {guideShortLabel}
            </a>
            <a
              href="/pricing"
              onClick={(e) => handleNavClick(e, '/pricing')}
              className={`whitespace-nowrap rounded-[8px] px-2.5 py-1.5 text-[12.5px] font-semibold transition-colors lg:px-3.5 lg:text-[13px] ${
                activePage === 'pricing'
                  ? 'bg-[#241C3B] text-[#F3F0FA]'
                  : 'text-[#978CB5] hover:text-[#DDD6F3]'
              }`}
            >
              {pricingLabel}
            </a>
          </nav>
        </div>

        {/* Right utility bar: quick ticker switcher + locale toggle + account */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:gap-2.5">
          <button
            type="button"
            onClick={onOpenSymbolModal}
            className="group flex shrink-0 items-center gap-1.5 rounded-[10px] border border-[#2A2240] bg-[#14111F] px-2 py-1.5 text-left transition-colors hover:border-[#4A3B73] hover:bg-[#191428] sm:px-2.5 lg:gap-2.5 lg:px-3"
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-[#877AA8] group-hover:text-[#B9A7EE]" />
            <span className="max-w-[74px] truncate whitespace-nowrap font-mono text-[12px] font-semibold text-[#F3F0FA] sm:max-w-none sm:text-[12.5px] lg:text-[13px]">
              {instrument.displaySymbol}
            </span>
            {quote && (
              <span className="hidden items-center gap-1.5 border-l border-[#2B2342] pl-2.5 font-mono text-[12px] tabular-nums xl:inline-flex">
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
            <kbd className="hidden rounded border border-[#2F2647] bg-[#0D0A16] px-1.5 py-0.5 font-mono text-[10px] text-[#7A6E99] xl:inline-block">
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
              className={`rounded-[7px] px-2 py-1 text-xs font-semibold transition-colors sm:px-2.5 ${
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
              className={`rounded-[7px] px-2 py-1 text-xs font-semibold transition-colors sm:px-2.5 ${
                locale === 'en'
                  ? 'bg-[#8B6CE8] text-white'
                  : 'text-[#8F84AD] hover:text-[#E2DCF5]'
              }`}
            >
              EN
            </button>
          </div>

          {/* Account / Pro Auth Trigger */}
          {user ? (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                className="flex h-[34px] items-center gap-2 rounded-[10px] border border-[#2F264A] bg-[#151124] px-2.5 text-xs font-semibold text-[#EFEAFD] transition-colors hover:border-[#4D3E78]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#241B3E] font-mono text-[11px] font-bold text-[#C5B4F6]">
                  {user.nickname.charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-[96px] truncate lg:inline">{user.nickname}</span>
                {isPro && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#2A1F14] px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-[#E5B869]">
                    PRO
                  </span>
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 z-50 mt-2 w-[248px] overflow-hidden rounded-[12px] border border-[#382C58] bg-[#161224] p-1.5 shadow-[0_18px_48px_rgba(4,2,10,0.88)]">
                  <div className="border-b border-[#251E3B] px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[#F3F0FA]">
                        {user.nickname}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          isPro
                            ? 'bg-[#2A1F14] text-[#E5B869]'
                            : 'bg-[#221B36] text-[#9E92BF]'
                        }`}
                      >
                        {isPro ? 'Pro' : 'Free'}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#887CA8]">{user.email}</div>
                  </div>

                  {!user.emailVerified && (
                    <div className="my-1 rounded-[8px] border border-[#4D3B25] bg-[#211912] px-2.5 py-2 text-[11px] text-[#E9C480]">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <MailWarning className="h-3.5 w-3.5 shrink-0" />
                        <span>{isRu ? 'Почта не подтверждена' : 'Email not verified'}</span>
                      </div>
                      <button
                        type="button"
                        disabled={resendState !== 'idle'}
                        onClick={handleResendVerification}
                        className="mt-1 text-[10.5px] font-semibold text-[#F6D79A] underline hover:text-white disabled:opacity-60"
                      >
                        {resendState === 'sent'
                          ? isRu
                            ? 'Письмо отправлено'
                            : 'Verification email sent'
                          : isRu
                            ? 'Отправить письмо повторно'
                            : 'Resend verification email'}
                      </button>
                    </div>
                  )}

                  {!isPro ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenUpgrade();
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-[8px] bg-[#23193C] px-3 py-2 text-left text-xs font-semibold text-[#E8DEFF] transition-colors hover:bg-[#302252]"
                    >
                      <Crown className="h-3.5 w-3.5 text-[#E5B869]" />
                      <span>{isRu ? 'Перейти на Pro ($5/мес)' : 'Upgrade to Pro ($5/mo)'}</span>
                    </button>
                  ) : (
                    <div className="mt-1 flex items-center gap-2 rounded-[8px] px-3 py-1.5 text-[11px] text-[#66D2A9]">
                      <Check className="h-3.5 w-3.5" />
                      <span>{isRu ? 'Подписка Pro активна' : 'Pro subscription active'}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      setMenuOpen(false);
                      await logout();
                    }}
                    className="mt-1 flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-medium text-[#B8AED4] transition-colors hover:bg-[#231B38] hover:text-[#F3F0FA]"
                  >
                    <LogOut className="h-3.5 w-3.5 text-[#8E82AF]" />
                    <span>{isRu ? 'Выйти' : 'Sign out'}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] border border-[#2F264A] bg-[#151124] px-2.5 text-xs font-semibold text-[#E4DDF7] transition-colors hover:border-[#8B6CE8] hover:text-white lg:px-3"
            >
              <User className="h-3.5 w-3.5 shrink-0 text-[#9F84F2]" />
              <span className="hidden whitespace-nowrap sm:inline">{isRu ? 'Войти' : 'Sign in'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile portrait workspace tabs — single-line concise labels */}
      <div className="border-t border-[#1E1830] px-3.5 py-2 md:hidden">
        <div className="grid grid-cols-3 rounded-[10px] border border-[#251E39] bg-[#120F1D] p-0.5">
          <a
            href="/"
            onClick={(e) => handleNavClick(e, '/')}
            className={`flex items-center justify-center whitespace-nowrap rounded-[8px] px-1.5 py-1.5 text-center text-xs font-semibold transition-colors ${
              activePage === 'calculator'
                ? 'bg-[#241C3B] text-[#F3F0FA]'
                : 'text-[#978CB5]'
            }`}
          >
            {t.nav.calculator}
          </a>
          <a
            href="/guide"
            onClick={(e) => handleNavClick(e, '/guide')}
            className={`flex items-center justify-center whitespace-nowrap rounded-[8px] px-1.5 py-1.5 text-center text-xs font-semibold transition-colors ${
              activePage === 'guide'
                ? 'bg-[#241C3B] text-[#F3F0FA]'
                : 'text-[#978CB5]'
            }`}
          >
            {guideShortLabel}
          </a>
          <a
            href="/pricing"
            onClick={(e) => handleNavClick(e, '/pricing')}
            className={`flex items-center justify-center whitespace-nowrap rounded-[8px] px-1.5 py-1.5 text-center text-xs font-semibold transition-colors ${
              activePage === 'pricing'
                ? 'bg-[#241C3B] text-[#F3F0FA]'
                : 'text-[#978CB5]'
            }`}
          >
            {pricingLabel}
          </a>
        </div>
      </div>
    </header>
  );
}
