import { useEffect, useMemo, useState } from 'react';
import AccordionCard from '../../components/AccordionCard';
import Notice from '../../components/Notice';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { ApiError, patientApi, type ConsultationRecord } from '../../services/api';
import { fmtDate } from '../../services/format';

export default function MyConsultation() {
  const { session } = useAuth();
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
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

  const sortedConsultations = useMemo(
    () =>
      [...consultations].sort((a, b) =>
        b.consultation_date.localeCompare(a.consultation_date)
      ),
    [consultations]
  );

  function toggleCard(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>My Consultations</h1>
          <p className="hint">Select a consultation to view its summary and follow-up checklist.</p>
        </div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="loading">Loading consultation history…</Notice>}

      {!loading && sortedConsultations.length === 0 && (
        <p className="empty">Your doctor has not shared any consultations yet.</p>
      )}

      {sortedConsultations.length > 0 && (
        <div className="accordion-list">
          {sortedConsultations.map((c) => {
            const approved = c.approved_summary ?? null;
            const title = approved?.main_concern || c.reason_for_visit || 'Consultation';
            const doctorLabel = c.doctor
              ? `${c.doctor.full_name} (${c.doctor.carebridge_id}) · `
              : '';
            const meta = `${doctorLabel}${fmtDate(c.consultation_date)}`;
            const expanded = expandedIds.has(c.id);

            return (
              <AccordionCard
                key={c.id}
                id={`consult-${c.id}`}
                title={title}
                meta={meta}
                badge={
                  approved ? (
                    <StatusBadge status="published" label="Approved" />
                  ) : (
                    <StatusBadge status={c.consultation_status} />
                  )
                }
                expanded={expanded}
                onToggle={() => toggleCard(c.id)}
              >
                {approved ? (
                  <>
                    <p className="approved-line">
                      AI-assisted summary approved by{' '}
                      {approved.approver?.full_name ?? c.doctor?.full_name ?? 'your doctor'} on{' '}
                      {fmtDate(approved.approved_at)}
                    </p>

                    <p className="lead">{approved.patient_friendly_explanation}</p>

                    <h2>Consultation summary</h2>
                    <p>{approved.consultation_summary}</p>

                    {approved.doctor_recorded_instructions.length > 0 && (
                      <>
                        <h2 style={{ marginTop: '1rem' }}>Doctor-approved instructions</h2>
                        <ul className="plain">
                          {approved.doctor_recorded_instructions.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      </>
                    )}

                    {approved.proposed_followups.length > 0 && (
                      <>
                        <h2 style={{ marginTop: '1rem' }}>Approved follow-up checklist</h2>
                        <ul className="plain">
                          {approved.proposed_followups.map((f, idx) => (
                            <li key={idx}>
                              <strong>{f.action}</strong>
                              {f.due_date ? ` (Due ${fmtDate(f.due_date)})` : ''}
                              {f.description ? ` — ${f.description}` : ''}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                ) : (
                  <p className="lead">{c.consultation_notes}</p>
                )}
              </AccordionCard>
            );
          })}
        </div>
      )}
    </>
  );
}
