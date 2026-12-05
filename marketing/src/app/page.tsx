import type { Metadata } from "next";
import Link from "next/link";
import { ChatDemo } from "@/components/chat-demo";
import { PlanCards } from "@/components/plan-cards";
import { Faq } from "@/components/faq";
import { CtaBand } from "@/components/cta-band";
import { SITE, TRIAL_DAYS } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const FEATURES = [
  {
    title: "One inbox for the whole team",
    body: "Every chat on your business number lands in a shared inbox. Assign conversations, leave internal notes and see who replied, so no customer waits because the phone was in someone else’s pocket.",
  },
  {
    title: "Pipelines that fill themselves",
    body: "Turn a chat into a deal in one click and move it from enquiry to won. Contacts, tags and custom fields keep the history of every customer next to the conversation.",
  },
  {
    title: "Broadcasts people actually read",
    body: "Send festive offers, payment reminders and order updates to segments of your contacts using Meta-approved templates, and track delivery and read rates for each one.",
  },
  {
    title: "Automations for the repetitive work",
    body: "Greet new enquiries, route chats by keyword, follow up when a lead goes quiet and tag customers automatically, without writing code.",
  },
  {
    title: "AI that drafts, you decide",
    body: "Get reply suggestions in your tone, based on the conversation. Your team reviews and sends, so nothing goes out that you would not say yourself.",
  },
];

export default function Home() {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap">
          <div>
            <h1 id="hero-title">Your customers are on WhatsApp. Now your whole team is too.</h1>
            <p className="hero-lede">
              {SITE.name} is a shared inbox, sales pipeline and broadcast tool built on the official WhatsApp Business API, for Indian businesses that sell through chat.
            </p>
            <div className="hero-actions">
              <a href={SITE.signupUrl} className="btn btn-primary">Start {TRIAL_DAYS}-day free trial</a>
              <Link href="/pricing/" className="btn btn-ghost">See pricing</Link>
            </div>
            <p className="hero-note">No card needed. Plans from ₹999 a month.</p>
          </div>
          <ChatDemo />
        </div>
      </section>

      <section className="section" aria-labelledby="features-title">
        <div className="wrap">
          <div className="section-head">
            <h2 id="features-title">Everything a WhatsApp sales team needs, in one place</h2>
            <p>Stop sharing one phone and forwarding screenshots. Give every enquiry an owner and every customer a history.</p>
          </div>
          <div className="rows">
            {FEATURES.map((f) => (
              <div className="row" key={f.title}>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-ink" aria-labelledby="setup-title">
        <div className="wrap">
          <div className="section-head">
            <h2 id="setup-title">Live on WhatsApp in three steps</h2>
            <p>No developer and no waiting on a reseller. You connect your own number through Meta&rsquo;s official sign-up.</p>
          </div>
          <ol className="steps">
            <li>
              <h3>Create your workspace</h3>
              <p>Sign up with your work email and invite your team.</p>
            </li>
            <li>
              <h3>Connect your number</h3>
              <p>Log in with Facebook, pick or create your WhatsApp Business Account and verify your number.</p>
            </li>
            <li>
              <h3>Start replying</h3>
              <p>New chats arrive in the shared inbox straight away. Import contacts and send your first broadcast.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="pricing-title">
        <div className="wrap">
          <div className="section-head">
            <h2 id="pricing-title">Simple monthly plans</h2>
            <p>Every plan includes the shared inbox, pipelines, automations and broadcasts. Cancel any time.</p>
          </div>
          <PlanCards />
        </div>
      </section>

      <section className="section" aria-labelledby="faq-title" style={{ paddingTop: 0 }}>
        <div className="wrap">
          <div className="section-head">
            <h2 id="faq-title">Questions businesses ask us</h2>
          </div>
          <Faq />
        </div>
      </section>

      <CtaBand />
    </>
  );
}
