import { ArrowRight, BookOpen, Calculator, Sigma } from 'lucide-react';
import type { GuideExampleItem, TranslationDictionary } from '../i18n/types';

interface GuidePanelProps {
  onLoadExample: (example: GuideExampleItem) => void;
  t: TranslationDictionary;
}

export function GuidePanel({ onLoadExample, t }: GuidePanelProps) {
  return (
    <div className="space-y-8">
      {/* Intro card */}
      <section className="rounded-[16px] border border-[#28213D] bg-[#14111F] p-6 sm:p-7">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] border border-[#352A54] bg-[#1B162C] text-[#A48DF0]">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#F3F0FA] sm:text-2xl">
              {t.guide.title}
            </h1>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[#A398C0]">
              {t.guide.lead}
            </p>
          </div>
        </div>

        {/* 4-Step Quick Start */}
        <h2 className="mt-7 mb-3.5 text-sm font-bold uppercase tracking-wider text-[#998CC0]">
          {t.guide.quickStartTitle}
        </h2>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
          {t.guide.quickStartSteps.map((item) => (
            <div
              key={item.step}
              className="rounded-[12px] border border-[#251E39] bg-[#100D1A] p-4"
            >
              <span className="font-mono text-xs font-bold text-[#8B6CE8]">
                {item.step}
              </span>
              <h3 className="mt-2 text-sm font-bold text-[#F3F0FA]">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#9C91BA]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Worked Examples */}
      <section className="rounded-[16px] border border-[#28213D] bg-[#14111F] p-6 sm:p-7">
        <div className="flex items-center gap-2.5">
          <Calculator className="h-4.5 w-4.5 text-[#9F84F2]" />
          <h2 className="text-lg font-bold text-[#F3F0FA]">{t.guide.examplesTitle}</h2>
        </div>
        <p className="mt-1 text-sm text-[#988DB8]">{t.guide.examplesSubtitle}</p>

        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {t.guide.examples.map((ex) => (
            <article
              key={ex.id}
              className="flex flex-col justify-between rounded-[14px] border border-[#28213D] bg-[#100D1A] p-5 transition-colors hover:border-[#3E3261]"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md border border-[#342954] bg-[#1B162C] px-2 py-0.5 text-[11px] font-semibold text-[#B9A7EE]">
                    {ex.tag}
                  </span>
                  <span className="font-mono text-[11px] text-[#7F749F]">
                    {ex.accountCurrency}
                  </span>
                </div>

                <h3 className="mt-3 text-base font-bold text-[#F3F0FA]">{ex.title}</h3>
                <p className="mt-1 font-mono text-xs text-[#A99DC9]">{ex.subtitle}</p>

                <div className="mt-3 rounded-[10px] border border-[#233834] bg-[#0E1719] px-3 py-2 font-mono text-xs font-semibold text-[#66D2A9]">
                  {ex.summaryResult}
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#9F94BD]">
                  {ex.explanation}
                </p>
              </div>

              <div className="mt-4 pt-2">
                <button
                  type="button"
                  onClick={() => onLoadExample(ex)}
                  className="inline-flex items-center gap-2 rounded-[10px] border border-[#3C2F61] bg-[#1C1630] px-3.5 py-2 text-xs font-semibold text-[#E8E2FA] transition-colors hover:border-[#8B6CE8] hover:bg-[#8B6CE8] hover:text-white"
                >
                  <span>{t.guide.loadExampleBtn}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Option-by-Option Glossary */}
      <section className="rounded-[16px] border border-[#28213D] bg-[#14111F] p-6 sm:p-7">
        <h2 className="text-lg font-bold text-[#F3F0FA]">{t.guide.glossaryTitle}</h2>
        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {t.guide.glossaryItems.map((item) => (
            <div
              key={item.term}
              className="rounded-[12px] border border-[#251E39] bg-[#100D1A] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#F3F0FA]">{item.term}</h3>
                <span className="rounded bg-[#1B162C] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#9D8FD0]">
                  {item.badge}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#9C91BA]">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Formulas */}
      <section className="rounded-[16px] border border-[#28213D] bg-[#14111F] p-6 sm:p-7">
        <div className="flex items-center gap-2">
          <Sigma className="h-4.5 w-4.5 text-[#9F84F2]" />
          <h2 className="text-lg font-bold text-[#F3F0FA]">{t.guide.formulasTitle}</h2>
        </div>
        <p className="mt-1 text-sm text-[#988DB8]">{t.guide.formulasSubtitle}</p>

        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {t.guide.formulas.map((f) => (
            <div
              key={f.name}
              className="rounded-[12px] border border-[#261F3B] bg-[#100D1A] p-4"
            >
              <div className="text-xs font-semibold text-[#C8BFE3]">{f.name}</div>
              <code className="mt-2 block overflow-x-auto rounded-[8px] border border-[#221B35] bg-[#0B0912] px-3 py-2 font-mono text-xs text-[#BDA9F5]">
                {f.expr}
              </code>
              <p className="mt-2 text-xs text-[#8D82AC]">{f.note}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
