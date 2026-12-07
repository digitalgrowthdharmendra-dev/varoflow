import type { Metadata } from "next";
import { PlanCards } from "@/components/plan-cards";
import { Faq } from "@/components/faq";
import { CtaBand } from "@/components/cta-band";
import { TRIAL_DAYS, gstSuffix } from "@/lib/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: `WhatsApp CRM plans from ₹999 a month${gstSuffix()}. ${TRIAL_DAYS}-day free trial, no card needed, cancel any time.`,
  alternates: { canonical: "/pricing/" },
};

export default function PricingPage() {
  return (
    <>
      <section className="section" aria-labelledby="pricing-title">
        <div className="wrap">
          <div className="section-head">
            <h1 id="pricing-title">Pricing</h1>
            <p>Start with {TRIAL_DAYS} days of the Growth plan for free. Pick a plan when you are ready, and change or cancel it from Settings whenever you like.</p>
          </div>
          <PlanCards />
        </div>
      </section>
      <section className="section" aria-labelledby="faq-title" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head">
            <h2 id="faq-title">Billing questions</h2>
          </div>
          <Faq />
        </div>
      </section>
      <CtaBand />
    </>
  );
}
