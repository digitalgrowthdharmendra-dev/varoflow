import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Data deletion", alternates: { canonical: "/data-deletion/" } };

// Meta App Review requires a public "data deletion instructions" URL for
// apps that use Facebook Login (Embedded Signup does).
export default function DataDeletion() {
  return (
    <LegalPage title="How to delete your data">
      <h2>If you use {SITE.name}</h2>
      <p>The owner of a workspace can delete it and all of its data:</p>
      <ol>
        <li>Log in at {SITE.appUrl.replace("https://", "")} as the workspace owner.</li>
        <li>If you have a paid plan, cancel it in Settings, Billing.</li>
        <li>Go to Settings, Account and choose Delete account.</li>
      </ol>
      <p>
        Contacts, conversations, media, deals, automations and your WhatsApp connection details are deleted within 30 days. Invoices are kept for 8 years as Indian tax law requires. A team member who is not the owner can ask the owner to remove them, or leave the workspace from Settings.
      </p>

      <h2>If you connected with Facebook</h2>
      <p>
        You can also remove {SITE.name} from your Facebook account under Settings and privacy, Settings, Business integrations. This stops {SITE.name} from accessing your WhatsApp Business Account. To delete the data we already hold, follow the steps above or email us.
      </p>

      <h2>If you messaged a business that uses {SITE.name}</h2>
      <p>
        That business controls your data. Ask them to delete it. If they do not respond, email us and we will pass your request on and help them act on it.
      </p>

      <h2>By email</h2>
      <p>
        Email <a href={`mailto:${SITE.privacyEmail}`}>{SITE.privacyEmail}</a> from the address on the account with the subject &ldquo;Delete my data&rdquo;. We confirm within 3 business days and complete deletion within 30 days.
      </p>
    </LegalPage>
  );
}
