// Single source for the marketing site's facts. Plan figures mirror the
// `plans` seed in the app (supabase/migrations/061_billing.sql); keep
// them in step when prices or limits change.

export const SITE = {
  name: "Varoflow",
  url: "https://varoflow.com",
  appUrl: "https://app.varoflow.com",
  signupUrl: "https://app.varoflow.com/signup",
  loginUrl: "https://app.varoflow.com/login",
  supportEmail: "support@varoflow.com",
  privacyEmail: "privacy@varoflow.com",
  // Replace before launch: needed on Terms, Privacy, Refund and Contact
  // pages for Razorpay KYC and Meta App Review.
  // Sole proprietor until a company is registered.
  legalName: "Dharmendra Singh Karan, trading as Varoflow",
  address: "[Registered office address, City, State, PIN, India]",
  phone: "[+91 support number]",
  description:
    "Varoflow is a WhatsApp CRM for growing Indian businesses: a shared team inbox, broadcasts, automations and sales pipelines on the official WhatsApp Business API.",
  legalUpdated: "7 December 2026",
  // Off while turnover is under the ₹20 lakh GST threshold. After
  // registering: set true, fill gstin, and switch the app's
  // NEXT_PUBLIC_GST_REGISTERED too (docs/varoflow-billing.md).
  gstRegistered: false as boolean,
  gstin: "",
} as const;

/** " + GST" after a price, only once GST-registered. */
export const gstSuffix = () => (SITE.gstRegistered ? " + GST" : "");

export interface Plan {
  id: "starter" | "growth" | "pro";
  name: string;
  pricePerMonth: number; // INR per month (before GST once registered)
  pitch: string;
  seats: number;
  contacts: number;
  ai: boolean;
  api: boolean;
  highlighted?: boolean;
}

export const PLANS: Plan[] = [
  { id: "starter", name: "Starter", pricePerMonth: 999, pitch: "For a small team answering customers on one number.", seats: 3, contacts: 2000, ai: false, api: false },
  { id: "growth", name: "Growth", pricePerMonth: 2499, pitch: "AI replies, API access and room for the whole sales team.", seats: 10, contacts: 20000, ai: true, api: true, highlighted: true },
  { id: "pro", name: "Pro", pricePerMonth: 5999, pitch: "For larger teams running high-volume campaigns.", seats: 25, contacts: 100000, ai: true, api: true },
];

export const TRIAL_DAYS = 14;

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is this the official WhatsApp Business API?",
    a: "Yes. Varoflow connects to Meta's WhatsApp Cloud API, the official platform for businesses. There is no unofficial automation, so your number is not at risk of being banned for using Varoflow.",
  },
  {
    q: "Who pays for WhatsApp messages?",
    a: "Meta charges per conversation and bills your WhatsApp Business Account directly at Meta's rates. Varoflow charges only the monthly plan. Customer-initiated service conversations are free under Meta's current pricing.",
  },
  {
    q: "Can I use my existing business number?",
    a: "Yes, if it is not already registered on another WhatsApp Business API provider. A number in use on the WhatsApp app has to be moved to the API first; we walk you through it during setup.",
  },
  {
    q: "What happens when the trial ends?",
    a: "Nothing is deleted. You can still read and reply to chats, but adding contacts, sending broadcasts and inviting teammates pause until you choose a plan.",
  },
  {
    q: "Is GST added to the price?",
    a: SITE.gstRegistered
      ? "Prices exclude 18% GST, and every payment comes with a GST invoice for your business."
      : "No. The price you see is the price you pay. Varoflow is not GST-registered yet, so no GST is charged and payments come with a receipt rather than a GST invoice.",
  },
  {
    q: "Can I cancel any time?",
    a: "Yes. Cancel from Settings and your plan stays active until the end of the period you paid for. There are no lock-in contracts.",
  },
];
