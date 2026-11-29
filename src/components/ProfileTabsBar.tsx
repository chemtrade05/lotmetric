import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Cloud,
  Crown,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PROP_STARTER_PRESETS, type PropStarterPreset } from '../data/propPresets';
import { ACCOUNT_CURRENCIES, getCurrencyByCode } from '../data/currencies';
import { formatMoney } from '../engine/parser';
import type { AccountProfile } from '../services/api';
import type { Locale } from '../types/trading';

interface ProfileTabsBarProps {
  currentCurrency: string;
  currentBalance: string;
  currentRiskMode: 'percent' | 'money';
  currentRiskValue: string;
  onSelectProfile: (profile: AccountProfile) => void;
  onOpenUpgrade: () => void;
  locale: Locale;
}

const INPUT_CLASS =
  'h-[40px] w-full rounded-[9px] border border-[#2C2444] bg-[#0E0C17] px-3 text-xs text-[#F3F0FA] placeholder-[#655B82] transition-colors hover:border-[#46386B] focus:border-[#8B6CE8] focus:outline-none';

export function ProfileTabsBar({
  currentCurrency,
  currentBalance,
  currentRiskMode,
  currentRiskValue,
  onSelectProfile,
  onOpenUpgrade,
  locale,
}: ProfileTabsBarProps) {
  const {
    isPro,
    profiles,
    activeProfileId,
    activeProfile,
    syncStatus,
    createProfile,
    updateProfile,
    deleteProfile,
  } = useAuth();

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [name, setName] = useState('');
  const [brokerTag, setBrokerTag] = useState('');
  const [currency, setCurrency] = useState(currentCurrency);
  const [balance, setBalance] = useState(currentBalance);
  const [dailyDrawdownPct, setDailyDrawdownPct] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isRu = locale === 'ru';

  useEffect(() => {
    if (!modalMode) return;
    document.body.classList.add('modal-open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalMode(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [modalMode]);

  const openCreateModal = () => {
    setError(null);
    setConfirmDelete(false);
    setName('');
    setBrokerTag('');
    setCurrency(currentCurrency);
    setBalance(currentBalance);
    setDailyDrawdownPct('');
    setModalMode('create');
  };

  const openEditModal = () => {
    if (!activeProfile) return;
    setError(null);
    setConfirmDelete(false);
    setName(activeProfile.name);
    setBrokerTag(activeProfile.brokerTag);
    setCurrency(activeProfile.accountCurrency);
    setBalance(activeProfile.accountBalance);
    setDailyDrawdownPct(activeProfile.dailyDrawdownPct);
    setModalMode('edit');
  };

  const handleCreateFromPreset = async (preset: PropStarterPreset) => {
    setError(null);
    setSaving(true);
    try {
      const created = await createProfile({
        name: preset.name,
        brokerTag: preset.brokerTag,
        accountCurrency: preset.accountCurrency,
        accountBalance: preset.accountBalance,
        riskMode: preset.riskMode,
        riskValue: preset.riskValue,
        dailyDrawdownPct: preset.dailyDrawdownPct,
        initialSpecs: preset.initialSpecs,
      });
      if (created) onSelectProfile(created);
      setModalMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create preset');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setSaving(true);
    try {
      if (modalMode === 'create') {
        const created = await createProfile({
          name: name.trim(),
          brokerTag: brokerTag.trim(),
          accountCurrency: currency,
          accountBalance: balance,
          riskMode: currentRiskMode,
          riskValue: currentRiskValue,
          dailyDrawdownPct,
        });
        if (created) onSelectProfile(created);
      } else if (modalMode === 'edit' && activeProfile) {
        await updateProfile(activeProfile.id, {
          name: name.trim(),
          brokerTag: brokerTag.trim(),
          accountCurrency: currency,
          accountBalance: balance,
          dailyDrawdownPct,
        });
      }
      setModalMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteActive = async () => {
    if (!activeProfile) return;
    setSaving(true);
    try {
      await deleteProfile(activeProfile.id);
      setModalMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  // Non-Pro users see a sleek, unobtrusive Pro unlock banner bar (zero clutter)
  if (!isPro) {
    return (
      <div className="flex items-center justify-between gap-2 border-b border-[#221B35] bg-[#100D1A] px-5 py-2.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 text-[11px] text-[#9589B5]">
          <Layers className="h-3.5 w-3.5 shrink-0 text-[#8B6CE8]" />
          <span className="truncate">
            {isRu
              ? 'Шаблоны проп-счетов и контрактов брокеров (FTMO, The5ers, ECN)'
              : 'Cloud prop-firm & broker templates (FTMO, The5ers, ECN specs)'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenUpgrade}
          className="inline-flex shrink-0 items-center gap-1 rounded-[7px] border border-[#4D3B25] bg-[#211912] px-2.5 py-1 text-[11px] font-semibold text-[#E5B869] transition-colors hover:border-[#7A5B34] hover:bg-[#2B2016]"
        >
          <Crown className="h-3 w-3" />
          <span>Pro · $5</span>
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="border-b border-[#221B35] bg-[#100D1A] px-4 py-2 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="modal-tabs-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overflow-y-hidden py-1">
            {profiles.length === 0 ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-dashed border-[#46376E] bg-[#171227] px-3 py-1.5 text-xs font-semibold text-[#C8B9F6] transition-colors hover:border-[#8B6CE8] hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {isRu
                    ? 'Создать первый шаблон счёта (FTMO / брокер)'
                    : 'Create your first account template (FTMO / broker)'}
                </span>
              </button>
            ) : (
              <>
                {profiles.map((profile) => {
                  const active = profile.id === activeProfileId;
                  const cur = getCurrencyByCode(profile.accountCurrency);
                  const balNum = Number(profile.accountBalance);
                  const balShort = Number.isFinite(balNum)
                    ? formatMoney(balNum, cur.symbol, cur.code, locale, 0)
                    : profile.accountBalance;
                  const specCount = Object.keys(profile.specs).length;

                  return (
                    <button
                      key={profile.id}
                      type="button"
                      onClick={() => onSelectProfile(profile)}
                      className={`group inline-flex shrink-0 items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-xs transition-colors ${
                        active
                          ? 'border-[#7E61DC] bg-[#241B40] text-[#F3F0FA]'
                          : 'border-[#251E39] bg-[#151123] text-[#9A8EB8] hover:border-[#3D315E] hover:text-[#E2DCF5]'
                      }`}
                    >
                      <span className="font-semibold whitespace-nowrap">{profile.name}</span>
                      <span className="font-mono text-[10.5px] opacity-80 tabular-nums whitespace-nowrap">
                        {balShort}
                      </span>
                      {specCount > 0 && (
                        <span
                          title={
                            isRu
                              ? `Сохранённых спецификаций тикеров: ${specCount}`
                              : `Saved instrument specs: ${specCount}`
                          }
                          className="rounded bg-[#100D1B] px-1 py-0.5 font-mono text-[9.5px] text-[#A896E6]"
                        >
                          {specCount}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={openCreateModal}
                  title={isRu ? 'Добавить шаблон счёта' : 'Add account template'}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] border border-[#2C2444] bg-[#141022] px-2 text-[11px] font-semibold text-[#A79BC7] transition-colors hover:border-[#8B6CE8] hover:text-[#F3F0FA]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{isRu ? 'Шаблон' : 'New'}</span>
                </button>
              </>
            )}
          </div>

          {/* Right compact sync status + edit active profile */}
          <div className="flex shrink-0 items-center gap-1.5">
            {syncStatus === 'saving' && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-[#9C8FD0]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span className="hidden sm:inline">{isRu ? 'Сохранение' : 'Saving'}</span>
              </span>
            )}
            {syncStatus === 'saved' && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-[#34C38F]">
                <Check className="h-3 w-3" />
                <span className="hidden sm:inline">{isRu ? 'Сохранено' : 'Saved'}</span>
              </span>
            )}
            {syncStatus === 'idle' && profiles.length > 0 && (
              <Cloud className="h-3.5 w-3.5 text-[#5D537B]" aria-hidden="true" />
            )}
            {activeProfile && (
              <button
                type="button"
                onClick={openEditModal}
                title={isRu ? 'Настройки шаблона' : 'Edit template'}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] border border-[#2A2240] bg-[#161224] text-[#9A8EB8] transition-colors hover:border-[#493B72] hover:text-[#F3F0FA]"
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Create / Edit Profile Modal */}
      {modalMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-[#06040C]/82 px-4 py-6 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModalMode(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              className="w-full max-w-[500px] overflow-hidden rounded-[16px] border border-[#342A52] bg-[#14111F] shadow-[0_24px_64px_rgba(3,2,8,0.88)]"
            >
              <div className="flex items-center justify-between border-b border-[#251E39] bg-[#100D1A] px-5 py-3.5">
                <h3 className="text-sm font-bold text-[#F3F0FA]">
                  {modalMode === 'create'
                    ? isRu
                      ? 'Новый шаблон счёта / проп-компании'
                      : 'New Account / Prop-Firm Template'
                    : isRu
                      ? 'Редактировать шаблон'
                      : 'Edit Account Template'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-lg border border-[#2C2344] bg-[#14111F] p-1 text-[#8E82AF] hover:text-[#F3F0FA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="max-h-[80vh] space-y-4 overflow-y-auto px-5 py-4">
                {error && (
                  <div className="rounded-[9px] border border-[#5D2938] bg-[#25121B] px-3 py-2 text-xs text-[#F09EA9]">
                    {error}
                  </div>
                )}

                {modalMode === 'create' && (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8C80AF]">
                      {isRu ? 'Быстрый старт (готовые пресеты)' : 'Quick-Start Prop & Broker Presets'}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {PROP_STARTER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={saving}
                          onClick={() => handleCreateFromPreset(preset)}
                          className="rounded-[10px] border border-[#2A2242] bg-[#100D1B] p-3 text-left transition-colors hover:border-[#8B6CE8] hover:bg-[#171229] disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#F3F0FA]">{preset.name}</span>
                            <span className="rounded bg-[#1C1632] px-1.5 py-0.5 font-mono text-[10px] text-[#B5A2F0]">
                              {preset.initialSpecs.length} {isRu ? 'спец.' : 'specs'}
                            </span>
                          </div>
                          <p className="mt-1 text-[10.5px] leading-snug text-[#8D81AD]">
                            {isRu ? preset.descRu : preset.descEn}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSubmitForm} className="space-y-3 border-t border-[#221B36] pt-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8C80AF]">
                    {modalMode === 'create'
                      ? isRu
                        ? 'Или создать свой шаблон'
                        : 'Or create a custom template'
                      : isRu
                        ? 'Параметры шаблона'
                        : 'Template settings'}
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C6BCE0]">
                        {isRu ? 'Название вкладки' : 'Template name'}
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder={isRu ? 'Например, FTMO 100k' : 'e.g. FTMO 100k'}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C6BCE0]">
                        {isRu ? 'Брокер / Проп-фирма' : 'Broker / Prop Firm'}
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={brokerTag}
                        onChange={(e) => setBrokerTag(e.target.value)}
                        placeholder={isRu ? 'Опционально' : 'Optional'}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C6BCE0]">
                        {isRu ? 'Валюта' : 'Currency'}
                      </label>
                      <select
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className={INPUT_CLASS}
                      >
                        {ACCOUNT_CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code} className="bg-[#14111F]">
                            {c.code} ({c.symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C6BCE0]">
                        {isRu ? 'Баланс счёта' : 'Balance'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        value={balance}
                        onChange={(e) => setBalance(e.target.value)}
                        className={`${INPUT_CLASS} font-mono`}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#C6BCE0]">
                        {isRu ? 'Лимит/день (%)' : 'Daily limit (%)'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={dailyDrawdownPct}
                        onChange={(e) => setDailyDrawdownPct(e.target.value)}
                        placeholder="5"
                        className={`${INPUT_CLASS} font-mono`}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    {modalMode === 'edit' ? (
                      confirmDelete ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleDeleteActive}
                          className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#6E2D3E] bg-[#361520] px-3 py-2 text-xs font-semibold text-[#F49EA9] hover:bg-[#491B2B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isRu ? 'Подтвердить удаление' : 'Confirm delete'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="inline-flex items-center gap-1.5 rounded-[9px] border border-[#32274B] px-3 py-2 text-xs font-medium text-[#A396C4] hover:border-[#6E2D3E] hover:text-[#F09EA9]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{isRu ? 'Удалить' : 'Delete'}</span>
                        </button>
                      )
                    ) : (
                      <span />
                    )}

                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-[9px] bg-[#8B6CE8] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9D82EE] disabled:opacity-55"
                    >
                      {saving
                        ? isRu
                          ? 'Сохранение...'
                          : 'Saving...'
                        : modalMode === 'create'
                          ? isRu
                            ? 'Создать шаблон'
                            : 'Create template'
                          : isRu
                            ? 'Сохранить'
                            : 'Save changes'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
