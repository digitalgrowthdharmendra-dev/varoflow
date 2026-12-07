import { PLANS, SITE, TRIAL_DAYS, gstSuffix, inr } from "@/lib/site";

const n = (v: number) => v.toLocaleString("en-IN");

export function PlanCards() {
  return (
    <>
      <div className="plans">
        {PLANS.map((p) => (
          <article key={p.id} className={`plan${p.highlighted ? " highlight" : ""}`} aria-labelledby={`plan-${p.id}`}>
            {p.highlighted && <span className="plan-tag">Included in your free trial</span>}
            <h3 id={`plan-${p.id}`}>{p.name}</h3>
            <p className="plan-price">
              {inr(p.pricePerMonth)} <small>/ month{gstSuffix()}</small>
            </p>
            <p className="plan-pitch">{p.pitch}</p>
            <ul>
              <li>{p.seats} team members</li>
              <li>{n(p.contacts)} contacts</li>
              <li>Shared inbox, pipelines and automations</li>
              <li>Broadcasts with approved templates</li>
              <li className={p.ai ? undefined : "off"}>AI reply suggestions</li>
              <li className={p.api ? undefined : "off"}>REST API and webhooks</li>
            </ul>
            <a href={`${SITE.signupUrl}?plan=${p.id}`} className={`btn ${p.highlighted ? "btn-primary" : "btn-ghost"}`}>
              Start {TRIAL_DAYS}-day free trial
            </a>
          </article>
        ))}
      </div>
      <p className="pricing-note">
        Prices are in Indian rupees{SITE.gstRegistered ? " and exclude 18% GST" : ", with no GST added"}. WhatsApp conversation charges are billed by Meta directly to your WhatsApp Business Account at Meta&rsquo;s rates. No card needed to start the trial.
      </p>
    </>
  );
}
