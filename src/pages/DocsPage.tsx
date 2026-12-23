import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronRight, Search } from 'lucide-react';
import { DOC_PAGES, getDocPage } from '../data/docsContent';
import { CodeBlock } from '../components/CodeBlock';
import { BRAND } from '../config/brand';

export function DocsPage() {
  const { slug } = useParams<{ slug?: string }>();
  const [query, setQuery] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const activeDoc = getDocPage(slug);

  const filteredDocs = DOC_PAGES.filter((page) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      page.title.toLowerCase().includes(q) ||
      page.summary.toLowerCase().includes(q) ||
      page.sections.some((s) => s.heading.toLowerCase().includes(q))
    );
  });

  const activeIndex = activeDoc ? DOC_PAGES.findIndex((p) => p.slug === activeDoc.slug) : -1;
  const prevDoc = activeIndex > 0 ? DOC_PAGES[activeIndex - 1] : null;
  const nextDoc = activeIndex >= 0 && activeIndex < DOC_PAGES.length - 1 ? DOC_PAGES[activeIndex + 1] : null;

  return (
    <div className="bg-canvas text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-12 lg:flex-row lg:gap-10">
        {/* Sidebar Navigation (collapsible panel on mobile) */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="lg:sticky lg:top-24">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              className="flex min-h-[42px] w-full items-center justify-between rounded-md border border-line bg-surface px-3.5 py-2 text-xs font-medium text-ink lg:hidden"
            >
              <span>{activeDoc ? `Section: ${activeDoc.title}` : 'Browse documentation'}</span>
              <ChevronDown
                className={`h-4 w-4 text-ink-muted transition-transform ${mobileNavOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div className={`${mobileNavOpen ? 'mt-3 block rounded-lg border border-line bg-surface p-3' : 'hidden'} lg:mt-0 lg:block lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0`}>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter docs..."
                  aria-label="Filter documentation"
                  className="w-full rounded-md border border-line bg-canvas py-2 pr-3 pl-9 text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none lg:bg-surface"
                />
              </div>

              <nav className="mt-4 space-y-1 lg:mt-6" aria-label="Documentation sections">
                <Link
                  to="/docs"
                  onClick={() => setMobileNavOpen(false)}
                  className={`flex min-h-[38px] items-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0 ${
                    !slug
                      ? 'bg-surface-subtle text-ink'
                      : 'text-ink-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  Overview
                </Link>
                <div className="px-3 pt-3 pb-1 text-[11px] font-medium text-ink-subtle">
                  Reference guides
                </div>
                {filteredDocs.map((page) => {
                  const isActive = slug === page.slug;
                  return (
                    <Link
                      key={page.slug}
                      to={`/docs/${page.slug}`}
                      onClick={() => setMobileNavOpen(false)}
                      className={`flex min-h-[38px] items-center rounded-md px-3 py-1.5 text-xs font-medium transition-colors lg:min-h-0 ${
                        isActive
                          ? 'bg-accent-soft text-accent'
                          : 'text-ink-muted hover:bg-surface hover:text-ink'
                      }`}
                    >
                      {page.title}
                    </Link>
                  );
                })}
                {filteredDocs.length === 0 && (
                  <p className="px-3 py-2 text-xs text-ink-subtle">No matching sections.</p>
                )}
              </nav>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <article className="min-w-0 flex-1">
          {!slug ? (
            <div>
              <p className="text-xs text-ink-subtle">
                Documentation · {BRAND.name} {BRAND.version}
              </p>
              <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink">
                Technical Documentation
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                Reference architecture, installation safety lifecycle, multi-client MCP integration
                guides, configuration schemas, and localhost API contracts.
              </p>

              <div className="mt-10 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2">
                {DOC_PAGES.map((page) => (
                  <Link
                    key={page.slug}
                    to={`/docs/${page.slug}`}
                    className="group bg-canvas p-6 transition-colors hover:bg-surface"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-semibold text-ink">
                        {page.title}
                      </h2>
                      <ChevronRight
                        className="h-4 w-4 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                        strokeWidth={1.75}
                      />
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">{page.summary}</p>
                    <p className="mt-4 text-[11px] text-ink-subtle">
                      {page.updatedAt} · {page.readingTime}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          ) : activeDoc ? (
            <div className="max-w-3xl">
              <div className="flex items-center gap-2 text-xs text-ink-subtle">
                <Link to="/docs" className="hover:text-ink">
                  Docs
                </Link>
                <span>/</span>
                <span className="text-ink-muted">{activeDoc.title}</span>
              </div>

              <h1 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink">
                {activeDoc.title}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
                {activeDoc.summary}
              </p>
              <p className="mt-3 border-b border-line pb-6 text-xs text-ink-subtle">
                Updated {activeDoc.updatedAt} · {activeDoc.readingTime}
              </p>

              <div className="mt-8 space-y-10">
                {activeDoc.sections.map((section) => (
                  <section key={section.heading}>
                    <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
                      {section.heading}
                    </h2>
                    <div className="mt-3 space-y-3 text-sm leading-relaxed text-ink-muted">
                      {section.paragraphs.map((p, idx) => (
                        <p key={idx}>{p}</p>
                      ))}
                    </div>

                    {section.bullets && (
                      <ul className="mt-4 space-y-2 border-t border-line pt-4 text-sm text-ink-muted">
                        {section.bullets.map((b) => (
                          <li key={b} className="flex items-start gap-2.5">
                            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-subtle" />
                            <span>{b}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {section.table && (
                      <div className="mt-5 overflow-x-auto rounded-lg border border-line">
                        <table className="w-full min-w-[480px] text-left text-xs">
                          <thead className="border-b border-line bg-surface text-ink-subtle">
                            <tr>
                              {section.table.headers.map((h) => (
                                <th key={h} className="px-4 py-2.5 font-medium">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-line bg-canvas">
                            {section.table.rows.map((row, rIdx) => (
                              <tr key={rIdx}>
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    className={`px-4 py-2.5 ${
                                      cIdx === 0 ? 'font-mono text-ink' : 'text-ink-muted'
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {section.code && (
                      <CodeBlock
                        className="mt-5"
                        label={section.code.label}
                        language={section.code.language}
                        code={section.code.content}
                      />
                    )}
                  </section>
                ))}
              </div>

              {/* Prev / Next Navigation */}
              <div className="mt-12 grid gap-4 border-t border-line pt-6 sm:grid-cols-2">
                {prevDoc ? (
                  <Link
                    to={`/docs/${prevDoc.slug}`}
                    className="flex items-center gap-2 rounded-md border border-line p-4 text-xs transition-colors hover:bg-surface"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
                    <div>
                      <p className="text-ink-subtle">Previous</p>
                      <p className="font-medium text-ink">{prevDoc.title}</p>
                    </div>
                  </Link>
                ) : (
                  <div />
                )}
                {nextDoc && (
                  <Link
                    to={`/docs/${nextDoc.slug}`}
                    className="flex items-center justify-end gap-2 rounded-md border border-line p-4 text-right text-xs transition-colors hover:bg-surface"
                  >
                    <div>
                      <p className="text-ink-subtle">Next</p>
                      <p className="font-medium text-ink">{nextDoc.title}</p>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-line bg-surface p-8">
              <h1 className="font-display text-lg font-semibold text-ink">
                Documentation page not found
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                No guide exists for <code className="font-mono text-ink">/docs/{slug}</code>.
              </p>
              <Link
                to="/docs"
                className="mt-4 inline-block text-xs font-medium text-accent hover:underline"
              >
                Return to documentation index
              </Link>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
