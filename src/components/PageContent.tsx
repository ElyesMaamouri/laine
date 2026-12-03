import Link from "next/link";
import { fillVariables, parseBlocks, parseInline } from "@/lib/pages";

/** Rendu du Markdown simplifié des pages d'information (aucun HTML brut n'est injecté) */
function Text({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, li) => (
        <span key={li}>
          {li > 0 && <br />}
          {parseInline(line).map((s, i) =>
            s.t === "b" ? (
              <strong key={i} className="font-medium text-ink">{s.v}</strong>
            ) : s.t === "i" ? (
              <em key={i}>{s.v}</em>
            ) : s.t === "a" ? (
              s.href.startsWith("/") ? (
                <Link key={i} href={s.href} className="text-ink underline underline-offset-2">{s.v}</Link>
              ) : (
                <a key={i} href={s.href} target={s.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="text-ink underline underline-offset-2">{s.v}</a>
              )
            ) : (
              <span key={i}>{s.v}</span>
            ),
          )}
        </span>
      ))}
    </>
  );
}

export default function PageContent({ content, updatedAt }: { content: string; updatedAt: string }) {
  const blocks = parseBlocks(fillVariables(content, updatedAt));
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-ink/80">
      {blocks.map((b, i) =>
        b.type === "h2" ? (
          <h2 key={i} className="pt-4 font-display text-2xl text-ink">
            <Text text={b.text} />
          </h2>
        ) : b.type === "h3" ? (
          <h3 key={i} className="pt-2 font-medium text-ink">
            <Text text={b.text} />
          </h3>
        ) : b.type === "ul" ? (
          <ul key={i} className="list-disc space-y-1 pl-5">
            {b.items.map((it, j) => (
              <li key={j}>
                <Text text={it} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <Text text={b.text} />
          </p>
        ),
      )}
    </div>
  );
}
