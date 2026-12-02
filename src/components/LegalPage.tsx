import { ArrowLeft, FileText, Mail, RotateCcw, ShieldCheck } from 'lucide-react';
import { SITE_CONFIG } from '../config/site';
import type { Locale } from '../types/trading';

export type LegalDocKind = 'terms' | 'privacy' | 'refund';

interface LegalSection {
  heading: string;
  paragraphs: string[];
}

interface LegalPageProps {
  doc: LegalDocKind;
  locale: Locale;
  onNavigate: (path: string) => void;
}

function getLegalContent(doc: LegalDocKind, locale: Locale): {
  title: string;
  subtitle: string;
  updatedAt: string;
  sections: LegalSection[];
} {
  const isRu = locale === 'ru';
  const email = SITE_CONFIG.contactEmail;
  const domain = SITE_CONFIG.domain;

  if (doc === 'terms') {
    return isRu
      ? {
          title: 'Условия использования',
          subtitle: `Правила использования веб-приложения LotMetric (${domain}) и подписки LotMetric Pro.`,
          updatedAt: 'Обновлено: декабрь 2026',
          sections: [
            {
              heading: '1. Описание сервиса (исключительно автономный калькулятор)',
              paragraphs: [
                `LotMetric (${domain}) — это автономный аналитический и образовательный онлайн-калькулятор для математического расчёта размера позиции (лотов, единиц базового актива, стоимости пипса, номинальной стоимости и соотношения Risk/Reward) для рынков Форекс, металлов, сырьевых товаров, криптовалют, фондовых индексов и акций.`,
                'Сервис предоставляется по модели Freemium: базовый калькулятор, справочные графики и глоссарий доступны бесплатно без регистрации, а расширенное облачное рабочее пространство доступно по подписке LotMetric Pro.',
                'LotMetric НЕ является брокером, дилером, биржей, платёжным посредником или финансовым советником. Приложение не подключается к внешним торговым счетам или API брокеров, не хранит и не переводит пользовательские средства и не исполняет, не маршрутизирует и не обеспечивает финансовые сделки, продажи, пополнения или вывод средств на каких-либо сторонних платформах.',
              ],
            },
            {
              heading: '2. Отказ от финансовых рекомендаций и риски',
              paragraphs: [
                'Все расчёты, справочные котировки и графики в LotMetric носят исключительно информационный, математический и образовательный характер и не являются инвестиционной, брокерской или финансовой рекомендацией.',
                'Операции с финансовыми инструментами сопряжены с высоким риском потери капитала. Пользователь самостоятельно отвечает за проверку размера контракта (Contract Size), шага цены, комиссий и условий маржи в собственных источниках данных перед принятием любых финансовых решений.',
              ],
            },
            {
              heading: '3. Аккаунт и безопасность',
              paragraphs: [
                'Вы обязуетесь указывать достоверную электронную почту при регистрации, не передавать доступ третьим лицам и соблюдать возрастные ограничения вашей юрисдикции (18+).',
                'Запрещается автоматизированный сбор данных (scraping) API, попытки обхода ограничений тарифа, реверс-инжиниринг серверной части или создание нагрузки, нарушающей работу сервиса для других пользователей.',
              ],
            },
            {
              heading: '4. Подписка LotMetric Pro, оплата и автопродление',
              paragraphs: [
                'Тариф LotMetric Pro стоит $5 в месяц при помесячной оплате либо $42 в год при годовой оплате (эквивалент $3.50/мес). Подписка открывает до 15 облачных профилей расчётов, сохранение пользовательских формул контрактов по инструментам, панель быстрого копирования расчётных значений в буфер обмена и полное отключение рекламы.',
                'Приём платежей, выставление счетов (инвойсов) и уплата применимых налогов (VAT / Sales Tax) осуществляются нашим авторизованным платёжным партнёром (Merchant of Record) — Paddle.com Market Ltd. («Paddle»). Совершая покупку, вы также принимаете Условия покупателя Paddle (Paddle Buyer Terms).',
                'Подписка продлевается автоматически в конце оплаченного периода. Вы можете отменить автопродление в любой момент до даты следующего списания — доступ к Pro сохранится до конца уже оплаченного срока.',
              ],
            },
            {
              heading: '5. Возврат средств',
              paragraphs: [
                'На подписку LotMetric Pro действует политика возврата в течение 14 календарных дней с момента покупки в соответствии с правилами Paddle. Подробные условия изложены на странице «Политика возврата» (/refund).',
              ],
            },
            {
              heading: '6. Ограничение ответственности и контакты',
              paragraphs: [
                'Сервис предоставляется на условиях «как есть» (as is). LotMetric не несёт ответственности за финансовые убытки, задержки сторонних поставщиков справочных котировок (Binance, Yahoo Finance, TradingView) или несовпадение параметров контрактов на сторонних платформах.',
                `По всем вопросам, связанным с Условиями использования или подпиской, свяжитесь с нами по адресу ${email}.`,
              ],
            },
          ],
        }
      : {
          title: 'Terms of Service',
          subtitle: `Terms governing your use of the LotMetric web application (${domain}) and LotMetric Pro subscriptions.`,
          updatedAt: 'Last updated: December 2026',
          sections: [
            {
              heading: '1. Service Description (Standalone Mathematical Calculator Only)',
              paragraphs: [
                `LotMetric (${domain}) is a standalone analytical and educational software calculator for computing position sizes, base asset units, pip values, notional values, and Risk/Reward ratios across Forex, Metals, Commodities, Cryptocurrencies, Equity Indices, and Stocks.`,
                'The core position size calculator, reference quote feeds, interactive chart levels, and educational reference guide are available free of charge without registration. Optional cloud-synced calculation profiles, per-symbol contract math overrides, a 1-click result clipboard bar, and an ad-free workspace are offered via the LotMetric Pro software subscription.',
                'LotMetric is strictly a standalone calculation utility. LotMetric is NOT a broker, dealer, exchange, custodian, payment intermediary, or financial advisor. The service does NOT connect to external brokerage or exchange accounts, does NOT hold, transmit, or manage funds, and does NOT execute, route, or facilitate financial trades, sells, deposits, or withdrawals on any third-party platform.',
              ],
            },
            {
              heading: '2. No Financial Advice & Risk Disclaimer',
              paragraphs: [
                'All mathematical outputs, reference quotes, and chart visualizations provided by LotMetric are strictly for informational and educational purposes only. Nothing on this website constitutes investment, trading, tax, or financial advice.',
                'Financial markets carry a substantial risk of loss. You remain solely responsible for independently verifying Contract Size, tick size, fees, and margin requirements from your own sources before making any independent financial decisions.',
              ],
            },
            {
              heading: '3. Accounts & Acceptable Use',
              paragraphs: [
                'To create a LotMetric account you must be at least 18 years old and provide a valid email address. You are responsible for maintaining the confidentiality of your credentials.',
                'You agree not to abuse, scrape, overload, or attempt to circumvent authentication, rate limits, or subscription checks on LotMetric endpoints.',
              ],
            },
            {
              heading: '4. LotMetric Pro Subscriptions & Merchant of Record',
              paragraphs: [
                'LotMetric Pro is a digital software subscription priced at $5 USD per month (billed monthly) or $42 USD per year (billed annually, equivalent to $3.50/month). Pro access activates immediately upon payment confirmation.',
                'Our order process, payment processing, invoicing, and global VAT/Sales Tax compliance are conducted by our authorized online reseller and Merchant of Record, Paddle.com Market Ltd. ("Paddle"). By purchasing LotMetric Pro, you also agree to Paddle\'s Buyer Terms.',
                'Subscriptions renew automatically at the end of each billing cycle unless canceled beforehand. You may cancel auto-renewal at any time; your Pro features remain active until the end of the current paid period.',
              ],
            },
            {
              heading: '5. Refunds',
              paragraphs: [
                'All LotMetric Pro purchases are backed by our 14-day refund policy in alignment with Paddle\'s Consumer Refund Policy. Full details and request instructions are published on our Refund Policy page (/refund).',
              ],
            },
            {
              heading: '6. Limitation of Liability & Contact',
              paragraphs: [
                'LotMetric is provided "as is" and "as available" without warranties of any kind. To the maximum extent permitted by applicable law, LotMetric is not liable for financial losses, third-party reference data delays, or parameter differences on external platforms.',
                `For any questions regarding these Terms, contact us at ${email}.`,
              ],
            },
          ],
        };
  }

  if (doc === 'privacy') {
    return isRu
      ? {
          title: 'Политика конфиденциальности',
          subtitle: `Какие данные обрабатывает LotMetric (${domain}), как они защищены и какие сторонние сервисы используются.`,
          updatedAt: 'Обновлено: ноябрь 2026',
          sections: [
            {
              heading: '1. Какие данные мы собираем',
              paragraphs: [
                'Без аккаунта: калькулятор работает локально в вашем браузере. Мы сохраняем в localStorage только выбранный язык интерфейса, валюту депозита, избранные и недавние тикеры.',
                'При создании аккаунта: мы сохраняем ваш email, отображаемое имя (никнейм), криптографический хэш пароля (PBKDF2-SHA256 с уникальной случайной солью — исходный пароль никогда не хранится и не читается), а также созданные вами в Pro-тарифе профили расчётов и пользовательские параметры инструментов.',
              ],
            },
            {
              heading: '2. Файлы cookie и сессии',
              paragraphs: [
                'Для авторизации используется строго необходимый защищённый cookie lm_session с флагами HttpOnly, Secure и SameSite=Lax. В базе данных хранится только SHA-256 хэш токена сессии.',
                'На бесплатном тарифе сторонние рекламные партнёры (включая Google AdSense) могут использовать cookie или локальные идентификаторы для показа релевантной или контекстной рекламы. На тарифе LotMetric Pro рекламные скрипты и баннеры полностью отключены.',
              ],
            },
            {
              heading: '3. Сторонние провайдеры инфраструктуры и обработки данных',
              paragraphs: [
                'Cloudflare, Inc. — хостинг приложения (Cloudflare Pages), реляционная база данных Cloudflare D1 (регион Западная Европа, WEUR), защита от DDoS и кэширование котировок.',
                'Paddle.com Market Ltd. — наш Merchant of Record для обработки платежей по картам, Apple Pay и PayPal, выставления чеков и налоговой отчётности. LotMetric никогда не получает и не хранит полные номера ваших банковских карт.',
                'Resend, Inc. — отправка исключительно служебных писем (подтверждение email и сброс пароля). Мы не рассылаем спам и не продаём адреса электронной почты.',
                'Google AdSense (только Free-тариф) — показ рекламных блоков. Вы можете управлять персонализацией рекламы Google по адресу https://adssettings.google.com.',
                'TradingView / публичные фиды (Binance, Yahoo Finance) — отображение встроенного графика и актуальных рыночных цен.',
              ],
            },
            {
              heading: '4. Хранение данных и ваши права (GDPR)',
              paragraphs: [
                'Данные аккаунта и профилей хранятся, пока ваш аккаунт активен. Вы имеете право запросить экспорт или полное удаление своего аккаунта и всех связанных профилей.',
                `Чтобы запросить удаление данных или задать вопрос о конфиденциальности, напишите на ${email} с адреса вашего аккаунта.`,
              ],
            },
          ],
        }
      : {
          title: 'Privacy Policy',
          subtitle: `How LotMetric (${domain}) collects, protects, and processes data across Free and Pro plans.`,
          updatedAt: 'Last updated: November 2026',
          sections: [
            {
              heading: '1. Data We Collect',
              paragraphs: [
                'Without an account: all position sizing math runs locally in your browser. We store only interface preferences (language, account currency, favorite and recent instruments) in your browser localStorage.',
                'With a registered account: we store your email address, chosen display nickname, a salted PBKDF2-SHA256 password hash (we never store plaintext passwords), subscription tier metadata, and any calculation profiles or per-symbol parameters you save in LotMetric Pro.',
              ],
            },
            {
              heading: '2. Cookies & Essential Sessions',
              paragraphs: [
                'Authenticated sessions use a strictly necessary first-party cookie (lm_session) configured with HttpOnly, Secure, and SameSite=Lax attributes. Only the SHA-256 hash of the session token is stored server-side.',
                'On the Free tier, third-party advertising partners (such as Google AdSense) may place cookies to serve and measure ads. You can manage or opt out of personalized Google advertising at https://adssettings.google.com. LotMetric Pro subscribers experience a 100% ad-free workspace with display ad slots disabled.',
              ],
            },
            {
              heading: '3. Sub-Processors & Infrastructure Partners',
              paragraphs: [
                'Cloudflare, Inc. — global edge hosting (Cloudflare Pages), Cloudflare D1 database storage (Western Europe region), DDoS mitigation, and market quote caching.',
                'Paddle.com Market Ltd. — our authorized Merchant of Record handling checkout, payment cards, Apple Pay, PayPal, invoicing, and VAT/Sales Tax compliance. LotMetric never sees or stores raw payment card numbers.',
                'Resend, Inc. — transactional email delivery strictly for email address verification and password reset links. We never sell user emails or send unsolicited marketing.',
                'TradingView & Public Market Feeds (Binance, Yahoo Finance) — live reference prices and optional embedded TradingView charts.',
              ],
            },
            {
              heading: '4. Data Retention & Your Rights (GDPR / Global)',
              paragraphs: [
                'We retain account and profile records only while your account remains active or as needed for legal/billing recordkeeping.',
                `You may request access to, correction of, or permanent deletion of your account and associated cloud profiles at any time by emailing ${email} from your registered email address.`,
              ],
            },
          ],
        };
  }

  return isRu
    ? {
        title: 'Политика возврата средств',
        subtitle: 'Прозрачная 14-дневная гарантия возврата и отмена подписки LotMetric Pro в 1 клик.',
        updatedAt: 'Обновлено: ноябрь 2026',
        sections: [
          {
            heading: '1. 14-дневная гарантия полного возврата',
            paragraphs: [
              'Мы хотим, чтобы вы были полностью довольны LotMetric Pro. Все покупки и продления подписки LotMetric Pro защищены правом на полный возврат средств в течение 14 календарных дней с даты списания в соответствии с правилами нашего платёжного партнёра Paddle.',
              'В течение этих 14 дней вы можете запросить 100% возврат без скрытых комиссий и сложных анкет.',
            ],
          },
          {
            heading: '2. Как отменить автопродление',
            paragraphs: [
              'Вы можете отменить автопродление подписки в любой момент через ссылку управления подпиской в письме-чеке от Paddle или написав нам на почту поддержки.',
              'После отмены будущие списания прекращаются, а ваш доступ к LotMetric Pro и облачным профилям сохраняется до конца уже оплаченного месяца или года.',
            ],
          },
          {
            heading: '3. Как оформить возврат',
            paragraphs: [
              `Напишите нам на ${email} с указанием почты вашего аккаунта и номера заказа/чека Paddle, либо воспользуйтесь ссылкой поддержки покупателей (Paddle Buyer Support) прямо в письме с квитанцией.`,
              'Возврат зачисляется на исходный способ оплаты (банковскую карту, Apple Pay или PayPal) обычно в течение 5–10 рабочих дней в зависимости от банка.',
            ],
          },
        ],
      }
    : {
        title: 'Refund Policy',
        subtitle: 'Straightforward 14-day refund guarantee and cancel-anytime billing for LotMetric Pro.',
        updatedAt: 'Last updated: November 2026',
        sections: [
          {
            heading: '1. 14-Day Money-Back Guarantee',
            paragraphs: [
              'Every LotMetric Pro purchase (monthly or annual) is eligible for a full 100% refund within 14 calendar days of the transaction date, in full alignment with Paddle\'s Consumer Refund Policy.',
              'If LotMetric Pro does not fit your trading workflow within 14 days of purchase, simply reach out and we will process a full refund without hidden deductions.',
            ],
          },
          {
            heading: '2. Canceling Auto-Renewal Anytime',
            paragraphs: [
              'You can cancel your recurring subscription at any time using the subscription management link in your Paddle invoice email or by contacting our support team.',
              'When you cancel, future renewals stop immediately and you retain full Pro access through the end of your current paid billing cycle.',
            ],
          },
          {
            heading: '3. How to Request a Refund',
            paragraphs: [
              `Email us at ${email} with your account email address and Paddle order/receipt number, or initiate a refund directly via the Paddle Buyer Support link included in your payment receipt.`,
              'Approved refunds are returned to your original payment method (Visa, Mastercard, Apple Pay, or PayPal) within 5–10 business days depending on your card issuer.',
            ],
          },
        ],
      };
}

export function LegalPage({ doc, locale, onNavigate }: LegalPageProps) {
  const isRu = locale === 'ru';
  const content = getLegalContent(doc, locale);

  const tabs: Array<{ id: LegalDocKind; href: string; label: string; icon: typeof FileText }> = [
    {
      id: 'terms',
      href: '/terms',
      label: isRu ? 'Условия использования' : 'Terms of Service',
      icon: FileText,
    },
    {
      id: 'privacy',
      href: '/privacy',
      label: isRu ? 'Конфиденциальность' : 'Privacy Policy',
      icon: ShieldCheck,
    },
    {
      id: 'refund',
      href: '/refund',
      label: isRu ? 'Политика возврата' : 'Refund Policy',
      icon: RotateCcw,
    },
  ];

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <div className="mx-auto max-w-[880px] space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <a
          href="/"
          onClick={(e) => handleLinkClick(e, '/')}
          className="inline-flex items-center gap-2 rounded-[10px] border border-[#2B2243] bg-[#14111F] px-3 py-1.5 text-xs font-semibold text-[#C9C0E3] transition-colors hover:border-[#4A3B73] hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{isRu ? 'Вернуться к калькулятору' : 'Back to Calculator'}</span>
        </a>

        <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-[#27203A] bg-[#120F1D] p-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = tab.id === doc;
            return (
              <a
                key={tab.id}
                href={tab.href}
                onClick={(e) => handleLinkClick(e, tab.href)}
                className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DDD6F3]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </a>
            );
          })}
        </div>
      </div>

      <article className="rounded-[16px] border border-[#27203A] bg-[#14111F] p-6 sm:p-8">
        <div className="border-b border-[#251E39] pb-5">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#8F83B2]">
            {SITE_CONFIG.brandName} · {SITE_CONFIG.domain} · {content.updatedAt}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#F3F0FA] sm:text-[28px]">
            {content.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#A69CC2]">{content.subtitle}</p>
        </div>

        <div className="mt-6 space-y-6">
          {content.sections.map((section) => (
            <section key={section.heading} className="space-y-2.5">
              <h2 className="text-base font-bold text-[#EFEAFD]">{section.heading}</h2>
              {section.paragraphs.map((p, idx) => (
                <p key={idx} className="text-[13.5px] leading-relaxed text-[#B6ACCF]">
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#28203D] bg-[#100D1A] px-4 py-3.5 text-xs text-[#9C90BC]">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[#9F84F2]" />
            <span>
              {isRu ? 'Поддержка и юридические вопросы:' : 'Support & billing inquiries:'}{' '}
              <a
                href={`mailto:${SITE_CONFIG.contactEmail}`}
                className="font-mono font-semibold text-[#D6CCFA] underline decoration-[#59498A] underline-offset-2 hover:text-white"
              >
                {SITE_CONFIG.contactEmail}
              </a>
            </span>
          </div>
          <a
            href="/pricing"
            onClick={(e) => handleLinkClick(e, '/pricing')}
            className="font-semibold text-[#A48BF2] transition-colors hover:text-[#C8B7FA]"
          >
            {isRu ? 'Тарифы LotMetric Pro →' : 'View LotMetric Pro Pricing →'}
          </a>
        </div>
      </article>
    </div>
  );
}
