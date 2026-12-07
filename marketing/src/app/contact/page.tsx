import type { Metadata } from "next";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: `Contact the ${SITE.name} team for sales, support or billing questions.`,
  alternates: { canonical: "/contact/" },
};

export default function Contact() {
  return (
    <article className="prose">
      <div className="wrap">
        <h1>Contact us</h1>
        <p className="updated">We reply within one business day, Monday to Saturday.</p>
        <h2>Support and sales</h2>
        <p><a href={`mailto:${SITE.supportEmail}`}>{SITE.supportEmail}</a></p>
        <p>Phone: {SITE.phone}</p>
        <h2>Privacy and data requests</h2>
        <p><a href={`mailto:${SITE.privacyEmail}`}>{SITE.privacyEmail}</a></p>
        <h2>Business address</h2>
        <p>{SITE.legalName}<br />{SITE.address}</p>
        {SITE.gstRegistered && SITE.gstin ? <p>GSTIN: {SITE.gstin}</p> : null}
      </div>
    </article>
  );
}
