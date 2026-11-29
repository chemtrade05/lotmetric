import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown, EyeOff, Layers, Shield, X, Zap } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import { useAuth } from '../context/AuthContext';
import { ApiError, saasApi } from '../services/api';
import { openPaddleOverlayCheckout } from '../services/paddle';
import type { Locale } from '../types/trading';

interface UpgradeModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onNavigate?: (path: string) => void;
  locale: Locale;
}

export function UpgradeModal({
  open,
  onClose,
  onOpenAuth,
  onNavigate,
  locale,
}: UpgradeModalProps) {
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

  const isRu = locale === 'ru';
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    setNotice(null);
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const features = isRu
    ? [
        {
          icon: Layers,
          title: 'Вкладки-шаблоны проп-компаний и брокеров',
          desc: 'До 15 счетов (FTMO, The5ers, личные брокеры) с динамическим автосохранением депозита, валюты и риска в облаке.',
        },
        {
          icon: Shield,
          title: 'Индивидуальные спецификации под каждый тикер',
          desc: 'Запоминайте свой Contract Size, шаг пипса и число знаков отдельно для золота, газа, индексов и крипты в каждом шаблоне.',
        },
        {
          icon: Zap,
          title: 'Быстрое копирование ордера в MT4 / MT5 / cTrader',
          desc: 'Единая полоска ордера (Лоты · Вход · SL · TP) — копирование чистого числа в 1 клик или двойным нажатием без лишних иконок.',
        },
        {
          icon: EyeOff,
          title: 'Чистый интерфейс без рекламы',
          desc: 'Все рекламные баннеры и партнёрские карточки полностью скрываются после активации подписки.',
        },
      ]
    : [
        {
          icon: Layers,
          title: 'Prop-Firm & Broker Account Tabs',
          desc: 'Up to 15 cloud-synced account templates (FTMO, The5ers, personal ECN) with live balance & risk auto-save.',
        },
        {
          icon: Shield,
          title: 'Per-Instrument Contract & Precision Overrides',
          desc: 'Save custom Contract Size, pip step, and price decimals per symbol inside each broker template.',
        },
        {
          icon: Zap,
          title: '1-Click Terminal Quick Copy (MT4 / MT5 / cTrader)',
          desc: 'Unified order ticket strip (Lots · Entry · SL · TP) copying clean dot-decimal figures ready to paste straight into your broker.',
        },
        {
          icon: EyeOff,
          title: '100% Ad-Free Workspace',
          desc: 'Display ads and sponsored broker cards vanish completely across all devices.',
        },
      ];

  const handleCheckout = async () => {
    setNotice(null);
    if (!user) {
      onClose();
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
            onClose();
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
          ? 'Оплата через Paddle проходит финальную активацию для lotmetric.trade. Попробуйте чуть позже.'
          : 'Live Paddle checkout for lotmetric.trade is finishing verification. Please try again shortly.',
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'BILLING_NOT_CONFIGURED') {
        setNotice(
          isRu
            ? 'Онлайн-оплата через Paddle проходит финальную верификацию для домена lotmetric.trade. Ваш аккаунт уже готов — подписка активируется автоматически сразу после запуска.'
            : 'Live card checkout via Paddle is completing domain verification for lotmetric.trade. Your account is ready for instant Pro activation.',
        );
      } else {
        setNotice(
          isRu ? 'Не удалось открыть страницу оплаты. Попробуйте позже.' : 'Unable to open checkout right now.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06040C]/82 px-4 py-6 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="LotMetric Pro"
        className="w-full max-w-[540px] overflow-hidden rounded-[16px] border border-[#3A2E5E] bg-[#14111F] shadow-[0_24px_64px_rgba(3,2,8,0.88)]"
      >
        <div className="flex items-center justify-between border-b border-[#251E39] bg-[#100D1A] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] border border-[#4E3B25] bg-[#211912] text-[#E5B869]">
              <Crown className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#F3F0FA]">LotMetric Pro</h2>
              <p className="text-[11px] text-[#968AB6]">
                {isRu
                  ? 'Рабочее пространство для проп-трейдеров и мульти-счетов'
                  : 'Cloud workspace for prop-firm & multi-broker traders'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRu ? 'Закрыть' : 'Close'}
            className="rounded-lg border border-[#2C2344] bg-[#14111F] p-1.5 text-[#8E82AF] transition-colors hover:border-[#45376B] hover:text-[#F3F0FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          {/* Monthly vs Annual toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#2A2242] bg-[#100D1A] p-3.5">
            <div>
              <div className="flex items-baseline gap-1.5 font-mono">
                <span className="text-2xl font-bold text-[#F3F0FA] tabular-nums">
                  {interval === 'monthly' ? '$5' : '$3.50'}
                </span>
                <span className="text-xs text-[#9185B3]">
                  {isRu ? '/ мес' : '/ mo'}
                </span>
              </div>
              <div className="mt-0.5 text-[11px] text-[#7D719E]">
                {interval === 'monthly'
                  ? isRu
                    ? 'Ежемесячное списание · отмена в 1 клик'
                    : 'Billed monthly · cancel anytime'
                  : isRu
                    ? 'Оплата $42 за год · экономия 30%'
                    : 'Billed $42 yearly · save 30%'}
              </div>
            </div>

            <div className="grid grid-cols-2 rounded-[9px] border border-[#2A2240] bg-[#0B0912] p-0.5">
              <button
                type="button"
                onClick={() => setInterval('monthly')}
                className={`rounded-[7px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  interval === 'monthly'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DDD6F3]'
                }`}
              >
                {isRu ? 'Месяц' : 'Monthly'}
              </button>
              <button
                type="button"
                onClick={() => setInterval('annual')}
                className={`inline-flex items-center gap-1 rounded-[7px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  interval === 'annual'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DDD6F3]'
                }`}
              >
                <span>{isRu ? 'Год' : 'Annual'}</span>
                <span className="rounded bg-[#143027] px-1 py-0.5 font-mono text-[10px] text-[#34C38F]">
                  -30%
                </span>
              </button>
            </div>
          </div>

          {/* Feature breakdown */}
          <div className="space-y-2.5">
            {features.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-[10px] border border-[#231C37] bg-[#110E1D] p-3"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#30264C] bg-[#19142B] text-[#A48BF2]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#F0ECFA]">{item.title}</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#9589B4]">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {notice && (
            <div className="rounded-[10px] border border-[#4D3B25] bg-[#211912] px-3.5 py-2.5 text-xs leading-relaxed text-[#E9C480]">
              {notice}
            </div>
          )}

          {isPro ? (
            <div className="flex items-center justify-center gap-2 rounded-[10px] border border-[#244439] bg-[#10221C] py-3 text-xs font-semibold text-[#66D2A9]">
              <Check className="h-4 w-4" />
              <span>{isRu ? 'У вас уже активен тариф LotMetric Pro' : 'LotMetric Pro is active on your account'}</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={handleCheckout}
              className="flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#8B6CE8] text-sm font-semibold text-white transition-colors hover:bg-[#9D82EE] disabled:opacity-55"
            >
              <Crown className="h-4 w-4" />
              <span>
                {!user
                  ? isRu
                    ? 'Создать аккаунт и перейти к Pro'
                    : 'Create account to upgrade'
                  : loading
                    ? isRu
                      ? 'Переход к оплате...'
                      : 'Opening checkout...'
                    : billingConfigured
                      ? interval === 'monthly'
                        ? isRu
                          ? 'Оформить Pro за $5/мес'
                          : 'Upgrade to Pro · $5/mo'
                        : isRu
                          ? 'Оформить Pro за $42/год'
                          : 'Upgrade to Pro · $42/yr'
                      : isRu
                        ? 'Подключить Pro ($5/мес)'
                        : 'Upgrade to Pro ($5/mo)'}
              </span>
            </button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#7D719E]">
            <span>{isRu ? 'Оплата через Paddle · возврат 14 дней' : 'Billed by Paddle · 14-day refund policy'}</span>
            {onNavigate && (
              <>
                <a
                  href="/pricing"
                  onClick={(e) => {
                    e.preventDefault();
                    onClose();
                    onNavigate('/pricing');
                  }}
                  className="underline hover:text-[#D5CBF7]"
                >
                  {isRu ? 'Тарифы' : 'Pricing'}
                </a>
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    onClose();
                    onNavigate('/terms');
                  }}
                  className="underline hover:text-[#D5CBF7]"
                >
                  {isRu ? 'Условия' : 'Terms'}
                </a>
                <a
                  href="/refund"
                  onClick={(e) => {
                    e.preventDefault();
                    onClose();
                    onNavigate('/refund');
                  }}
                  className="underline hover:text-[#D5CBF7]"
                >
                  {isRu ? 'Возврат' : 'Refunds'}
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
