/**
 * Varoflow brand settings: the single place for the product name,
 * public URLs and contact addresses used across the app.
 *
 * Kept separate from upstream wacrm files so `git merge upstream/main`
 * stays conflict-light: upstream code imports these values instead of
 * hard-coding a name or domain.
 */
export const BRAND = {
  name: "Varoflow",
  tagline: "WhatsApp CRM",
  /** Marketing site (landing, pricing, legal pages). */
  marketingUrl: "https://varoflow.com",
  /** The CRM itself. Used when no request-derived origin is available. */
  appUrl: "https://app.varoflow.com",
  supportEmail: "support@varoflow.com",
  /** Primary brand color, used by generated icons. Swap when brand colors are final. */
  primaryColor: "#7c3aed",
} as const;
