import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import AccordionCard from '../../components/AccordionCard';
import Notice from '../../components/Notice';
import StatusBadge from '../../components/StatusBadge';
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
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [threadsById, setThreadsById] = useState<Record<string, RequestMessageRecord[]>>({});
  const [loadingThreads, setLoadingThreads] = useState<Record<string, boolean>>({});
  const [replyById, setReplyById] = useState<Record<string, string>>({});
  const [sendingById, setSendingById] = useState<Record<string, boolean>>({});

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<RequestCategory>('Consultation clarification');
  const [consultationId, setConsultationId] = useState('');
  const [questionText, setQuestionText] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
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

  const fetchThread = useCallback(
    async (requestId: string) => {
      if (!session?.accessToken) return;
      setLoadingThreads((prev) => ({ ...prev, [requestId]: true }));
      try {
        const detail = await requestsApi.getById(session.accessToken, requestId);
        setThreadsById((prev) => ({ ...prev, [requestId]: detail.messages }));
        setRequests((prev) =>
          prev.map((r) => (r.id === detail.request.id ? { ...r, ...detail.request } : r))
        );
      } finally {
        setLoadingThreads((prev) => ({ ...prev, [requestId]: false }));
      }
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

  // Periodic synchronization while one or more question threads are expanded
  useEffect(() => {
    if (expandedIds.size === 0 || !session?.accessToken) return;
    const openIds = Array.from(expandedIds);
    const id = setInterval(() => {
      loadList().catch(() => {});
      for (const reqId of openIds) {
        fetchThread(reqId).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(id);
  }, [expandedIds, session?.accessToken, fetchThread, loadList]);

  const sortedRequests = useMemo(
    () => [...requests].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [requests]
  );

  function toggleQuestion(requestId: string) {
    const isCurrentlyOpen = expandedIds.has(requestId);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(requestId)) next.delete(requestId);
      else next.add(requestId);
      return next;
    });

    if (!isCurrentlyOpen) {
      fetchThread(requestId).catch((err) => {
        setNotice({
          kind: 'error',
          text: err instanceof ApiError ? err.message : 'Failed to load conversation history.',
        });
      });
    }
  }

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
      setThreadsById((prev) => ({ ...prev, [res.request.id]: res.messages }));
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(res.request.id);
        return next;
      });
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

  async function sendFollowUpReply(e: FormEvent, requestId: string) {
    e.preventDefault();
    if (!session?.accessToken) return;
    const text = (replyById[requestId] ?? '').trim();
    if (!text) {
      setNotice({ kind: 'validation', text: 'Write a message before sending.' });
      return;
    }

    setSendingById((prev) => ({ ...prev, [requestId]: true }));
    setNotice(null);
    try {
      const res = await requestsApi.sendMessage(session.accessToken, requestId, text);
      setThreadsById((prev) => ({
        ...prev,
        [requestId]: [...(prev[requestId] ?? []), res.message],
      }));
      setRequests((prev) =>
        prev.map((r) =>
          r.id === res.request.id ? { ...res.request, latest_message: res.message } : r
        )
      );
      setReplyById((prev) => ({ ...prev, [requestId]: '' }));
      setNotice({ kind: 'success', text: 'Message sent.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to send message.',
      });
    } finally {
      setSendingById((prev) => ({ ...prev, [requestId]: false }));
    }
  }

  function handleRefresh() {
    loadList().catch(() => {});
    for (const reqId of expandedIds) {
      fetchThread(reqId).catch(() => {});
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
          <div>
            <h2 style={{ marginBottom: '0.2rem' }}>My Questions</h2>
            <p className="hint">Select a question to view its conversation and doctor replies.</p>
          </div>
          <button type="button" className="link-btn" onClick={handleRefresh}>
            Refresh
          </button>
        </div>

        {loading && <Notice kind="loading">Loading your questions…</Notice>}

        {!loading && sortedRequests.length === 0 ? (
          <p className="empty">You have not submitted any questions yet.</p>
        ) : (
          <div className="accordion-list">
            {sortedRequests.map((r) => {
              const expanded = expandedIds.has(r.id);
              const threadMessages = threadsById[r.id] ?? [];
              const isLoadingThread = Boolean(loadingThreads[r.id]);
              const isSending = Boolean(sendingById[r.id]);
              const metaParts = [r.category, `Submitted ${fmtDateTime(r.created_at)}`];
              if (r.assignee) metaParts.push(`Assigned to ${r.assignee.full_name}`);

              return (
                <AccordionCard
                  key={r.id}
                  id={`question-${r.id}`}
                  title={r.subject}
                  meta={metaParts.join(' · ')}
                  badge={<StatusBadge status={r.status} />}
                  expanded={expanded}
                  onToggle={() => toggleQuestion(r.id)}
                >
                  {r.consultation && (
                    <p className="hint" style={{ marginBottom: '0.75rem' }}>
                      Related consultation: {fmtDate(r.consultation.consultation_date)}
                      {r.consultation.reason_for_visit
                        ? ` — ${r.consultation.reason_for_visit}`
                        : ''}
                    </p>
                  )}

                  {isLoadingThread && threadMessages.length === 0 ? (
                    <Notice kind="loading">Loading conversation…</Notice>
                  ) : threadMessages.length === 0 ? (
                    <p className="empty">No messages in this conversation yet.</p>
                  ) : (
                    <ul className="list" style={{ marginBottom: '1rem' }}>
                      {threadMessages.map((m) => {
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

                  <form onSubmit={(e) => sendFollowUpReply(e, r.id)} noValidate>
                    <div className="field">
                      <label htmlFor={`p-reply-${r.id}`}>Send a follow-up message</label>
                      <textarea
                        id={`p-reply-${r.id}`}
                        value={replyById[r.id] ?? ''}
                        onChange={(e) =>
                          setReplyById((prev) => ({ ...prev, [r.id]: e.target.value }))
                        }
                        placeholder="Write a follow-up message…"
                      />
                    </div>
                    <button className="btn" type="submit" disabled={isSending}>
                      {isSending ? 'Sending…' : 'Send message'}
                    </button>
                  </form>
                </AccordionCard>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
