import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError, saasApi } from '../services/api';
import type { Locale } from '../types/trading';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'register' | 'forgot' | 'reset';
  resetToken?: string | null;
  onClose: () => void;
  onClearResetToken?: () => void;
  locale: Locale;
}

type AuthTab = 'login' | 'register' | 'forgot' | 'reset';

const INPUT_CLASS =
  'h-[42px] w-full rounded-[10px] border border-[#2C2444] bg-[#0E0C17] pl-9 pr-3.5 text-sm text-[#F3F0FA] placeholder-[#655B82] transition-colors hover:border-[#46386B] focus:border-[#8B6CE8] focus:outline-none';

export function AuthModal({
  open,
  initialMode = 'login',
  resetToken = null,
  onClose,
  onClearResetToken,
  locale,
}: AuthModalProps) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<AuthTab>(resetToken ? 'reset' : initialMode);
  const [email, setEmail] = useState('');
  const [nickname, setNickname] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const isRu = locale === 'ru';
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Initialize tab and clear sensitive password ONLY when modal opens or resetToken changes
  useEffect(() => {
    if (!open) return;
    setMode(resetToken ? 'reset' : initialMode);
    setError(null);
    setInfo(null);
    setPassword('');
  }, [open, initialMode, resetToken]);

  // Decoupled Escape & body scroll lock so live quote ticks in App never reset form state
  useEffect(() => {
    if (!open) return;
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

  const translateError = (err: unknown): string => {
    if (err instanceof ApiError) {
      switch (err.code) {
        case 'INVALID_CREDENTIALS':
          return isRu ? 'Неверный email или пароль.' : 'Invalid email or password.';
        case 'EMAIL_TAKEN':
          return isRu ? 'Аккаунт с этим email уже зарегистрирован.' : 'An account with this email already exists.';
        case 'INVALID_EMAIL':
          return isRu ? 'Введите корректный адрес электронной почты.' : 'Please enter a valid email address.';
        case 'INVALID_NICKNAME':
          return isRu ? 'Никнейм должен содержать минимум 2 символа.' : 'Nickname must be at least 2 characters.';
        case 'INVALID_PASSWORD':
          return isRu ? 'Пароль должен содержать от 8 до 128 символов.' : 'Password must be 8–128 characters.';
        case 'RATE_LIMITED':
          return isRu ? 'Слишком много попыток. Повторите через пару минут.' : 'Too many attempts. Please wait a few minutes.';
        case 'INVALID_TOKEN':
          return isRu ? 'Ссылка недействительна или уже истекла.' : 'This reset link is invalid or expired.';
        default:
          return err.message;
      }
    }
    return isRu ? 'Ошибка сети. Попробуйте снова.' : 'Network error. Please try again.';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email, password);
        onClose();
      } else if (mode === 'register') {
        await register(email, nickname, password, locale);
        onClose();
      } else if (mode === 'forgot') {
        await saasApi.forgotPassword(email, locale);
        setInfo(
          isRu
            ? 'Если аккаунт с таким email существует, ссылка для сброса пароля отправлена на почту.'
            : 'If an account with that email exists, a password reset link has been sent.',
        );
      } else if (mode === 'reset' && resetToken) {
        await saasApi.resetPassword(resetToken, password);
        onClearResetToken?.();
        setInfo(
          isRu
            ? 'Пароль успешно обновлён. Теперь вы можете войти с новым паролем.'
            : 'Password updated. You can now sign in with your new password.',
        );
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(translateError(err));
    } finally {
      setSubmitting(false);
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
        aria-label={isRu ? 'Аккаунт LotMetric' : 'LotMetric Account'}
        className="w-full max-w-[420px] overflow-hidden rounded-[16px] border border-[#342A52] bg-[#14111F] shadow-[0_24px_64px_rgba(3,2,8,0.88)]"
      >
        <div className="flex items-center justify-between border-b border-[#251E39] px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[#9F84F2]" />
            <h2 className="text-base font-bold text-[#F3F0FA]">
              {mode === 'login'
                ? isRu
                  ? 'Вход в аккаунт'
                  : 'Sign in'
                : mode === 'register'
                  ? isRu
                    ? 'Создать аккаунт'
                    : 'Create account'
                  : mode === 'forgot'
                    ? isRu
                      ? 'Восстановление пароля'
                      : 'Reset password'
                    : isRu
                      ? 'Новый пароль'
                      : 'Set new password'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRu ? 'Закрыть' : 'Close'}
            className="rounded-lg border border-[#2C2344] bg-[#100D1A] p-1.5 text-[#8E82AF] transition-colors hover:border-[#45376B] hover:text-[#F3F0FA]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="border-b border-[#221B35] bg-[#100D1A] px-5 py-3">
            <div className="grid grid-cols-2 rounded-[10px] border border-[#261F3B] bg-[#0B0912] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-[8px] py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DDD6F3]'
                }`}
              >
                {isRu ? 'Вход' : 'Sign in'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                  setInfo(null);
                }}
                className={`rounded-[8px] py-1.5 text-xs font-semibold transition-colors ${
                  mode === 'register'
                    ? 'bg-[#261E3F] text-[#F3F0FA]'
                    : 'text-[#8F84AD] hover:text-[#DDD6F3]'
                }`}
              >
                {isRu ? 'Регистрация' : 'Sign up'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 px-5 py-5">
          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#5D2938] bg-[#25121B] px-3 py-2 text-xs text-[#F09EA9]"
            >
              {error}
            </div>
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-[10px] border border-[#244439] bg-[#10221C] px-3 py-2 text-xs text-[#7CE0B9]">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-nickname"
                className="mb-1.5 block text-xs font-semibold text-[#C6BCE0]"
              >
                {isRu ? 'Никнейм' : 'Nickname'}
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786C99]" />
                <input
                  id="auth-nickname"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  autoComplete="nickname"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder={isRu ? 'Например, AlexTrader' : 'e.g. AlexTrader'}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          {mode !== 'reset' && (
            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-semibold text-[#C6BCE0]"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786C99]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trader@example.com"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          )}

          {mode !== 'forgot' && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="auth-password"
                  className="text-xs font-semibold text-[#C6BCE0]"
                >
                  {mode === 'reset'
                    ? isRu
                      ? 'Новый пароль (от 8 символов)'
                      : 'New password (min 8 chars)'
                    : isRu
                      ? 'Пароль'
                      : 'Password'}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setInfo(null);
                    }}
                    className="text-[11px] font-medium text-[#9B85E8] hover:text-[#BCA9F8]"
                  >
                    {isRu ? 'Забыли пароль?' : 'Forgot password?'}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#786C99]" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  maxLength={128}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${INPUT_CLASS} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#786C99] hover:text-[#D5C9F7]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-1 flex h-[42px] w-full items-center justify-center rounded-[10px] bg-[#8B6CE8] text-sm font-semibold text-white transition-colors hover:bg-[#9D82EE] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {submitting
              ? isRu
                ? 'Подождите...'
                : 'Please wait...'
              : mode === 'login'
                ? isRu
                  ? 'Войти'
                  : 'Sign in'
                : mode === 'register'
                  ? isRu
                    ? 'Зарегистрироваться'
                    : 'Create account'
                  : mode === 'forgot'
                    ? isRu
                      ? 'Отправить ссылку'
                      : 'Send reset link'
                    : isRu
                      ? 'Сохранить пароль'
                      : 'Update password'}
          </button>

          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className="w-full text-center text-xs font-medium text-[#968AB6] hover:text-[#E2DCF5]"
            >
              {isRu ? 'Вернуться ко входу' : 'Back to sign in'}
            </button>
          )}

          <p className="pt-1 text-center text-[11px] leading-relaxed text-[#726791]">
            {isRu
              ? 'Пароли хэшируются на сервере (PBKDF2), сессии защищены HttpOnly-cookie.'
              : 'Passwords are salted & PBKDF2-hashed server-side; sessions use HttpOnly cookies.'}
          </p>
        </form>
      </div>
    </div>,
    document.body,
  );
}
