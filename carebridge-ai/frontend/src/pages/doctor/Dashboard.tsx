import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import { DEMO_TODAY, followUps, patients, questions, summaries } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import { buildGaps } from '../../services/gaps';

export default function Dashboard() {
  const counts: [string, number, string][] = [
    ['Active patients', patients.length, '/doctor/patients'],
    ['Open questions', questions.filter(q => q.status !== 'answered').length, '/doctor/inbox'],
    ['Summaries awaiting approval', summaries.filter(s => s.status === 'awaiting_approval' || s.status === 'draft').length, '/doctor/summaries'],
    ['Overdue follow-ups', followUps.filter(f => f.status === 'overdue').length, '/doctor/follow-ups'],
  ];
  const gaps = buildGaps();
  return (
    <>
      <PageHeader title="Dashboard" meta={fmtDate(DEMO_TODAY)} actions={<Link className="btn" to="/doctor/consultations">New consultation note</Link>} />
      <div className="counts">
        {counts.map(([label, n, to]) => <Link className="count" key={label} to={to}><strong>{n}</strong><span>{label}</span></Link>)}
      </div>
      <section className="section">
        <h2>Needs attention</h2>
        {gaps.length === 0 ? <p className="empty">No pending items.</p> : (
          <ul className="list">
            {gaps.map(g => (
              <li className="item" key={g.id}>
                <div>
                  <p className="item-title">{g.title}</p>
                  <p className="hint">{g.patient}, {g.age}</p>
                </div>
                <div className="row"><StatusBadge status={g.status} /><Link className="btn secondary" to={g.to}>{g.action}</Link></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
