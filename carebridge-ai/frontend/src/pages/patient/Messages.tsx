import { useCallback, useEffect, useState, type FormEvent } from 'react';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  patientApi,
  requestsApi,
  type ConsultationRecord,
  type PatientRequestRecord,
  type RequestCategory,
  type RequestMessageRecord,
} from '../../services/api';
import { fmtDate, fmtDateTime } from '../../services/format';

const CATEGORIES: RequestCategory[] = [
  'Consultation clarification',
  'Instructions clarification',
  'Follow-up question',
  'Test/report-related question',
  'Other',
];

export default function Messages() {
  const { session } = useAuth();
  const [requests, setRequests] = useState<PatientRequestRecord[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);
  const [selectedRequest, setSelectedRequest] = useState<PatientRequestRecord | null>(null);
  const [messages, setMessages] = useState<RequestMessageRecord[]>([]);

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<RequestCategory>('Consultation clarification');
  const [consultationId, setConsultationId] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [replyText, setReplyText] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'validation' | 'error'; text: string } | null>(null);

  const loadList = useCallback(async () => {
    if (!session?.accessToken) return;
    const [reqRes, consultRes] = await Promise.all([
      requestsApi.listMy(session.accessToken),
      patientApi.getConsultations(session.accessToken),
    ]);
    setRequests(reqRes.requests);
    setConsultations(consultRes.consultations);
  }, [session?.accessToken]);

  const openThread = useCallback(
    async (requestId: string) => {
      if (!session?.accessToken) return;
      const detail = await requestsApi.getById(session.accessToken, requestId);
      setSelectedRequest(detail.request);
      setMessages(detail.messages);
    },
    [session?.accessToken]
  );

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    loadList()
      .catch((err) => {
        if (!cancelled) {
          setNotice({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load your questions.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken, loadList]);

  // Periodic synchronization while a conversation is open
  useEffect(() => {
    if (!selectedRequest || !session?.accessToken) return;
    const id = setInterval(() => {
      openThread(selectedRequest.id).catch(() => {});
      loadList().catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [selectedRequest?.id, session?.accessToken, openThread, loadList]);

  async function submitQuestion(e: FormEvent) {
    e.preventDefault();
    if (!session?.accessToken) return;

    if (subject.trim().length < 2 || !questionText.trim()) {
      setNotice({
        kind: 'validation',
        text: 'Enter a subject and write your question before sending.',
      });
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      const res = await requestsApi.create(session.accessToken, {
        subject: subject.trim(),
        category,
        consultation_id: consultationId || null,
        message: questionText.trim(),
      });
      setRequests((prev) => [res.request, ...prev]);
      setSelectedRequest(res.request);
      setMessages(res.messages);
      setSubject('');
      setConsultationId('');
      setQuestionText('');
      setNotice({ kind: 'success', text: 'Question submitted. Your care team can now review it.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to submit your question.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function sendFollowUpReply(e: FormEvent) {
    e.preventDefault();
    if (!session?.accessToken || !selectedRequest) return;
    if (!replyText.trim()) {
      setNotice({ kind: 'validation', text: 'Write a message before sending.' });
      return;
    }

    setSendingReply(true);
    setNotice(null);
    try {
      const res = await requestsApi.sendMessage(
        session.accessToken,
        selectedRequest.id,
        replyText.trim()
      );
      setMessages((prev) => [...prev, res.message]);
      setSelectedRequest(res.request);
      setRequests((prev) =>
        prev.map((r) =>
          r.id === res.request.id ? { ...res.request, latest_message: res.message } : r
        )
      );
      setReplyText('');
      setNotice({ kind: 'success', text: 'Message sent.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to send message.',
      });
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Ask the Doctor</h1>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      <section className="section">
        <h2>Ask a question</h2>
        <form onSubmit={submitQuestion} noValidate>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="q-subject">Subject</label>
              <input
                id="q-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Question about blood pressure medication"
              />
            </div>
            <div className="field">
              <label htmlFor="q-category">Category</label>
              <select
                id="q-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as RequestCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="q-consult">Related consultation (optional)</label>
            <select
              id="q-consult"
              value={consultationId}
              onChange={(e) => setConsultationId(e.target.value)}
            >
              <option value="">General question (not linked to a consultation)</option>
              {consultations.map((c) => (
                <option key={c.id} value={c.id}>
                  {fmtDate(c.consultation_date)} — {c.reason_for_visit || 'Consultation'}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="m-text">Your question</label>
            <textarea
              id="m-text"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Write your question clearly for your doctor…"
            />
          </div>

          <p className="hint" style={{ marginBottom: '0.9rem' }}>
            CareBridge messages are not an emergency service and may not be monitored continuously.
            For emergencies, contact local emergency services or seek immediate medical care.
          </p>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Sending…' : 'Send question'}
          </button>
        </form>
      </section>

      <section className="section">
        <div className="page-header tight">
          <h2>My Questions</h2>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              loadList().catch(() => {});
              if (selectedRequest) openThread(selectedRequest.id).catch(() => {});
            }}
          >
            Refresh
          </button>
        </div>

        {loading && <Notice kind="loading">Loading your questions…</Notice>}

        {!loading && requests.length === 0 ? (
          <p className="empty">You have not submitted any questions yet.</p>
        ) : (
          <ul className="list">
            {requests.map((r) => (
              <li className="item" key={r.id}>
                <div>
                  <p className="item-title">{r.subject}</p>
                  <p className="hint">
                    {r.category} · Submitted {fmtDateTime(r.created_at)}
                    {r.assignee ? ` · Assigned to ${r.assignee.full_name}` : ''}
                  </p>
                  {r.latest_message && (
                    <p className="hint" style={{ marginTop: '0.25rem' }}>
                      Latest: {r.latest_message.message.slice(0, 120)}
                      {r.latest_message.message.length > 120 ? '…' : ''}
                    </p>
                  )}
                </div>
                <div className="row">
                  <StatusBadge status={r.status} />
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => openThread(r.id)}
                  >
                    {selectedRequest?.id === r.id ? 'Viewing' : 'Open'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedRequest && (
        <section className="section" aria-label="Conversation">
          <div className="page-header tight">
            <div>
              <h2>{selectedRequest.subject}</h2>
              <p className="hint">
                {selectedRequest.category}
                {selectedRequest.consultation
                  ? ` · Consultation ${fmtDate(selectedRequest.consultation.consultation_date)}`
                  : ''}
              </p>
            </div>
            <div className="row">
              <StatusBadge status={selectedRequest.status} />
              <button
                type="button"
                className="link-btn"
                onClick={() => setSelectedRequest(null)}
              >
                Close
              </button>
            </div>
          </div>

          {messages.length === 0 ? (
            <p className="empty">No messages in this conversation yet.</p>
          ) : (
            <ul className="list" style={{ marginBottom: '1rem' }}>
              {messages.map((m) => {
                const isDoctor = m.sender?.role === 'doctor';
                return (
                  <li className="thread" key={m.id}>
                    <div className="item bare">
                      <strong>
                        {m.sender?.full_name ?? 'User'} ({isDoctor ? 'Doctor' : 'You'})
                      </strong>
                      <span className="hint">{fmtDateTime(m.created_at)}</span>
                    </div>
                    <p className={isDoctor ? 'reply' : undefined}>{m.message}</p>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={sendFollowUpReply} noValidate>
            <div className="field">
              <label htmlFor="p-reply">Send a follow-up message</label>
              <textarea
                id="p-reply"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a follow-up message…"
              />
            </div>
            <button className="btn" type="submit" disabled={sendingReply}>
              {sendingReply ? 'Sending…' : 'Send message'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
