import { SITE } from "@/lib/site";

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="prose">
      <div className="wrap">
        <h1>{title}</h1>
        <p className="updated">Last updated {SITE.legalUpdated}</p>
        {children}
      </div>
    </article>
  );
}
