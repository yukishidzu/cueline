import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { docsCopy } from './docs';
import type { DocBlock, DocSection } from './docs';
import { uiCopy } from './i18n';
import type { Locale } from './i18n';
import './docs.css';

function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    return part;
  });
}

function Block({ block }: { block: DocBlock }) {
  if (block.type === 'code') {
    return (
      <pre className="docs-code">
        <code>{block.text}</code>
      </pre>
    );
  }
  if (block.type === 'list') {
    return (
      <ul className="docs-list">
        {block.items.map((item) => <li key={item}>{inline(item)}</li>)}
      </ul>
    );
  }
  return (
    <p className="docs-paragraph">
      {block.text.split('\n').map((line, index) => (
        <span key={`${line}-${index}`}>
          {index ? <br /> : null}
          {inline(line)}
        </span>
      ))}
    </p>
  );
}

const matches = (section: DocSection, needle: string) => {
  const body = section.blocks.map((block) => block.type === 'list' ? block.items.join(' ') : block.text).join(' ');
  return `${section.title} ${section.summary} ${body}`.toLowerCase().includes(needle);
};

export function Documentation({ locale }: { locale: Locale }) {
  const sections = docsCopy[locale];
  const copy = uiCopy[locale];
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(sections[0]?.id ?? '');
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return sections;
    return sections.filter((section) => matches(section, needle));
  }, [sections, query]);
  const selected = filtered.find((section) => section.id === activeId) ?? filtered[0];
  const changeQuery = (value: string) => {
    setQuery(value);
    const needle = value.trim().toLowerCase();
    if (!needle) return;
    const first = sections.find((section) => matches(section, needle));
    if (first) setActiveId(first.id);
  };

  return (
    <main className="docs">
      <aside className="docs-sidebar">
        <div className="docs-sidebar-heading">
          <span className="eyebrow">{copy.docsWiki}</span>
          <strong>{copy.docsTitle}</strong>
        </div>
        <input
          className="docs-search"
          type="search"
          value={query}
          onChange={(event) => changeQuery(event.target.value)}
          placeholder={copy.docsSearch}
          aria-label={copy.docsSearch}
        />
        <p className="docs-count">{filtered.length} / {sections.length}</p>
        <nav className="docs-nav">
          {filtered.map((section) => (
            <button
              key={section.id}
              type="button"
              className={section.id === selected?.id ? 'docs-nav-item docs-nav-active' : 'docs-nav-item'}
              aria-current={section.id === selected?.id ? 'page' : undefined}
              onClick={() => setActiveId(section.id)}
            >
              {section.title}
            </button>
          ))}
        </nav>
      </aside>
      <article className="docs-page">
        {selected ? (
          <>
            <p className="eyebrow">{copy.docsWiki}</p>
            <h1>{selected.title}</h1>
            <p className="docs-summary">{selected.summary}</p>
            <div className="docs-content">
              {selected.blocks.map((block, index) => <Block key={`${selected.id}-${index}`} block={block} />)}
            </div>
            <footer className="docs-footer">{copy.docsFooter}</footer>
          </>
        ) : (
          <p className="docs-empty">{copy.docsNoResults}</p>
        )}
      </article>
    </main>
  );
}
