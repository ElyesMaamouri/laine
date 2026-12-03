import Link from "next/link";
import { notFound } from "next/navigation";
import { getPages, getSettings } from "@/lib/server/catalog";
import { applySettings } from "@/lib/settings";
import PageContent from "@/components/PageContent";

export const instant = false;

export async function generateStaticParams() {
  const pages = await getPages();
  return pages.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const p = (await getPages()).find((x) => x.slug === slug);
  return { title: p ? `${p.title} — Lainé` : "Page introuvable" };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [pages, settings] = await Promise.all([getPages(), getSettings()]);
  applySettings(settings);
  const page = pages.find((p) => p.slug === slug);
  if (!page) notFound();
  const others = pages.filter((p) => p.slug !== slug && p.inFooter);

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <nav className="mb-6 text-xs text-muted">
        <Link href="/" className="hover:underline">Accueil</Link> / <span className="text-ink">{page.title}</span>
      </nav>
      <h1 className="font-display text-4xl sm:text-5xl">{page.title}</h1>
      <div className="mt-8 rounded-2xl border border-line bg-white p-6 sm:p-10">
        <PageContent content={page.content} updatedAt={page.updatedAt} />
      </div>
      {others.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2">
          {others.map((p) => (
            <Link key={p.slug} href={`/pages/${p.slug}`} className="rounded-full border border-line bg-white px-4 py-2 text-sm hover:border-ink">
              {p.title}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
