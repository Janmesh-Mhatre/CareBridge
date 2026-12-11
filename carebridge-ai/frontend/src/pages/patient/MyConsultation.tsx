import { useEffect, useState } from 'react';
import Notice from '../../components/Notice';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { ApiError, patientApi, type ConsultationRecord } from '../../services/api';
import { fmtDate } from '../../services/format';

export default function MyConsultation() {
  const { session } = useAuth();
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [selId, setSelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    patientApi
      .getConsultations(session.accessToken)
      .then((res) => {
        if (cancelled) return;
        setConsultations(res.consultations);
        if (res.consultations[0]) {
          setSelId(res.consultations[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load consultations.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  const sel = consultations.find((c) => c.id === selId) ?? consultations[0];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>My Consultations</h1>
          {sel && <p className="hint">{fmtDate(sel.consultation_date)}</p>}
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="loading">Loading consultation history…</Notice>}

      {!loading && !sel && (
        <p className="empty">Your doctor has not shared any consultations yet.</p>
      )}

      {sel && (
        <section className="section">
          <div className="page-header tight">
            <div>
              <h2 style={{ marginBottom: '0.2rem' }}>{sel.reason_for_visit || 'Consultation'}</h2>
              <p className="hint">
                {sel.doctor ? `${sel.doctor.full_name} (${sel.doctor.carebridge_id}) · ` : ''}
                {fmtDate(sel.consultation_date)}
              </p>
            </div>
            <StatusBadge status={sel.consultation_status} />
          </div>
          <p className="lead">{sel.consultation_notes}</p>
        </section>
      )}

      {consultations.length > 1 && (
        <section className="section">
          <h2>Previous consultations</h2>
          <ul className="list">
            {consultations.map((c) => (
              <li className="item" key={c.id}>
                <div>
                  <p className="item-title">{c.reason_for_visit || 'Consultation'}</p>
                  <p className="hint">{fmtDate(c.consultation_date)}</p>
                </div>
                {c.id === sel?.id ? (
                  <span className="hint">Showing</span>
                ) : (
                  <button className="link-btn" onClick={() => setSelId(c.id)}>
                    View details
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
