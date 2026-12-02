import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  Crown,
  Lock,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { useAuth } from '../context/AuthContext';
import { ApiError, saasApi } from '../services/api';
import { ensurePaddleInitialized, openPaddleOverlayCheckout } from '../services/paddle';
import type { Locale } from '../types/trading';

interface PricingPageProps {
  locale: Locale;
  onNavigate: (path: string) => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function PricingPage({ locale, onNavigate, onOpenAuth }: PricingPageProps) {
  const {
    user,
    isPro,
    billingConfigured,
    paddleClientToken,
    paddleEnvironment,
    refreshSession,
  } = useAuth();
  const [interval, setInterval] = useState<'monthly' | 'annual'>('monthly');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [checkoutDone, setCheckoutDone] = useState(false);

  const isRu = locale === 'ru';

  // Auto-initialize Paddle.js if user arrives via a Paddle Default Payment Link (?_ptxn=txn_...)
  useEffect(() => {
    if (typeof window === 'undefined' || !paddleClientToken) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('_ptxn')) return;
    void ensurePaddleInitialized(paddleClientToken, paddleEnvironment, () => {
      setCheckoutDone(true);
      void refreshSession();
      window.setTimeout(() => void refreshSession(), 2500);
    });
  }, [paddleClientToken, paddleEnvironment, refreshSession]);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  const handleUpgrade = async () => {
    setNotice(null);
    if (!user) {
      onOpenAuth('register');
      return;
    }
    setLoading(true);
    try {
      const res = await saasApi.createCheckout(interval);
      if (res.provider === 'paddle' && res.transactionId && (res.clientToken || paddleClientToken)) {
        const opened = await openPaddleOverlayCheckout({
          token: res.clientToken || paddleClientToken || '',
          environment: res.environment || paddleEnvironment,
          transactionId: res.transactionId,
          email: user.email,
          locale,
          successUrl: `${SITE_CONFIG.origin}/pricing?upgraded=1`,
          onCompleted: () => {
            setCheckoutDone(true);
            void refreshSession();
            window.setTimeout(() => void refreshSession(), 2500);
          },
        });
        if (opened) return;
      }
      if (res.url) {
        window.location.href = res.url;
        return;
      }
      setNotice(
        isRu
          ? 'Онлайн-оплата через Paddle находится на финальном этапе модерации. Попробуйте чуть позже.'
          : 'Live Paddle checkout is finalizing verification. Please try again shortly.',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'BILLING_NOT_CONFIGURED') {
        setNotice(
          isRu
            ? 'Онлайн-оплата через Paddle сейчас проходит активацию для lotmetric.trade. Как только шлюз будет одобрен, кнопка оплаты откроет безопасную форму Paddle.'
            : 'Live Paddle checkout for lotmetric.trade is completing verification. Once approved, this button will open secure Paddle checkout.',
        );
      } else {
        setNotice(
          isRu
            ? 'Не удалось открыть окно оплаты. Попробуйте ещё раз.'
            : 'Could not open checkout right now. Please try again.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const freeFeatures = isRu
    ? [
        'Все 72 инструмента: Форекс, металлы, сырьё, крипта, индексы и акции CFD',
        '27 валют депозита с автоподбором кросс-курсов конвертации',
        'Интерактивный график с перетаскиванием Entry, Stop-Loss и Take-Profit',
        'Режим TradingView + сетка Risk/Reward (1:1 — 1:5)',
        'Локальное сохранение избранных тикеров и настроек в браузере',
      ]
    : [
        'All 72 instruments: Forex, Metals, Commodities, Crypto, Indices & Stock CFDs',
        '27 deposit currencies with automatic cross-rate conversion',
        'Interactive candlestick levels with draggable Entry, SL & TP handles',
        'Embedded TradingView mode + Risk/Reward target ladder (1:1 – 1:5)',
        'Local browser persistence for favorites, recents & currency preference',
      ];

  const proFeatures = isRu
    ? [
        'Всё из тарифа Free + 100% чистый интерфейс без рекламы на всех устройствах',
        'До 15 облачных профилей расчётов с пользовательскими правилами баланса и риска',
        'Динамическое автосохранение баланса, процента риска и дневного лимита просадки',
        'Персональные параметры Contract Size, шаг пипса и знаки после запятой для каждого тикера',
        'Панель быстрого копирования расчётных значений в буфер обмена (Лоты · Вход · SL · TP)',
        'Мгновенная синхронизация пресетов между ПК, ноутбуком и телефоном',
      ]
    : [
        'Everything in Free + 100% ad-free workspace across all devices',
        'Up to 15 cloud-synced calculation profiles with custom balance & risk presets',
        'Real-time cloud auto-save for calculation balance, risk rules & daily risk guardrail',
        'Per-instrument Contract Size, pip step & decimal precision overrides inside each profile',
        '1-click Result Clipboard Bar (Lots · Entry · SL · TP) for journals and spreadsheets',
        'Instant cross-device sync between desktop, laptop, and mobile',
      ];

  return (
    <div className="mx-auto max-w-[980px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="inline-flex items-center gap-2 rounded-[10px] border border-[#2B2243] bg-[#14111F] px-3 py-1.5 text-xs font-semibold text-[#C9C0E3] transition-colors hover:border-[#4A3B73] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isRu ? 'Вернуться к калькулятору' : 'Back to Calculator'}</span>
        </a>

        <div className="grid grid-cols-2 rounded-[10px] border border-[#2B2243] bg-[#120F1D] p-1">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={`rounded-[7px] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              interval === 'monthly'
                ? 'bg-[#261E3F] text-[#F3F0FA]'
                : 'text-[#8F84AD] hover:text-[#DDD6F3]'
            }`}
          >
            {isRu ? 'Ежемесячно' : 'Monthly'}
          </button>
          <button
            type="button"
            onClick={() => setInterval('annual')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[7px] px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              interval === 'annual'
                ? 'bg-[#261E3F] text-[#F3F0FA]'
                : 'text-[#8F84AD] hover:text-[#DDD6F3]'
            }`}
          >
            <span>{isRu ? 'Ежегодно' : 'Annual'}</span>
            <span className="rounded bg-[#143027] px-1.5 py-0.5 font-mono text-[10px] text-[#34C38F]">
              -30%
            </span>
          </button>
        </div>
      </div>

      {/* Header block */}
      <div className="rounded-[16px] border border-[#27203A] bg-[#14111F] p-6 sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#9F84F2]">
              {SITE_CONFIG.brandName} · {SITE_CONFIG.domain}
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F3F0FA] sm:text-[28px]">
              {isRu ? 'Простые и прозрачные тарифы' : 'Simple, Transparent Pricing'}
            </h1>
            <p className="mt-1.5 max-w-[620px] text-sm leading-relaxed text-[#A69CC2]">
              {isRu
                ? 'Математический калькулятор размера позиции и графики всегда бесплатны. Подключайте LotMetric Pro, чтобы хранить облачные профили расчётов, настраивать формулы контрактов по инструментам и работать без рекламы.'
                : 'Precision position sizing math and interactive charts remain free forever. Upgrade to LotMetric Pro for cloud-synced calculation profiles, per-symbol contract math overrides, 1-click result copy, and an ad-free workspace.'}
            </p>
          </div>
          <div className="font-mono text-xs text-[#8D81AD]">
            {isRu ? 'Валюта биллинга: USD' : 'Billing currency: USD'}
          </div>
        </div>
      </div>

      {checkoutDone && (
        <div className="rounded-[12px] border border-[#244439] bg-[#10221C] px-4 py-3 text-sm font-medium text-[#7CE0B9]">
          {isRu
            ? 'Оплата получена! Активируем статус LotMetric Pro на вашем аккаунте...'
            : 'Payment received! Activating LotMetric Pro on your account...'}
        </div>
      )}

      {/* Two-column plan breakdown */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Free plan */}
        <section className="flex flex-col justify-between rounded-[16px] border border-[#27203A] bg-[#14111F] p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#F3F0FA]">Free</h2>
              <span className="rounded-[7px] border border-[#2D2446] bg-[#100D1A] px-2.5 py-0.5 font-mono text-[11px] text-[#9A8EBB]">
                {isRu ? 'Навсегда бесплатно' : 'Free forever'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-1.5 font-mono">
              <span className="text-3xl font-bold text-[#F3F0FA] tabular-nums">$0</span>
              <span className="text-xs text-[#8C80AC]">{isRu ? '/ мес' : '/ mo'}</span>
            </div>
            <p className="mt-1.5 text-xs text-[#8E82AF]">
              {isRu
                ? 'Регистрация не требуется · поддерживается ненавязчивой рекламой'
                : 'No account required · supported by non-intrusive display ads'}
            </p>

            <ul className="mt-6 space-y-3">
              {freeFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-[#C6BDE0]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#8B6CE8]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="mt-7 flex h-[42px] w-full items-center justify-center rounded-[10px] border border-[#32284E] bg-[#100D1A] text-xs font-semibold text-[#E5DFFA] transition-colors hover:border-[#4D3D78] hover:bg-[#19142B]"
          >
            {isRu ? 'Открыть калькулятор' : 'Open Calculator'}
          </a>
        </section>

        {/* Pro plan */}
        <section className="flex flex-col justify-between rounded-[16px] border border-[#513D8A] bg-[#151123] p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-[#E5B869]" />
                <h2 className="text-lg font-bold text-[#F3F0FA]">LotMetric Pro</h2>
              </div>
              <span className="rounded-[7px] border border-[#4E3B25] bg-[#211912] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#E5B869]">
                {interval === 'annual'
                  ? isRu
                    ? 'Выгода 30%'
                    : 'Save 30%'
                  : isRu
                    ? 'Мульти-профили'
                    : 'Multi-Preset Pro'}
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-1.5 font-mono">
              <span className="text-3xl font-bold text-[#F3F0FA] tabular-nums">
                {interval === 'monthly' ? '$5' : '$3.50'}
              </span>
              <span className="text-xs text-[#9E92BF]">{isRu ? '/ мес' : '/ mo'}</span>
            </div>
            <p className="mt-1.5 text-xs text-[#A69CC2]">
              {interval === 'monthly'
                ? isRu
                  ? 'Списание $5 каждый месяц · отмена в любой момент'
                  : 'Billed $5 monthly · cancel anytime'
                : isRu
                  ? 'Оплата $42 один раз в год · экономия $18 в год'
                  : 'Billed $42 annually · save $18 per year'}
            </p>

            <ul className="mt-6 space-y-3">
              {proFeatures.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-[13px] text-[#EFEAFD]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#34C38F]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-7 space-y-2.5">
            {notice && (
              <div className="rounded-[10px] border border-[#4D3B25] bg-[#211912] px-3.5 py-2.5 text-xs leading-relaxed text-[#E9C480]">
                {notice}
              </div>
            )}

            {isPro ? (
              <div className="flex h-[44px] items-center justify-center gap-2 rounded-[10px] border border-[#244439] bg-[#10221C] text-xs font-semibold text-[#66D2A9]">
                <Check className="h-4 w-4" />
                <span>{isRu ? 'Тариф LotMetric Pro активен' : 'LotMetric Pro is active'}</span>
              </div>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handleUpgrade}
                className="flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#8B6CE8] text-sm font-semibold text-white transition-colors hover:bg-[#9D82EE] disabled:opacity-55"
              >
                <span>
                  {!user
                    ? isRu
                      ? 'Создать аккаунт и подключить Pro'
                      : 'Sign up & Upgrade to Pro'
                    : loading
                      ? isRu
                        ? 'Открываем Paddle Checkout...'
                        : 'Opening Paddle Checkout...'
                      : billingConfigured
                        ? interval === 'monthly'
                          ? isRu
                            ? 'Оформить Pro за $5/мес'
                            : 'Subscribe to Pro · $5/mo'
                          : isRu
                            ? 'Оформить Pro за $42/год'
                            : 'Subscribe to Pro · $42/yr'
                        : interval === 'monthly'
                          ? isRu
                            ? 'Выбрать Pro · $5/мес'
                            : 'Choose Pro · $5/mo'
                          : isRu
                            ? 'Выбрать Pro · $42/год'
                            : 'Choose Pro · $42/yr'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Standalone Calculator Scope Disclosure */}
      <div className="flex items-start gap-3 rounded-[14px] border border-[#2C2444] bg-[#120F1D] p-4 sm:p-5">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-[#322850] bg-[#181329] text-[#9F84F2]">
          <Calculator className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="text-xs leading-relaxed text-[#A69CC2]">
          <div className="font-semibold text-[#EFEAFD]">
            {isRu
              ? 'Автономный математический калькулятор — без брокерских функций и исполнения сделок'
              : 'Standalone Mathematical Calculator Only — No Brokerage or Trade Execution'}
          </div>
          <p className="mt-1">
            {isRu
              ? 'LotMetric (lotmetric.trade) — это исключительно автономный аналитический и образовательный программный инструмент для математического расчёта риска и размера позиции. Сервис не подключается к брокерам, биржам или торговым счетам, не хранит и не переводит денежные средства и не исполняет, не маршрутизирует и не обеспечивает финансовые сделки, продажи, пополнения или вывод средств на сторонних платформах.'
              : 'LotMetric (lotmetric.trade) is strictly a standalone mathematical calculation and educational software tool. It does not connect to any brokerage, exchange, or trading account, never holds or transfers user funds, and does not execute, route, or facilitate financial trades, sells, deposits, or withdrawals on any third-party platform.'}
          </p>
        </div>
      </div>

      {/* Merchant of Record & Compliance Transparency Bar */}
      <div className="grid grid-cols-1 gap-3.5 rounded-[14px] border border-[#27203A] bg-[#100D1A] p-5 sm:grid-cols-3">
        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#9F84F2]" />
          <div className="text-xs leading-relaxed text-[#A69CC2]">
            <div className="font-semibold text-[#EFEAFD]">
              {isRu ? 'Безопасная оплата через Paddle' : 'Secure Checkout via Paddle'}
            </div>
            <p className="mt-0.5">
              {isRu
                ? 'Visa, Mastercard, Apple Pay и PayPal. Paddle выступает официальным Merchant of Record и формирует налоговые чеки.'
                : 'Visa, Mastercard, Apple Pay & PayPal. Paddle acts as our Merchant of Record handling invoices and global VAT/Sales Tax.'}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-[#34C38F]" />
          <div className="text-xs leading-relaxed text-[#A69CC2]">
            <div className="font-semibold text-[#EFEAFD]">
              {isRu ? 'Гарантия возврата 14 дней' : '14-Day Refund Guarantee'}
            </div>
            <p className="mt-0.5">
              {isRu
                ? 'Полный возврат средств в течение 14 дней с момента покупки и отмена подписки без скрытых условий.'
                : 'Full 14-day money-back guarantee on subscriptions and 1-click cancellation anytime.'}{' '}
              <a
                href="/refund"
                onClick={(e) => handleLinkClick(e, '/refund')}
                className="font-semibold text-[#B69FF7] underline underline-offset-2 hover:text-white"
              >
                {isRu ? 'Подробнее' : 'Refund Policy'}
              </a>
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B869]" />
          <div className="text-xs leading-relaxed text-[#A69CC2]">
            <div className="font-semibold text-[#EFEAFD]">
              {isRu ? 'Юридическая прозрачность' : 'Terms & Support'}
            </div>
            <p className="mt-0.5">
              <a
                href="/terms"
                onClick={(e) => handleLinkClick(e, '/terms')}
                className="font-semibold text-[#B69FF7] underline underline-offset-2 hover:text-white"
              >
                {isRu ? 'Условия' : 'Terms'}
              </a>
              {' · '}
              <a
                href="/privacy"
                onClick={(e) => handleLinkClick(e, '/privacy')}
                className="font-semibold text-[#B69FF7] underline underline-offset-2 hover:text-white"
              >
                {isRu ? 'Конфиденциальность' : 'Privacy'}
              </a>
              {' · '}
              <a
                href={`mailto:${SITE_CONFIG.contactEmail}`}
                className="font-mono text-[#D2C8F2] hover:text-white"
              >
                {SITE_CONFIG.contactEmail}
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
