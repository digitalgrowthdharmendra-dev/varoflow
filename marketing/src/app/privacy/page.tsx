import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy/" } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        This policy explains how {SITE.legalName} (&ldquo;{SITE.name}&rdquo;) handles personal data when you visit varoflow.com, use the {SITE.name} app, or are a customer of a business that uses {SITE.name}. It is written to meet the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.
      </p>

      <h2>Two roles</h2>
      <ul>
        <li><strong>For our own users</strong> (people who sign up and log in), {SITE.name} decides how their account data is used.</li>
        <li><strong>For our users&rsquo; customers</strong> (people who message a business on WhatsApp), the business is responsible for that data. {SITE.name} stores and processes it only on the business&rsquo;s instructions. If you are one of those customers, contact the business first; we will help them respond.</li>
      </ul>

      <h2>What we collect</h2>
      <table>
        <thead><tr><th>Data</th><th>Why</th></tr></thead>
        <tbody>
          <tr><td>Name, work email, password (stored hashed), workspace name</td><td>To create and secure your account</td></tr>
          <tr><td>Billing name, GSTIN if you give one, address; payment status from Razorpay</td><td>To bill you and send receipts or invoices. We never see or store full card or bank details.</td></tr>
          <tr><td>WhatsApp Business Account ID, phone number ID, access token</td><td>To send and receive messages for your business through Meta&rsquo;s Cloud API. Tokens are stored encrypted.</td></tr>
          <tr><td>Contacts, messages, media, notes, deals you store in {SITE.name}</td><td>To provide the service to your business</td></tr>
          <tr><td>Log data: IP address, browser, pages used, errors</td><td>Security, debugging and keeping the service reliable</td></tr>
        </tbody>
      </table>

      <h2>Who we share it with</h2>
      <p>We do not sell personal data. We use these service providers, each under a contract that limits their use of the data:</p>
      <ul>
        <li>Meta Platforms (WhatsApp Cloud API) to deliver messages</li>
        <li>Supabase (database, authentication and file storage, hosted in Mumbai, India)</li>
        <li>Hostinger (application hosting) and Cloudflare (network security and content delivery)</li>
        <li>Razorpay (payments)</li>
        <li>Resend (account emails such as sign-up confirmation and password reset)</li>
        <li>Sentry (error monitoring, configured not to collect message content, cookies or request bodies)</li>
        <li>An AI model provider chosen in your workspace settings, only when your workspace turns on AI features</li>
      </ul>
      <p>We may disclose data where Indian law requires it, for example to comply with a lawful order.</p>

      <h2>How long we keep it</h2>
      <p>
        Account and customer data are kept while your workspace is active and deleted within 30 days after it is closed. Invoices and payment records are kept for 8 years as Indian tax law requires. Logs are kept for up to 90 days.
      </p>

      <h2>Security</h2>
      <p>
        Data is encrypted in transit (TLS) and at rest. Each workspace&rsquo;s data is isolated with database row-level security, and access by our staff is limited to what is needed for support and is logged.
      </p>

      <h2>Your rights</h2>
      <p>
        You can access, correct or delete your personal data, withdraw consent, and nominate someone to exercise your rights. Most of this you can do in the app; for anything else, or to raise a grievance, email our Grievance Officer at <a href={`mailto:${SITE.privacyEmail}`}>{SITE.privacyEmail}</a>. We respond within 30 days. See also <Link href="/data-deletion/">how to delete your data</Link>.
      </p>
      <p>Grievance Officer: [Name], {SITE.legalName}, {SITE.address}.</p>

      <h2>Cookies</h2>
      <p>
        The app uses only the cookies needed to keep you logged in. This marketing site sets no tracking cookies.
      </p>

      <h2>Changes</h2>
      <p>We will email account owners about material changes at least 15 days before they take effect.</p>
    </LegalPage>
  );
}
