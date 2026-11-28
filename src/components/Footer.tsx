import { useState } from 'react';
import { SITE_CONFIG } from '../config/site';
import type { TranslationDictionary } from '../i18n/types';
import { LegalModal } from './LegalModal';

interface FooterProps {
  t: TranslationDictionary;
}

export function Footer({ t }: FooterProps) {
  const [legalDoc, setLegalDoc] = useState<'disclaimer' | 'privacy' | null>(null);

  return (
    <>
      <footer className="mt-10 border-t border-[#221B35] bg-[#0B0912]/80">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-[#7E739C] sm:flex-row sm:items-center sm:px-6">
          <div>
            <span className="font-semibold text-[#B9AEE0]">{SITE_CONFIG.brandName}</span>
            <span className="mx-2 text-[#3B3058]">·</span>
            <span>{t.footer.tagline}</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalDoc('disclaimer')}
              className="transition-colors hover:text-[#DDD6F3]"
            >
              {t.footer.disclaimerBtn}
            </button>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="transition-colors hover:text-[#DDD6F3]"
            >
              {t.footer.privacyBtn}
            </button>
            <span className="font-mono text-[11px] text-[#5F567A]">
              © {new Date().getFullYear()} {SITE_CONFIG.brandName}
            </span>
          </div>
        </div>
      </footer>

      <LegalModal
        open={legalDoc === 'disclaimer'}
        title={t.footer.disclaimerTitle}
        paragraphs={t.footer.disclaimerBody}
        closeLabel={t.footer.close}
        onClose={() => setLegalDoc(null)}
      />
      <LegalModal
        open={legalDoc === 'privacy'}
        title={t.footer.privacyTitle}
        paragraphs={t.footer.privacyBody}
        closeLabel={t.footer.close}
        onClose={() => setLegalDoc(null)}
      />
    </>
  );
}
