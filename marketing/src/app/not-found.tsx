import Link from "next/link";

export default function NotFound() {
  return (
    <article className="prose">
      <div className="wrap">
        <h1>Page not found</h1>
        <p className="updated">The page may have moved. Go to the <Link href="/">home page</Link> or see <Link href="/pricing/">pricing</Link>.</p>
      </div>
    </article>
  );
}
