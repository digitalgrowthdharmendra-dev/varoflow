'use client';

// ============================================================
// "Connect with Facebook" — WhatsApp Embedded Signup (v4).
//
// Loads Meta's JS SDK only when this card mounts (Settings → WhatsApp),
// launches the Embedded Signup popup, collects the session info
// (phone_number_id, waba_id) from the postMessage event and the token
// code from the FB.login callback, then posts both to
// /api/whatsapp/embedded-signup. Renders nothing unless
// NEXT_PUBLIC_META_APP_ID and NEXT_PUBLIC_META_ES_CONFIG_ID are set, so
// the manual form remains the only path until Meta approves the app.
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Copy, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

const APP_ID = process.env.NEXT_PUBLIC_META_APP_ID;
const CONFIG_ID = process.env.NEXT_PUBLIC_META_ES_CONFIG_ID;
const SDK_SRC = 'https://connect.facebook.net/en_US/sdk.js';
const GRAPH_VERSION = 'v21.0';
/** How long to wait for the session-info message after the login callback. */
const SESSION_WAIT_MS = 8_000;

interface FbLoginResponse {
  authResponse?: { code?: string } | null;
  status?: string;
}

interface FbSdk {
  init: (opts: Record<string, unknown>) => void;
  login: (cb: (resp: FbLoginResponse) => void, opts: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    FB?: FbSdk;
    fbAsyncInit?: () => void;
  }
}

interface SessionInfo {
  phone_number_id?: string;
  waba_id?: string;
}

let sdkPromise: Promise<FbSdk> | null = null;

function loadSdk(appId: string): Promise<FbSdk> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<FbSdk>((resolve, reject) => {
    if (window.FB) {
      resolve(window.FB);
      return;
    }
    window.fbAsyncInit = () => {
      if (!window.FB) return reject(new Error('Facebook SDK failed to start'));
      window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version: GRAPH_VERSION });
      resolve(window.FB);
    };
    const script = document.createElement('script');
    script.src = SDK_SRC;
    script.async = true;
    script.defer = true;
    script.crossOrigin = 'anonymous';
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error('Could not load Facebook. Check that it is not blocked by an ad blocker.'));
    };
    document.body.appendChild(script);
  });
  return sdkPromise;
}

export function isEmbeddedSignupEnabled(): boolean {
  return Boolean(APP_ID && CONFIG_ID);
}

export function WhatsAppEmbeddedSignup({ onConnected }: { onConnected: () => void }) {
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const sessionRef = useRef<SessionInfo | null>(null);
  const sessionWaiters = useRef<((s: SessionInfo | null) => void)[]>([]);

  useEffect(() => {
    if (!APP_ID) return;
    loadSdk(APP_ID).catch(() => {
      /* surfaced when the user clicks */
    });

    const onMessage = (event: MessageEvent) => {
      let host = '';
      try {
        host = new URL(event.origin).hostname;
      } catch {
        return;
      }
      if (host !== 'facebook.com' && !host.endsWith('.facebook.com')) return;
      let data: { type?: string; event?: string; data?: Record<string, unknown> };
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (data?.type !== 'WA_EMBEDDED_SIGNUP') return;

      if (data.event?.startsWith('FINISH')) {
        const info: SessionInfo = {
          phone_number_id: typeof data.data?.phone_number_id === 'string' ? data.data.phone_number_id : undefined,
          waba_id: typeof data.data?.waba_id === 'string' ? data.data.waba_id : undefined,
        };
        sessionRef.current = info;
        sessionWaiters.current.splice(0).forEach((w) => w(info));
      } else if (data.event === 'CANCEL') {
        const step = typeof data.data?.current_step === 'string' ? data.data.current_step : 'unknown';
        console.info('[embedded-signup] cancelled at', step);
        sessionWaiters.current.splice(0).forEach((w) => w(null));
      } else if (data.event === 'ERROR') {
        const msg = typeof data.data?.error_message === 'string' ? data.data.error_message : 'Meta reported an error.';
        toast.error(msg);
        sessionWaiters.current.splice(0).forEach((w) => w(null));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const waitForSession = useCallback((): Promise<SessionInfo | null> => {
    if (sessionRef.current) return Promise.resolve(sessionRef.current);
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => resolve(sessionRef.current), SESSION_WAIT_MS);
      sessionWaiters.current.push((s) => {
        window.clearTimeout(timer);
        resolve(s);
      });
    });
  }, []);

  const launch = async () => {
    if (!APP_ID || !CONFIG_ID) return;
    setBusy(true);
    setPin(null);
    sessionRef.current = null;
    try {
      const FB = await loadSdk(APP_ID);
      const code = await new Promise<string | null>((resolve) => {
        FB.login(
          (resp) => resolve(resp.authResponse?.code ?? null),
          {
            config_id: CONFIG_ID,
            response_type: 'code',
            override_default_response_type: true,
            extras: { setup: {} },
          },
        );
      });
      if (!code) {
        toast.message('WhatsApp signup was closed before it finished.');
        return;
      }
      const session = await waitForSession();
      if (!session?.phone_number_id || !session.waba_id) {
        toast.error('Meta did not return your number details. Please run the signup again.');
        return;
      }

      const res = await fetch('/api/whatsapp/embedded-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone_number_id: session.phone_number_id, waba_id: session.waba_id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        toast.error(json.error ?? 'Could not connect your number. Please try again.');
        if (json.saved) onConnected();
        return;
      }
      if (typeof json.two_step_pin === 'string') setPin(json.two_step_pin);
      toast.success('WhatsApp connected.');
      onConnected();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start WhatsApp signup.');
    } finally {
      setBusy(false);
    }
  };

  if (!isEmbeddedSignupEnabled()) return null;

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">Connect your WhatsApp number</h3>
          <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
            Sign in with Facebook, pick or create your WhatsApp Business Account and verify your number. Takes about 3
            minutes. No IDs or tokens to copy.
          </p>
          {pin ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
              <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
              <span>
                Two-step verification PIN: <strong className="font-mono tracking-widest">{pin}</strong>. Save it in your
                password manager; Meta asks for it if you ever move this number.
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(pin).then(() => toast.success('PIN copied'));
                }}
              >
                <Copy className="size-4" aria-hidden />
                <span className="sr-only">Copy PIN</span>
              </Button>
            </div>
          ) : null}
        </div>
        <Button
          type="button"
          onClick={() => void launch()}
          disabled={busy}
          className="shrink-0 bg-[#1877f2] text-white hover:bg-[#166fe5]"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {busy ? 'Connecting…' : 'Continue with Facebook'}
        </Button>
      </CardContent>
    </Card>
  );
}
