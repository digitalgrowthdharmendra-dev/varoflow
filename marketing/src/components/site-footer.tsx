import Link from "next/link";
import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <p><strong>{SITE.name}</strong> is a WhatsApp CRM for teams that sell and support on WhatsApp.</p>
            <p style={{ marginTop: "0.75rem" }}>
              <a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a>
            </p>
          </div>
          <div>
            <h2>Product</h2>
            <ul>
              <li><Link href="/pricing/">Pricing</Link></li>
              <li><a href={SITE.signupUrl}>Start free trial</a></li>
              <li><a href={SITE.loginUrl}>Log in</a></li>
              <li><Link href="/contact/">Contact</Link></li>
            </ul>
          </div>
          <div>
            <h2>Legal</h2>
            <ul>
              <li><Link href="/terms/">Terms of service</Link></li>
              <li><Link href="/privacy/">Privacy policy</Link></li>
              <li><Link href="/refund-policy/">Refunds and cancellation</Link></li>
              <li><Link href="/shipping-policy/">Service delivery</Link></li>
              <li><Link href="/data-deletion/">Data deletion</Link></li>
            </ul>
          </div>
        </div>
        <p className="footer-small">
          © {new Date().getFullYear()} {SITE.legalName}. WhatsApp is a trademark of WhatsApp LLC. {SITE.name} is an independent product and is not affiliated with or endorsed by Meta Platforms, Inc.
        </p>
      </div>
    </footer>
  );
}
