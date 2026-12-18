import type { ReactNode } from 'react';

interface AccordionCardProps {
  id: string;
  title: string;
  meta: string;
  badge?: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export default function AccordionCard({
  id,
  title,
  meta,
  badge,
  expanded,
  onToggle,
  children,
}: AccordionCardProps) {
  const headerId = `acc-header-${id}`;
  const panelId = `acc-panel-${id}`;

  return (
    <article className="accordion-card" data-expanded={expanded}>
      <button
        type="button"
        id={headerId}
        className="accordion-trigger"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
      >
        <div className="accordion-header-main">
          <span className="accordion-title">{title}</span>
          <span className="hint">{meta}</span>
        </div>
        <div className="accordion-header-aside">
          {badge}
          <svg
            className="accordion-chevron"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 7.5L10 12.5L15 7.5"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </button>
      <div
        id={panelId}
        role="region"
        aria-labelledby={headerId}
        aria-hidden={!expanded}
        className="accordion-panel"
        data-expanded={expanded}
      >
        <div className="accordion-panel-inner">
          <div className="accordion-body">{children}</div>
        </div>
      </div>
    </article>
  );
}
