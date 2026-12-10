import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import { buildGaps, type GapKind } from '../../services/gaps';

const GROUPS: [GapKind, string, string][] = [
  ['question', 'Unanswered patient questions', 'All patient questions have a response.'],
  ['followup', 'Overdue follow-ups', 'No follow-ups are overdue.'],
  ['approval', 'Summaries awaiting approval', 'No summaries are waiting for approval.'],
];

export default function Gaps() {
  const gaps = buildGaps();
  return (
    <>
      <PageHeader title="Communication Gaps" meta="Workflow items that need a person to act. These are not clinical assessments." />
      {GROUPS.map(([kind, title, empty]) => {
        const items = gaps.filter(g => g.kind === kind);
        return (
          <section className="section" key={kind}>
            <h2>{title} ({items.length})</h2>
            {items.length === 0 ? <p className="empty">{empty}</p> : (
              <ul className="list">
                {items.map(g => (
                  <li className="item" key={g.id}>
                    <div><p className="item-title">{g.title}</p><p className="hint">{g.patient}, waiting {g.age}</p></div>
                    <div className="row"><StatusBadge status={g.status} /><Link className="btn secondary" to={g.to}>{g.action}</Link></div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </>
  );
}
