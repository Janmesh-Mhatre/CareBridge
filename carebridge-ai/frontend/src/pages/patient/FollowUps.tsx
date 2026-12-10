import { useState } from 'react';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { DEMO_PATIENT_REF, followUps } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import type { FollowUp, FollowUpStatus } from '../../types';

export const PATIENT_STATUS: Record<FollowUpStatus, string> = { pending: 'To do', in_progress: 'To do', overdue: 'Overdue', resolved: 'Done' };

export default function PatientFollowUps() {
  // Patient-facing actions only. Internal staff tasks and owners are never shown here.
  const [items, setItems] = useState<FollowUp[]>(followUps.filter(f => f.patientRef === DEMO_PATIENT_REF && f.patientFacing));
  const [msg, setMsg] = useState('');
  return (
    <>
      <div className="page-header"><h1>Follow-ups</h1></div>
      {msg && <Notice kind="success">{msg}</Notice>}
      <section className="section">
        {items.length === 0 ? <p className="empty">You have nothing to do right now.</p> : (
          <ul className="list">
            {items.map(f => (
              <li className="item" key={f.id}>
                <div><p className="item-title">{f.patientLabel}</p><p className="hint">Due {fmtDate(f.due)}</p></div>
                <div className="row">
                  <StatusBadge status={f.status} label={PATIENT_STATUS[f.status]} />
                  {f.status !== 'resolved' && <button className="btn secondary" onClick={() => {
                    setItems(items.map(x => (x.id === f.id ? { ...x, status: 'resolved' } : x)));
                    setMsg(`Marked as done: ${f.patientLabel}.`);
                  }}>Mark as done</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
