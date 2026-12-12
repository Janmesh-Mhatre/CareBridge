import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  patientApi,
  type ConsultationRecord,
  type FollowUpRecord,
  type PatientDoctorLink,
} from '../../services/api';
import { fmtDate } from '../../services/format';
import { PATIENT_STATUS } from './FollowUps';

export default function Overview() {
  const { session } = useAuth();
  const [doctors, setDoctors] = useState<PatientDoctorLink[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      patientApi.getDoctors(session.accessToken),
      patientApi.getConsultations(session.accessToken),
      patientApi.getFollowUps(session.accessToken),
    ])
      .then(([dRes, cRes, fRes]) => {
        if (cancelled) return;
        setDoctors(dRes.doctors);
        setConsultations(cRes.consultations);
        setFollowUps(fRes.follow_ups);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load your dashboard.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  const latest = consultations[0];

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p className="hint">
            {session?.fullName} ({session?.carebridgeId})
          </p>
        </div>
        <Link className="btn secondary" to="/patient/profile">
          My Profile
        </Link>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="loading">Loading your care summary…</Notice>}

      <section className="section">
        <h2>Assigned doctor</h2>
        {!loading && doctors.length === 0 ? (
          <p className="empty">No doctor assigned yet.</p>
        ) : (
          <ul className="list">
            {doctors.map((row) => (
              <li className="item" key={row.relationship_id}>
                <div>
                  <p className="item-title">{row.doctor.full_name}</p>
                  <p className="hint">{row.doctor.carebridge_id}</p>
                </div>
                <span className="badge done">{row.relationship_status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <h2>Latest consultation</h2>
        {!loading && !latest ? (
          <p className="empty">Your doctor has not shared any consultations yet.</p>
        ) : (
          latest && (
            <>
              <p className="hint">
                {fmtDate(latest.consultation_date)}
                {latest.doctor ? ` · ${latest.doctor.full_name} (${latest.doctor.carebridge_id})` : ''}
              </p>
              {latest.approved_summary ? (
                <>
                  <p className="approved-line" style={{ marginTop: '0.4rem' }}>
                    Approved by {latest.approved_summary.approver?.full_name ?? latest.doctor?.full_name ?? 'your doctor'} on{' '}
                    {fmtDate(latest.approved_summary.approved_at)}
                  </p>
                  <p>{latest.approved_summary.patient_friendly_explanation}</p>
                </>
              ) : (
                <>
                  {latest.reason_for_visit && (
                    <p className="item-title" style={{ marginTop: '0.4rem' }}>
                      {latest.reason_for_visit}
                    </p>
                  )}
                  <p>{latest.consultation_notes}</p>
                </>
              )}
              <Link to="/patient/consultation">View consultation history</Link>
            </>
          )
        )}
      </section>

      <section className="section">
        <div className="page-header tight">
          <h2>Follow-ups</h2>
          <Link to="/patient/follow-ups">View all</Link>
        </div>
        {!loading && followUps.length === 0 ? (
          <p className="empty">You have no follow-up items right now.</p>
        ) : (
          <ul className="list">
            {followUps.slice(0, 5).map((f) => (
              <li className="item" key={f.id}>
                <div>
                  <p className="item-title">{f.title}</p>
                  {f.instructions && <p className="hint">{f.instructions}</p>}
                  <p className="hint">
                    {f.due_date ? `Due ${fmtDate(f.due_date)}` : 'No due date'}
                  </p>
                </div>
                <StatusBadge status={f.status} label={PATIENT_STATUS[f.status]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
