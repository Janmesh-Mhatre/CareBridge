import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Notice from '../../components/Notice';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  aiApi,
  doctorApi,
  type ConsultationRecord,
  type DoctorPatientLink,
} from '../../services/api';
import { fmtDate } from '../../services/format';

export default function Consultations() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const initialPatientId = searchParams.get('patientId') ?? '';

  const [patients, setPatients] = useState<DoctorPatientLink[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'validation' | 'error' | 'loading';
    text: string;
    draftConsultationId?: string;
  } | null>(null);

  const [form, setForm] = useState({
    patient_id: initialPatientId,
    consultation_date: new Date().toISOString().slice(0, 10),
    reason_for_visit: '',
    consultation_notes: '',
    consultation_status: 'completed' as 'scheduled' | 'completed' | 'cancelled',
    patient_visible: true,
  });

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      doctorApi.getPatients(session.accessToken),
      doctorApi.getConsultations(session.accessToken),
    ])
      .then(([pRes, cRes]) => {
        if (cancelled) return;
        setPatients(pRes.patients);
        setConsultations(cRes.consultations);
        if (cRes.consultations[0]) {
          setSelectedId(cRes.consultations[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load consultation data.',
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

  async function saveConsultationOnly(): Promise<ConsultationRecord | null> {
    if (!session?.accessToken) return null;
    if (!form.patient_id || !form.reason_for_visit.trim() || !form.consultation_notes.trim()) {
      setNotice({
        kind: 'validation',
        text: 'Select a patient and enter both reason for visit and consultation notes.',
      });
      return null;
    }

    const { consultation } = await doctorApi.createConsultation(session.accessToken, {
      patient_id: form.patient_id,
      consultation_date: form.consultation_date,
      reason_for_visit: form.reason_for_visit.trim(),
      consultation_notes: form.consultation_notes.trim(),
      consultation_status: form.consultation_status,
      patient_visible: form.patient_visible,
    });

    setConsultations((prev) => [consultation, ...prev]);
    setSelectedId(consultation.id);
    setForm((prev) => ({
      ...prev,
      reason_for_visit: '',
      consultation_notes: '',
    }));
    return consultation;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const saved = await saveConsultationOnly();
      if (saved) {
        setNotice({ kind: 'success', text: 'Consultation record saved.' });
      }
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to save consultation.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveAndGenerateAi() {
    if (!session?.accessToken) return;
    setSubmitting(true);
    setNotice({ kind: 'loading', text: 'Saving consultation and generating AI summary draft…' });
    try {
      const saved = await saveConsultationOnly();
      if (!saved) {
        setSubmitting(false);
        return;
      }
      await aiApi.generateSummary(session.accessToken, {
        consultation_id: saved.id,
        main_concern: saved.reason_for_visit,
        consultation_notes: saved.consultation_notes,
      });
      setNotice({
        kind: 'success',
        text: 'AI summary draft generated and awaiting your review.',
        draftConsultationId: saved.id,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to generate AI summary.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGenerateForExisting(consultation: ConsultationRecord) {
    if (!session?.accessToken) return;
    setGeneratingId(consultation.id);
    setNotice({ kind: 'loading', text: 'Generating AI summary draft…' });
    try {
      await aiApi.generateSummary(session.accessToken, {
        consultation_id: consultation.id,
        main_concern: consultation.reason_for_visit,
        consultation_notes: consultation.consultation_notes,
      });
      setNotice({
        kind: 'success',
        text: 'AI summary draft generated and awaiting your review.',
        draftConsultationId: consultation.id,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to generate AI summary.',
      });
    } finally {
      setGeneratingId(null);
    }
  }

  const selected = consultations.find((c) => c.id === selectedId) ?? consultations[0] ?? null;

  return (
    <>
      <PageHeader
        title="Consultations"
        meta="Enter consultation notes and optionally generate an AI draft for clinician review."
      />

      {notice && (
        <Notice kind={notice.kind}>
          {notice.text}{' '}
          {notice.draftConsultationId && (
            <Link to={`/doctor/summaries?consultationId=${notice.draftConsultationId}`}>
              Review in AI Summaries
            </Link>
          )}
        </Notice>
      )}
      {loading && <Notice kind="loading">Loading consultations…</Notice>}

      <section className="section">
        <p className="source-tag">Clinician-entered</p>
        <h2>New consultation</h2>
        <form onSubmit={handleSubmit} noValidate>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="c-patient">Patient</label>
              <select
                id="c-patient"
                value={form.patient_id}
                onChange={(e) => setForm({ ...form, patient_id: e.target.value })}
              >
                <option value="">Select patient</option>
                {patients.map((row) => (
                  <option key={row.patient.id} value={row.patient.id}>
                    {row.patient.full_name} ({row.patient.carebridge_id})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="c-date">Consultation date</label>
              <input
                id="c-date"
                type="date"
                value={form.consultation_date}
                onChange={(e) => setForm({ ...form, consultation_date: e.target.value })}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="c-reason">Main concern / reason for visit</label>
              <input
                id="c-reason"
                value={form.reason_for_visit}
                onChange={(e) => setForm({ ...form, reason_for_visit: e.target.value })}
                placeholder="e.g. Post-visit blood pressure follow-up"
              />
            </div>
            <div className="field">
              <label htmlFor="c-status">Status</label>
              <select
                id="c-status"
                value={form.consultation_status}
                onChange={(e) =>
                  setForm({
                    ...form,
                    consultation_status: e.target.value as 'scheduled' | 'completed' | 'cancelled',
                  })
                }
              >
                <option value="completed">Completed</option>
                <option value="scheduled">Scheduled</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="c-notes">Consultation notes, observations, and instructions</label>
            <textarea
              id="c-notes"
              value={form.consultation_notes}
              onChange={(e) => setForm({ ...form, consultation_notes: e.target.value })}
              placeholder="Enter clinical observations, instructions, and proposed next steps…"
            />
          </div>

          <div className="field">
            <label className="row" style={{ fontWeight: 500 }}>
              <input
                type="checkbox"
                style={{ width: 'auto' }}
                checked={form.patient_visible}
                onChange={(e) => setForm({ ...form, patient_visible: e.target.checked })}
              />
              <span>Make this consultation available in the patient portal</span>
            </label>
          </div>

          <div className="row">
            <button className="btn secondary" type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : 'Save consultation'}
            </button>
            <button
              className="btn"
              type="button"
              onClick={handleSaveAndGenerateAi}
              disabled={submitting}
            >
              Generate AI Summary
            </button>
          </div>
        </form>
      </section>

      <section className="section">
        <h2>Consultation history</h2>
        {!loading && consultations.length === 0 ? (
          <p className="empty">No consultations recorded yet.</p>
        ) : (
          <div className="split">
            <ul className="pick-list">
              {consultations.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    aria-current={selected?.id === c.id ? 'true' : undefined}
                    onClick={() => setSelectedId(c.id)}
                  >
                    <strong>{c.patient?.full_name ?? 'Patient'}</strong>
                    <span className="hint">
                      {fmtDate(c.consultation_date)} · {c.patient?.carebridge_id ?? ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {selected && (
              <div className="section" style={{ marginBottom: 0 }}>
                <div className="page-header tight">
                  <div>
                    <h2 style={{ marginBottom: '0.2rem' }}>
                      {selected.reason_for_visit || 'Consultation'}
                    </h2>
                    <p className="hint">
                      {selected.patient?.full_name} ({selected.patient?.carebridge_id}) ·{' '}
                      {fmtDate(selected.consultation_date)}
                    </p>
                  </div>
                  <StatusBadge status={selected.consultation_status} />
                </div>
                <p>{selected.consultation_notes}</p>
                <p className="hint" style={{ marginTop: '0.75rem' }}>
                  Visibility: {selected.patient_visible ? 'Available to patient' : 'Doctor-only'}
                </p>
                <div className="row" style={{ marginTop: '0.75rem' }}>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => handleGenerateForExisting(selected)}
                    disabled={generatingId === selected.id}
                  >
                    {generatingId === selected.id ? 'Generating…' : 'Generate AI Summary'}
                  </button>
                  <Link
                    className="btn secondary"
                    to={`/doctor/summaries?consultationId=${selected.id}`}
                  >
                    Review AI Draft
                  </Link>
                  <Link className="btn secondary" to={`/doctor/patients/${selected.patient_id}`}>
                    Open patient profile
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </>
  );
}
