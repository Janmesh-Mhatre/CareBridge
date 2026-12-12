import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import AiDraft from '../../components/AiDraft';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  aiApi,
  type ConsultationAiDraftRecord,
  type ProposedFollowUp,
} from '../../services/api';
import { fmtDate } from '../../services/format';

export default function Summaries() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const targetConsultationId = searchParams.get('consultationId');

  const [items, setItems] = useState<ConsultationAiDraftRecord[]>([]);
  const [tab, setTab] = useState<'review' | 'approved'>('review');
  const [selId, setSelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'error' | 'validation'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);

    aiApi
      .listDrafts(session.accessToken)
      .then((res) => {
        if (cancelled) return;
        setItems(res.drafts);
        if (targetConsultationId) {
          const match = res.drafts.find((d) => d.consultation_id === targetConsultationId);
          if (match) {
            setSelId(match.id);
            setTab(match.approval_status === 'approved' ? 'approved' : 'review');
            return;
          }
        }
        if (res.drafts[0]) {
          setSelId(res.drafts[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMsg({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load AI drafts.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken, targetConsultationId]);

  const visible = items.filter((d) =>
    tab === 'review' ? d.approval_status !== 'approved' : d.approval_status === 'approved'
  );
  const sel = visible.find((d) => d.id === selId) ?? visible[0] ?? null;
  const editable = Boolean(sel && sel.approval_status !== 'approved');

  function patchLocal(patch: Partial<ConsultationAiDraftRecord>) {
    if (!sel) return;
    setItems((prev) => prev.map((d) => (d.id === sel.id ? { ...d, ...patch } : d)));
  }

  function updateFollowUp(index: number, patch: Partial<ProposedFollowUp>) {
    if (!sel) return;
    const next = sel.proposed_followups.map((f, i) => (i === index ? { ...f, ...patch } : f));
    patchLocal({ proposed_followups: next });
  }

  function addFollowUp() {
    if (!sel) return;
    patchLocal({
      proposed_followups: [
        ...sel.proposed_followups,
        { action: '', due_date: null, description: '' },
      ],
    });
  }

  function removeFollowUp(index: number) {
    if (!sel) return;
    patchLocal({
      proposed_followups: sel.proposed_followups.filter((_, i) => i !== index),
    });
  }

  async function saveDraft() {
    if (!session?.accessToken || !sel) return;
    if (!sel.consultation_summary.trim() || !sel.patient_friendly_explanation.trim()) {
      setMsg({
        kind: 'validation',
        text: 'Consultation summary and patient-friendly explanation are required.',
      });
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const cleanFollowUps = sel.proposed_followups.filter((f) => f.action.trim());
      const { draft } = await aiApi.updateDraft(session.accessToken, sel.consultation_id, {
        main_concern: sel.main_concern,
        consultation_summary: sel.consultation_summary,
        recorded_observations: sel.recorded_observations.filter((x) => x.trim()),
        doctor_recorded_instructions: sel.doctor_recorded_instructions.filter((x) => x.trim()),
        patient_friendly_explanation: sel.patient_friendly_explanation,
        proposed_followups: cleanFollowUps,
        missing_information: sel.missing_information,
        uncertainties: sel.uncertainties,
      });
      setItems((prev) => prev.map((d) => (d.id === draft.id ? draft : d)));
      setMsg({ kind: 'success', text: 'Draft saved.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to save draft.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function approveAndPublish() {
    if (!session?.accessToken || !sel) return;
    setBusy(true);
    setMsg(null);
    try {
      // Save latest edits before approving
      const cleanFollowUps = sel.proposed_followups.filter((f) => f.action.trim());
      await aiApi.updateDraft(session.accessToken, sel.consultation_id, {
        main_concern: sel.main_concern,
        consultation_summary: sel.consultation_summary,
        recorded_observations: sel.recorded_observations.filter((x) => x.trim()),
        doctor_recorded_instructions: sel.doctor_recorded_instructions.filter((x) => x.trim()),
        patient_friendly_explanation: sel.patient_friendly_explanation,
        proposed_followups: cleanFollowUps,
        missing_information: sel.missing_information,
        uncertainties: sel.uncertainties,
      });

      const { draft } = await aiApi.approveDraft(session.accessToken, sel.consultation_id);
      setItems((prev) => prev.map((d) => (d.id === draft.id ? draft : d)));
      setConfirmApprove(false);
      setTab('approved');
      setSelId(draft.id);
      setMsg({ kind: 'success', text: 'Approved and published to the patient portal.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to approve draft.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function rejectDraft() {
    if (!session?.accessToken || !sel) return;
    setBusy(true);
    setMsg(null);
    try {
      const { draft } = await aiApi.rejectDraft(
        session.accessToken,
        sel.consultation_id,
        rejectReason.trim() || undefined
      );
      setItems((prev) => prev.map((d) => (d.id === draft.id ? draft : d)));
      setShowReject(false);
      setRejectReason('');
      setMsg({
        kind: 'success',
        text: 'Draft rejected. Original consultation notes remain unchanged and hidden from the patient.',
      });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to reject draft.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="AI Summaries"
        meta="Review, edit, approve, or reject AI-generated consultation drafts before patients see them."
      />

      {loading && <Notice kind="loading">Loading AI drafts…</Notice>}

      <div className="tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'review'}
          onClick={() => {
            setTab('review');
            setMsg(null);
            setConfirmApprove(false);
            setShowReject(false);
          }}
        >
          Needs review ({items.filter((d) => d.approval_status !== 'approved').length})
        </button>
        <button
          role="tab"
          aria-selected={tab === 'approved'}
          onClick={() => {
            setTab('approved');
            setMsg(null);
            setConfirmApprove(false);
            setShowReject(false);
          }}
        >
          Approved &amp; published ({items.filter((d) => d.approval_status === 'approved').length})
        </button>
      </div>

      <div className="split">
        <ul className="pick-list">
          {visible.length === 0 && <li className="empty">No summaries in this tab.</li>}
          {visible.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                aria-current={d.id === sel?.id ? 'true' : undefined}
                onClick={() => {
                  setSelId(d.id);
                  setMsg(null);
                  setConfirmApprove(false);
                  setShowReject(false);
                }}
              >
                <strong>{d.patient?.full_name ?? 'Patient'}</strong>
                <span className="hint">
                  {d.patient?.carebridge_id ?? ''} ·{' '}
                  {fmtDate(d.consultation?.consultation_date ?? d.generated_at)}
                </span>
                <StatusBadge status={d.approval_status} />
              </button>
            </li>
          ))}
        </ul>

        {sel && (
          <section className="section">
            <div className="page-header tight">
              <div>
                <h2>
                  {sel.patient?.full_name ?? 'Patient'} ({sel.patient?.carebridge_id ?? ''})
                </h2>
                <p className="hint">
                  Model: {sel.ai_model} · Generated {fmtDate(sel.generated_at)}
                </p>
              </div>
              <StatusBadge status={sel.approval_status} />
            </div>

            {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

            <AiDraft approved={sel.approval_status === 'approved'}>
              <div className="field">
                <label htmlFor="s-concern">Main concern</label>
                <input
                  id="s-concern"
                  value={sel.main_concern}
                  disabled={!editable}
                  onChange={(e) => patchLocal({ main_concern: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="s-clin">Consultation summary</label>
                <textarea
                  id="s-clin"
                  value={sel.consultation_summary}
                  disabled={!editable}
                  onChange={(e) => patchLocal({ consultation_summary: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="s-obs">Recorded observations (one per line)</label>
                <textarea
                  id="s-obs"
                  value={sel.recorded_observations.join('\n')}
                  disabled={!editable}
                  onChange={(e) =>
                    patchLocal({ recorded_observations: e.target.value.split('\n') })
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="s-inst">Doctor-recorded instructions (one per line)</label>
                <textarea
                  id="s-inst"
                  value={sel.doctor_recorded_instructions.join('\n')}
                  disabled={!editable}
                  onChange={(e) =>
                    patchLocal({ doctor_recorded_instructions: e.target.value.split('\n') })
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="s-pat">Patient-friendly explanation</label>
                <textarea
                  id="s-pat"
                  value={sel.patient_friendly_explanation}
                  disabled={!editable}
                  onChange={(e) => patchLocal({ patient_friendly_explanation: e.target.value })}
                />
              </div>

              <div className="field">
                <div className="page-header tight" style={{ marginBottom: '0.4rem' }}>
                  <label>Proposed follow-up actions</label>
                  {editable && (
                    <button type="button" className="link-btn" onClick={addFollowUp}>
                      + Add follow-up
                    </button>
                  )}
                </div>
                {sel.proposed_followups.length === 0 ? (
                  <p className="hint">No proposed follow-ups extracted.</p>
                ) : (
                  sel.proposed_followups.map((f, idx) => (
                    <div key={idx} className="section" style={{ padding: '0.75rem', marginBottom: '0.5rem' }}>
                      <div className="grid-2">
                        <div className="field">
                          <label htmlFor={`fu-act-${idx}`}>Action</label>
                          <input
                            id={`fu-act-${idx}`}
                            value={f.action}
                            disabled={!editable}
                            onChange={(e) => updateFollowUp(idx, { action: e.target.value })}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`fu-due-${idx}`}>Due date</label>
                          <input
                            id={`fu-due-${idx}`}
                            type="date"
                            value={f.due_date ?? ''}
                            disabled={!editable}
                            onChange={(e) =>
                              updateFollowUp(idx, { due_date: e.target.value || null })
                            }
                          />
                        </div>
                      </div>
                      <div className="field" style={{ marginBottom: editable ? '0.5rem' : 0 }}>
                        <label htmlFor={`fu-desc-${idx}`}>Description</label>
                        <input
                          id={`fu-desc-${idx}`}
                          value={f.description}
                          disabled={!editable}
                          onChange={(e) => updateFollowUp(idx, { description: e.target.value })}
                        />
                      </div>
                      {editable && (
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => removeFollowUp(idx)}
                        >
                          Remove follow-up
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              {(sel.missing_information.length > 0 || sel.uncertainties.length > 0) && (
                <div className="quote">
                  {sel.missing_information.length > 0 && (
                    <>
                      <p className="item-title">Missing information flagged by AI</p>
                      <ul className="plain">
                        {sel.missing_information.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {sel.uncertainties.length > 0 && (
                    <>
                      <p className="item-title" style={{ marginTop: '0.5rem' }}>
                        Uncertainties
                      </p>
                      <ul className="plain">
                        {sel.uncertainties.map((u, i) => (
                          <li key={i}>{u}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </AiDraft>

            {sel.approved_at && (
              <p className="hint" style={{ marginBottom: '0.75rem' }}>
                Approved and published on {fmtDate(sel.approved_at)}.
              </p>
            )}

            {sel.approval_status === 'rejected' && sel.rejection_reason && (
              <p className="hint" style={{ marginBottom: '0.75rem' }}>
                Rejection reason: {sel.rejection_reason}
              </p>
            )}

            {editable && (
              <div className="row">
                <button type="button" className="btn secondary" onClick={saveDraft} disabled={busy}>
                  Save Draft
                </button>
                {!confirmApprove ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setConfirmApprove(true);
                      setShowReject(false);
                    }}
                    disabled={busy}
                  >
                    Approve and Publish
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn"
                      onClick={approveAndPublish}
                      disabled={busy}
                    >
                      {busy ? 'Publishing…' : 'Confirm Approval & Publish'}
                    </button>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => setConfirmApprove(false)}
                      disabled={busy}
                    >
                      Cancel
                    </button>
                  </>
                )}
                {!showReject && !confirmApprove && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setShowReject(true)}
                    disabled={busy}
                  >
                    Reject Draft
                  </button>
                )}
              </div>
            )}

            {showReject && editable && (
              <div className="section" style={{ marginTop: '1rem', marginBottom: 0 }}>
                <div className="field">
                  <label htmlFor="reject-reason">Rejection reason (optional)</label>
                  <input
                    id="reject-reason"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Missing medication dosage details"
                  />
                </div>
                <div className="row">
                  <button type="button" className="btn" onClick={rejectDraft} disabled={busy}>
                    Confirm Reject
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => setShowReject(false)}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </>
  );
}
