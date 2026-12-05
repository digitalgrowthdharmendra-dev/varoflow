import Link from "next/link";
import { Logo } from "./logo";
import { SITE } from "@/lib/site";

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link href="/" className="brand" aria-label={`${SITE.name} home`}>
          <Logo />
          {SITE.name}
        </Link>
        <nav className="nav" aria-label="Main">
          <Link href="/pricing/" className="nav-link">Pricing</Link>
          <a href={SITE.loginUrl} className="nav-link">Log in</a>
          <a href={SITE.signupUrl} className="btn btn-primary">Start free trial</a>
        </nav>
      </div>
    </header>
  );
}
