import { useEffect, useState } from 'react';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import { ApiError, patientApi, type FollowUpRecord } from '../../services/api';
import { fmtDate } from '../../services/format';
import type { FollowUpStatus } from '../../types';

export const PATIENT_STATUS: Record<FollowUpStatus, string> = {
  pending: 'To do',
  in_progress: 'In progress',
  overdue: 'Overdue',
  resolved: 'Done',
};

export default function PatientFollowUps() {
  const { session } = useAuth();
  const [items, setItems] = useState<FollowUpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);

    patientApi
      .getFollowUps(session.accessToken)
      .then((res) => {
        if (!cancelled) setItems(res.follow_ups);
      })
      .catch((err) => {
        if (!cancelled) {
          setMsg({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load follow-ups.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  async function markDone(followUp: FollowUpRecord) {
    if (!session?.accessToken) return;
    try {
      const { follow_up } = await patientApi.markFollowUpDone(session.accessToken, followUp.id);
      setItems((prev) => prev.map((x) => (x.id === followUp.id ? follow_up : x)));
      setMsg({ kind: 'success', text: `Marked as done: ${followUp.title}.` });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update follow-up.',
      });
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Follow-ups</h1>
      </div>

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {loading && <Notice kind="loading">Loading follow-ups…</Notice>}

      <section className="section">
        {!loading && items.length === 0 ? (
          <p className="empty">You have nothing to do right now.</p>
        ) : (
          <ul className="list">
            {items.map((f) => (
              <li className="item" key={f.id}>
                <div>
                  <p className="item-title">{f.title}</p>
                  {f.instructions && <p>{f.instructions}</p>}
                  <p className="hint">
                    {f.due_date ? `Due ${fmtDate(f.due_date)}` : 'No due date'}
                    {f.doctor ? ` · ${f.doctor.full_name}` : ''}
                  </p>
                </div>
                <div className="row">
                  <StatusBadge status={f.status} label={PATIENT_STATUS[f.status]} />
                  {f.status !== 'resolved' && (
                    <button className="btn secondary" onClick={() => markDone(f)}>
                      Mark as done
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
