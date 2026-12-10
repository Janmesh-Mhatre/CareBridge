import { useState } from 'react';
import { DEMO_PATIENT_REF, summaries } from '../../services/mockData';
import { fmtDate } from '../../services/format';

export default function MyConsultation() {
  // Only clinician-approved, published summaries are ever shown to patients.
  const mine = summaries.filter(s => s.patientRef === DEMO_PATIENT_REF && s.status === 'published');
  const [selId, setSelId] = useState(mine[0]?.id);
  const sel = mine.find(s => s.id === selId);
  if (!sel) return <><h1>My Consultation</h1><p className="empty">Your doctor has not shared a summary yet.</p></>;
  return (
    <>
      <div className="page-header"><div><h1>My Consultation</h1><p className="hint">{fmtDate(sel.date)}</p></div></div>
      <section className="section">
        <p className="approved-line">Approved by {sel.approvedBy} on {fmtDate(sel.approvedOn!)}</p>
        <p className="lead">{sel.patientExplanation}</p>
        {sel.checklist.length > 0 && <>
          <h2>What to do next</h2>
          <ul className="plain">{sel.checklist.map(c => <li key={c}>{c}</li>)}</ul>
        </>}
      </section>
      {mine.length > 1 && (
        <section className="section">
          <h2>Previous consultations</h2>
          <ul className="list">
            {mine.map(s => (
              <li className="item" key={s.id}>
                <span>{fmtDate(s.date)}</span>
                {s.id === sel.id ? <span className="hint">Showing</span> : <button className="link-btn" onClick={() => setSelId(s.id)}>View summary</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
