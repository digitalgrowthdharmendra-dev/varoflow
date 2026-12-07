import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { SITE, TRIAL_DAYS } from "@/lib/site";

export const metadata: Metadata = { title: "Refund and cancellation policy", alternates: { canonical: "/refund-policy/" } };

export default function RefundPolicy() {
  return (
    <LegalPage title="Refund and cancellation policy">
      <h2>Free trial</h2>
      <p>Every new workspace starts with a {TRIAL_DAYS}-day free trial. You are not charged during the trial and no payment details are needed, so try everything before you pay.</p>

      <h2>Cancelling</h2>
      <p>
        Account owners can cancel from Settings, Billing at any time. Your plan stays active until the end of the period you have already paid for and is not renewed after that. You can also cancel by emailing {SITE.supportEmail} from the account owner&rsquo;s email address.
      </p>

      <h2>Refunds</h2>
      <ul>
        <li>If you are charged for your first paid month and cancel within 7 days of that charge, we refund it in full.</li>
        <li>If you are charged twice or charged after cancelling, we refund the incorrect charge in full.</li>
        <li>Apart from these cases, monthly fees already paid are not refunded for partly used periods.</li>
        <li>WhatsApp conversation charges are billed by Meta, not by us, and are subject to Meta&rsquo;s terms.</li>
      </ul>

      <h2>How refunds are paid</h2>
      <p>
        Request a refund by emailing {SITE.supportEmail} with your workspace name and payment ID. Approved refunds are issued within 5 to 7 business days to the original payment method through Razorpay. Your bank may take a few more days to show it.
      </p>

      <h2>Contact</h2>
      <p>{SITE.legalName}, {SITE.address}. Phone {SITE.phone}.</p>
    </LegalPage>
  );
}
