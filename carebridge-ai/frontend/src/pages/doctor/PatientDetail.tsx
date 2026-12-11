import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import { ApiError, doctorApi, type PatientDetailResponse } from '../../services/api';
import { fmtDate } from '../../services/format';

export default function PatientDetail() {
  const { patientId } = useParams<{ patientId: string }>();
  const { session } = useAuth();
  const [detail, setDetail] = useState<PatientDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.accessToken || !patientId) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    doctorApi
      .getPatientDetail(session.accessToken, patientId)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'You do not have permission to view this patient.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken, patientId]);

  if (loading) {
    return (
      <>
        <PageHeader title="Patient Profile" />
        <Notice kind="loading">Loading patient record…</Notice>
      </>
    );
  }

  if (error || !detail) {
    return (
      <>
        <PageHeader
          title="Patient Profile"
          actions={<Link className="btn secondary" to="/doctor/patients">Back to patients</Link>}
        />
        <Notice kind="denied">{error || 'Patient record unavailable.'}</Notice>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={detail.patient.full_name}
        meta={`CareBridge ID: ${detail.patient.carebridge_id}`}
        actions={
          <div className="row">
            <Link className="btn secondary" to="/doctor/patients">Back to patients</Link>
            <Link className="btn" to={`/doctor/consultations?patientId=${detail.patient.id}`}>
              New consultation
            </Link>
          </div>
        }
      />

      <section className="section">
        <h2>Patient details</h2>
        <div className="grid-2">
          <div>
            <p className="hint">Full name</p>
            <p><strong>{detail.patient.full_name}</strong></p>
          </div>
          <div>
            <p className="hint">CareBridge ID</p>
            <p><strong>{detail.patient.carebridge_id}</strong></p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Consultation history</h2>
        {detail.consultations.length === 0 ? (
          <p className="empty">No consultations recorded for this patient yet.</p>
        ) : (
          <ul className="list">
            {detail.consultations.map((c) => (
              <li className="item" key={c.id}>
                <div>
                  <p className="item-title">
                    {fmtDate(c.consultation_date)} — {c.reason_for_visit || 'Consultation'}
                  </p>
                  <p>{c.consultation_notes}</p>
                  <p className="hint">
                    {c.patient_visible ? 'Visible to patient' : 'Doctor-only'}
                  </p>
                </div>
                <StatusBadge status={c.consultation_status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <h2>Follow-ups</h2>
        {detail.follow_ups.length === 0 ? (
          <p className="empty">No follow-ups recorded for this patient.</p>
        ) : (
          <ul className="list">
            {detail.follow_ups.map((f) => (
              <li className="item" key={f.id}>
                <div>
                  <p className="item-title">{f.title}</p>
                  {f.instructions && <p>{f.instructions}</p>}
                  <p className="hint">
                    {f.due_date ? `Due ${fmtDate(f.due_date)}` : 'No due date'} ·{' '}
                    {f.patient_visible ? 'Visible to patient' : 'Internal only'}
                  </p>
                </div>
                <StatusBadge status={f.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
