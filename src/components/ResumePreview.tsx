import type { Resume } from "@/lib/types";
import { contactLine, dateRange } from "@/lib/export/text";

/** Paper-style HTML rendering, used for the preview, printing, and shared links. */
export function ResumePreview({ resume: r, id }: { resume: Resume; id?: string }) {
  const b = r.basics;
  const contact = contactLine(r);
  const H = ({ children }: { children: React.ReactNode }) => (
    <h2 className="mt-5 mb-2 border-b border-neutral-300 pb-1 text-[13px] font-bold tracking-wider text-neutral-800 uppercase">
      {children}
    </h2>
  );
  return (
    <article
      id={id}
      className="mx-auto w-full max-w-[816px] bg-white px-10 py-9 font-[Helvetica,Arial,sans-serif] text-[13px] leading-snug text-neutral-900 shadow-sm"
    >
      <h1 className="text-[26px] leading-tight font-bold">{b.name || "Your Name"}</h1>
      {b.headline && <p className="mt-0.5 text-[15px] text-neutral-600">{b.headline}</p>}
      {contact && <p className="mt-1 text-[12px] text-neutral-600">{contact}</p>}

      {b.summary && (
        <>
          <H>Summary</H>
          <p>{b.summary}</p>
        </>
      )}

      {r.experience.length > 0 && (
        <>
          <H>Experience</H>
          {r.experience.map((e) => (
            <section key={e.id} className="mb-3 break-inside-avoid-page">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="font-bold">{[e.role, e.company].filter(Boolean).join(", ")}</h3>
                <span className="text-[12px] text-neutral-600 italic">
                  {[dateRange(e.start, e.end), e.location].filter(Boolean).join(" | ")}
                </span>
              </div>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {e.bullets.filter((x) => x.trim()).map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {r.skills.some((g) => g.items.length) && (
        <>
          <H>Skills</H>
          {r.skills.filter((g) => g.items.length).map((g) => (
            <p key={g.id} className="mb-0.5">
              {g.name && <strong>{g.name}: </strong>}
              {g.items.join(", ")}
            </p>
          ))}
        </>
      )}

      {r.education.length > 0 && (
        <>
          <H>Education</H>
          {r.education.map((e) => (
            <p key={e.id} className="mb-0.5">
              {[e.degree, e.school, e.year].filter(Boolean).join(", ")}
            </p>
          ))}
        </>
      )}

      {r.sections.filter((s) => s.items.length).map((s) => (
        <div key={s.id}>
          <H>{s.title}</H>
          <ul className="list-disc space-y-0.5 pl-5">
            {s.items.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      ))}
    </article>
  );
}
