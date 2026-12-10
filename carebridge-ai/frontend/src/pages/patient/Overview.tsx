import { Link } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import { DEMO_PATIENT_REF, followUps, questions, summaries } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import { PATIENT_STATUS } from './FollowUps';

export default function Overview() {
  const latest = summaries.find(s => s.patientRef === DEMO_PATIENT_REF && s.status === 'published');
  const tasks = followUps.filter(f => f.patientRef === DEMO_PATIENT_REF && f.patientFacing);
  const lastQ = questions.filter(q => q.patientRef === DEMO_PATIENT_REF).sort((a, b) => b.received.localeCompare(a.received))[0];
  return (
    <>
      <div className="page-header"><h1>Overview</h1><Link className="btn" to="/patient/messages">Ask the doctor</Link></div>
      <section className="section">
        <h2>Latest consultation</h2>
        {latest ? <>
          <p className="hint">{fmtDate(latest.date)}, approved by {latest.approvedBy}</p>
          <p>{latest.patientExplanation}</p>
          <Link to="/patient/consultation">Read full summary</Link>
        </> : <p className="empty">Your doctor has not shared a summary yet.</p>}
      </section>
      <section className="section">
        <h2>Next steps</h2>
        <ul className="list">
          {tasks.map(f => (
            <li className="item" key={f.id}>
              <div><p className="item-title">{f.patientLabel}</p><p className="hint">Due {fmtDate(f.due)}</p></div>
              <StatusBadge status={f.status} label={PATIENT_STATUS[f.status]} />
            </li>
          ))}
        </ul>
      </section>
      {lastQ && (
        <section className="section">
          <h2>Your latest question</h2>
          <div className="item"><p>{lastQ.text}</p><StatusBadge status={lastQ.status} /></div>
          <Link to="/patient/messages">View messages</Link>
        </section>
      )}
    </>
  );
}
