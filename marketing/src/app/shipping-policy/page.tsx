import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Service delivery policy", alternates: { canonical: "/shipping-policy/" } };

// Razorpay's website checklist asks for a shipping/delivery policy even for
// digital services; this page states that nothing physical is shipped.
export default function ShippingPolicy() {
  return (
    <LegalPage title="Service delivery policy">
      <p>
        {SITE.name} is online software. Nothing is shipped. Access is delivered electronically as soon as you create an account at {SITE.appUrl.replace("https://", "")}.
      </p>
      <ul>
        <li>Your workspace and free trial are available immediately after sign-up.</li>
        <li>A paid plan is activated within minutes of a successful payment. You receive a confirmation and GST invoice by email.</li>
        <li>Connecting your WhatsApp number depends on Meta&rsquo;s verification of your business and number, which is usually immediate but can take up to a few business days.</li>
      </ul>
      <p>If your plan has not activated within one hour of payment, email {SITE.supportEmail} with your payment ID.</p>
    </LegalPage>
  );
}
