import { useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import type { TranslationDictionary } from '../i18n/types';
import type { Locale } from '../types/trading';
import { LegalModal } from './LegalModal';

interface FooterProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  t: TranslationDictionary;
}

export function Footer({ locale, onNavigate, t }: FooterProps) {
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const isRu = locale === 'ru';

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <>
      <footer className="mt-10 border-t border-[#221B35] bg-[#0B0912]/80">
        <div className="mx-auto max-w-[1360px] space-y-3 px-4 py-6 text-xs text-[#7E739C] sm:px-6">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <span className="font-semibold text-[#B9AEE0]">{SITE_CONFIG.brandName}</span>
              <span className="mx-2 text-[#3B3058]">·</span>
              <span>{t.footer.tagline}</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href="/pricing"
                onClick={(e) => handleLinkClick(e, '/pricing')}
                className="transition-colors hover:text-[#DDD6F3]"
              >
                {isRu ? 'Тарифы' : 'Pricing'}
              </a>
              <a
                href="/terms"
                onClick={(e) => handleLinkClick(e, '/terms')}
                className="transition-colors hover:text-[#DDD6F3]"
              >
                {isRu ? 'Условия' : 'Terms'}
              </a>
              <a
                href="/privacy"
                onClick={(e) => handleLinkClick(e, '/privacy')}
                className="transition-colors hover:text-[#DDD6F3]"
              >
                {isRu ? 'Конфиденциальность' : 'Privacy'}
              </a>
              <a
                href="/refund"
                onClick={(e) => handleLinkClick(e, '/refund')}
                className="transition-colors hover:text-[#DDD6F3]"
              >
                {isRu ? 'Возврат' : 'Refunds'}
              </a>
              <button
                type="button"
                onClick={() => setDisclaimerOpen(true)}
                className="transition-colors hover:text-[#DDD6F3]"
              >
                {t.footer.disclaimerBtn}
              </button>
              <a
                href={`mailto:${SITE_CONFIG.contactEmail}`}
                className="font-mono text-[11px] text-[#9689B8] transition-colors hover:text-[#DDD6F3]"
              >
                {SITE_CONFIG.contactEmail}
              </a>
              <span className="font-mono text-[11px] text-[#5F567A]">
                © {new Date().getFullYear()} {SITE_CONFIG.brandName}
              </span>
            </div>
          </div>

          <p className="border-t border-[#1B152B] pt-3 text-[11px] leading-relaxed text-[#6E658A]">
            {isRu
              ? 'Исключительно для информационных и математических расчётов. Не является финансовой, инвестиционной или торговой рекомендацией.'
              : 'For informational and mathematical calculation purposes only. Not financial, investment, or trading advice.'}
          </p>
        </div>
      </footer>

      <LegalModal
        open={disclaimerOpen}
        title={t.footer.disclaimerTitle}
        paragraphs={t.footer.disclaimerBody}
        closeLabel={t.footer.close}
        onClose={() => setDisclaimerOpen(false)}
      />
    </>
  );
}
