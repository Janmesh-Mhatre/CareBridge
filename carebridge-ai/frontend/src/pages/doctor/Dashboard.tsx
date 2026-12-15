import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  doctorApi,
  knowledgeApi,
  type ConsultationRecord,
  type DoctorOperationalBriefing,
  type DoctorPatientLink,
  type FollowUpRecord,
  type KnowledgePageDetail,
} from '../../services/api';
import { fmtDate } from '../../services/format';

export default function Dashboard() {
  const { session } = useAuth();
  const [patients, setPatients] = useState<DoctorPatientLink[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([]);
  const [briefing, setBriefing] = useState<DoctorOperationalBriefing | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<KnowledgePageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    Promise.all([
      doctorApi.getPatients(session.accessToken),
      doctorApi.getConsultations(session.accessToken),
      doctorApi.getFollowUps(session.accessToken),
    ])
      .then(([pRes, cRes, fRes]) => {
        if (cancelled) return;
        setPatients(pRes.patients);
        setConsultations(cRes.consultations);
        setFollowUps(fRes.follow_ups);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load dashboard data.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    knowledgeApi
      .getDoctorBriefing(session.accessToken)
      .then((res) => {
        if (!cancelled) setBriefing(res);
      })
      .catch(() => {
        // Optional briefing degrades gracefully
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  const openFollowUps = followUps.filter((f) => f.status !== 'resolved');
  const overdueFollowUps = followUps.filter((f) => f.status === 'overdue');

  const counts: [string, number, string][] = [
    ['Assigned patients', patients.length, '/doctor/patients'],
    ['Consultations', consultations.length, '/doctor/consultations'],
    ['Open follow-ups', openFollowUps.length, '/doctor/follow-ups'],
    ['Overdue follow-ups', overdueFollowUps.length, '/doctor/follow-ups'],
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        meta={`${session?.fullName ?? 'Doctor'} (${session?.carebridgeId ?? ''})`}
        actions={<Link className="btn" to="/doctor/consultations">New consultation</Link>}
      />

      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="loading">Loading dashboard…</Notice>}

      <div className="counts">
        {counts.map(([label, n, to]) => (
          <Link className="count" key={label} to={to}>
            <strong>{n}</strong>
            <span>{label}</span>
          </Link>
        ))}
      </div>

      <section className="section">
        <div className="page-header tight">
          <h2>Recent consultations</h2>
          <Link to="/doctor/consultations">View all</Link>
        </div>
        {!loading && consultations.length === 0 ? (
          <p className="empty">No consultations recorded yet.</p>
        ) : (
          <ul className="list">
            {consultations.slice(0, 5).map((c) => (
              <li className="item" key={c.id}>
                <div>
                  <p className="item-title">
                    {c.patient?.full_name ?? 'Patient'} ({c.patient?.carebridge_id ?? ''})
                  </p>
                  <p className="hint">
                    {fmtDate(c.consultation_date)} — {c.reason_for_visit || 'Consultation'}
                  </p>
                </div>
                <div className="row">
                  <StatusBadge status={c.consultation_status} />
                  <Link className="btn secondary" to={`/doctor/patients/${c.patient_id}`}>
                    Open patient
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="section">
        <div className="page-header tight">
          <h2>Pending follow-ups</h2>
          <Link to="/doctor/follow-ups">Manage follow-ups</Link>
        </div>
        {!loading && openFollowUps.length === 0 ? (
          <p className="empty">No open follow-ups.</p>
        ) : (
          <ul className="list">
            {openFollowUps.slice(0, 5).map((f) => (
              <li className="item" key={f.id}>
                <div>
                  <p className="item-title">{f.title}</p>
                  <p className="hint">
                    {f.patient?.full_name ?? 'Patient'} ({f.patient?.carebridge_id ?? ''})
                    {f.due_date ? ` · Due ${fmtDate(f.due_date)}` : ''}
                  </p>
                </div>
                <StatusBadge status={f.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {briefing && (
        <section className="section">
          <h2>Operational Briefing &amp; Clinical Guidelines</h2>
          <p className="hint" style={{ marginBottom: '0.75rem' }}>
            Unanswered requests: {briefing.metrics.unanswered_requests} · Waiting &gt;24h:{' '}
            {briefing.metrics.requests_waiting_over_24h} · Pending AI approvals:{' '}
            {briefing.metrics.pending_ai_approvals} · Overdue follow-ups:{' '}
            {briefing.metrics.overdue_follow_ups}
          </p>
          {briefing.suggested_knowledge.length > 0 && (
            <ul className="list">
              {briefing.suggested_knowledge.map((page) => (
                <li className="item" key={page.id}>
                  <div>
                    <p className="item-title">{page.title}</p>
                    <p className="hint">Source: {page.source}</p>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => {
                        if (!session?.accessToken) return;
                        knowledgeApi
                          .getPage(session.accessToken, page.id)
                          .then((r) => setSelectedDoc(r.page))
                          .catch(() => {});
                      }}
                    >
                      View guideline
                    </button>
                    <a href={page.url} target="_blank" rel="noreferrer">
                      Open in Confluence
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {selectedDoc && (
            <div className="quote" style={{ marginTop: '0.75rem' }}>
              <div className="page-header tight">
                <strong>{selectedDoc.title}</strong>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setSelectedDoc(null)}
                >
                  Close
                </button>
              </div>
              <p style={{ whiteSpace: 'pre-line' }}>
                {selectedDoc.content || 'View full guideline in Confluence.'}
              </p>
            </div>
          )}
        </section>
      )}
    </>
  );
}
