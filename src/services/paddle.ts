declare global {
  interface Window {
    Paddle?: {
      Environment?: {
        set: (env: 'sandbox' | 'production') => void;
      };
      Initialize: (opts: {
        token: string;
        eventCallback?: (event: { name?: string; data?: unknown }) => void;
      }) => void;
      Checkout: {
        open: (opts: {
          transactionId?: string;
          customer?: { email?: string };
          settings?: {
            displayMode?: 'overlay' | 'inline';
            theme?: 'dark' | 'light';
            locale?: string;
            successUrl?: string;
          };
        }) => void;
      };
    };
  }
}

const PADDLE_SCRIPT_URL = 'https://cdn.paddle.com/paddle/v2/paddle.js';
let scriptPromise: Promise<void> | null = null;
let initializedToken: string | null = null;
let onCompletedHandler: (() => void) | null = null;

function loadPaddleScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.Paddle) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${PADDLE_SCRIPT_URL}"]`,
    );
    if (existing) {
      if (window.Paddle) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Paddle.js')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = PADDLE_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Failed to load Paddle.js'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function ensurePaddleInitialized(
  token: string,
  environment: 'sandbox' | 'production',
  onCheckoutCompleted?: () => void,
): Promise<boolean> {
  if (!token) return false;
  if (onCheckoutCompleted) {
    onCompletedHandler = onCheckoutCompleted;
  }

  await loadPaddleScript();
  if (!window.Paddle) return false;

  if (initializedToken !== token) {
    if (environment === 'sandbox' && window.Paddle.Environment) {
      window.Paddle.Environment.set('sandbox');
    }
    window.Paddle.Initialize({
      token,
      eventCallback: (event) => {
        if (event?.name === 'checkout.completed') {
          onCompletedHandler?.();
        }
      },
    });
    initializedToken = token;
  }
  return true;
}

export async function openPaddleOverlayCheckout(params: {
  token: string;
  environment: 'sandbox' | 'production';
  transactionId: string;
  email?: string;
  locale?: 'ru' | 'en';
  successUrl?: string;
  onCompleted?: () => void;
}): Promise<boolean> {
  const ready = await ensurePaddleInitialized(
    params.token,
    params.environment,
    params.onCompleted,
  );
  if (!ready || !window.Paddle) return false;

  window.Paddle.Checkout.open({
    transactionId: params.transactionId,
    customer: params.email ? { email: params.email } : undefined,
    settings: {
      displayMode: 'overlay',
      theme: 'dark',
      locale: params.locale === 'ru' ? 'ru' : 'en',
      successUrl: params.successUrl,
    },
  });
  return true;
}
