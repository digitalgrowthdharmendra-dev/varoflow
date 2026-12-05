import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Errors and light tracing only. Session Replay is deliberately off:
// it would record customers' WhatsApp conversations on screen.
Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? process.env.NODE_ENV,
  tracesSampleRate: 0.05,
  // Customer chats, phone numbers and AI prompts are personal data:
  // keep request/response bodies, cookies, headers, query strings,
  // AI inputs/outputs and SQL params out of Sentry events.
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
