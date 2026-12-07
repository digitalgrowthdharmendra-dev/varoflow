import { SITE, TRIAL_DAYS } from "@/lib/site";

export function CtaBand() {
  return (
    <section className="section section-ink" aria-labelledby="cta-title">
      <div className="wrap cta-band">
        <div>
          <h2 id="cta-title">Answer every enquiry. Lose fewer sales.</h2>
          <p>Connect your number in about ten minutes. {TRIAL_DAYS} days free on the Growth plan, no card needed.</p>
        </div>
        <a href={SITE.signupUrl} className="btn btn-primary">Start free trial</a>
      </div>
    </section>
  );
}
