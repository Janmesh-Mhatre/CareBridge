import { useEffect, useState, type FormEvent } from 'react';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Table from '../../components/Table';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  doctorApi,
  type ConsultationRecord,
  type DoctorPatientLink,
  type FollowUpRecord,
} from '../../services/api';
import { fmtDate } from '../../services/format';
import type { FollowUpStatus } from '../../types';

const STATUSES: [FollowUpStatus, string][] = [
  ['pending', 'Pending'],
  ['in_progress', 'In progress'],
  ['overdue', 'Overdue'],
  ['resolved', 'Resolved'],
];

export default function DoctorFollowUps() {
  const { session } = useAuth();
  const [items, setItems] = useState<FollowUpRecord[]>([]);
  const [patients, setPatients] = useState<DoctorPatientLink[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'validation' | 'error'; text: string } | null>(null);

  const [draft, setDraft] = useState({
    title: '',
    instructions: '',
    patient_id: '',
    consultation_id: '',
    due_date: '',
    patient_visible: true,
  });

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);

    Promise.all([
      doctorApi.getFollowUps(session.accessToken),
      doctorApi.getPatients(session.accessToken),
      doctorApi.getConsultations(session.accessToken),
    ])
      .then(([fRes, pRes, cRes]) => {
        if (cancelled) return;
        setItems(fRes.follow_ups);
        setPatients(pRes.patients);
        setConsultations(cRes.consultations);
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

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!session?.accessToken) return;
    if (!draft.title.trim() || !draft.patient_id) {
      setMsg({ kind: 'validation', text: 'Enter a follow-up title and select a patient.' });
      return;
    }

    setSubmitting(true);
    setMsg(null);
    try {
      const { follow_up } = await doctorApi.createFollowUp(session.accessToken, {
        patient_id: draft.patient_id,
        consultation_id: draft.consultation_id || null,
        title: draft.title.trim(),
        instructions: draft.instructions.trim(),
        due_date: draft.due_date || null,
        patient_visible: draft.patient_visible,
      });
      setItems((prev) => [follow_up, ...prev]);
      setDraft({
        title: '',
        instructions: '',
        patient_id: '',
        consultation_id: '',
        due_date: '',
        patient_visible: true,
      });
      setShowForm(false);
      setMsg({ kind: 'success', text: 'Follow-up created.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to create follow-up.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id: string, status: FollowUpStatus) {
    if (!session?.accessToken) return;
    try {
      const { follow_up } = await doctorApi.updateFollowUp(session.accessToken, id, { status });
      setItems((prev) => prev.map((f) => (f.id === id ? follow_up : f)));
      setMsg({ kind: 'success', text: 'Follow-up status updated.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update follow-up.',
      });
    }
  }

  const patientConsultations = consultations.filter((c) => c.patient_id === draft.patient_id);

  return (
    <>
      <PageHeader
        title="Follow-ups"
        meta="Manage follow-up tasks linked to your patients and consultations."
        actions={
          <button
            className="btn"
            onClick={() => {
              setShowForm(!showForm);
              setMsg(null);
            }}
          >
            {showForm ? 'Cancel' : 'New follow-up'}
          </button>
        }
      />

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {loading && <Notice kind="loading">Loading follow-ups…</Notice>}

      {showForm && (
        <section className="section">
          <h2>New follow-up</h2>
          <form onSubmit={create} noValidate>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="f-title">Follow-up title</label>
                <input
                  id="f-title"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="e.g. Review blood test report"
                />
              </div>
              <div className="field">
                <label htmlFor="f-patient">Patient</label>
                <select
                  id="f-patient"
                  value={draft.patient_id}
                  onChange={(e) =>
                    setDraft({ ...draft, patient_id: e.target.value, consultation_id: '' })
                  }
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
                <label htmlFor="f-consult">Related consultation (optional)</label>
                <select
                  id="f-consult"
                  value={draft.consultation_id}
                  onChange={(e) => setDraft({ ...draft, consultation_id: e.target.value })}
                  disabled={!draft.patient_id}
                >
                  <option value="">None</option>
                  {patientConsultations.map((c) => (
                    <option key={c.id} value={c.id}>
                      {fmtDate(c.consultation_date)} — {c.reason_for_visit || 'Consultation'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="f-due">Due date</label>
                <input
                  id="f-due"
                  type="date"
                  value={draft.due_date}
                  onChange={(e) => setDraft({ ...draft, due_date: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="f-inst">Instructions (optional)</label>
              <textarea
                id="f-inst"
                value={draft.instructions}
                onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                placeholder="Patient-friendly instructions or clinical notes…"
              />
            </div>

            <div className="field">
              <label className="row" style={{ fontWeight: 500 }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={draft.patient_visible}
                  onChange={(e) => setDraft({ ...draft, patient_visible: e.target.checked })}
                />
                <span>Visible to patient in the patient portal</span>
              </label>
            </div>

            <button className="btn" type="submit" disabled={submitting}>
              {submitting ? 'Creating…' : 'Create follow-up'}
            </button>
          </form>
        </section>
      )}

      <section className="section flush">
        <Table<FollowUpRecord>
          empty="No follow-up actions."
          rows={items}
          columns={[
            {
              label: 'Follow-up',
              render: (f) => (
                <>
                  <strong>{f.title}</strong>
                  {f.instructions && <div className="hint">{f.instructions}</div>}
                  <div className="hint">
                    {f.patient_visible ? 'Visible to patient' : 'Internal only'}
                  </div>
                </>
              ),
            },
            {
              label: 'Patient',
              render: (f) => (
                <>
                  {f.patient?.full_name ?? 'Patient'}
                  <div className="hint">{f.patient?.carebridge_id ?? ''}</div>
                </>
              ),
            },
            { label: 'Due', render: (f) => fmtDate(f.due_date) },
            { label: 'Status', render: (f) => <StatusBadge status={f.status} /> },
            {
              label: 'Update',
              render: (f) => (
                <select
                  aria-label="Update status"
                  value={f.status}
                  onChange={(e) => updateStatus(f.id, e.target.value as FollowUpStatus)}
                >
                  {STATUSES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
