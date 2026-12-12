import { useCallback, useEffect, useState, type FormEvent } from 'react';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Table from '../../components/Table';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import {
  ApiError,
  requestsApi,
  type AssignableStaffMember,
  type PatientRequestRecord,
  type RequestMessageRecord,
  type RequestStatus,
} from '../../services/api';
import { elapsedLabel, fmtDate, fmtDateTime } from '../../services/format';

const FILTERS: Array<['all' | RequestStatus, string]> = [
  ['all', 'All'],
  ['new', 'New'],
  ['in_progress', 'In Progress'],
  ['answered', 'Answered'],
  ['resolved', 'Resolved'],
];

const STATUS_OPTIONS: Array<[RequestStatus, string]> = [
  ['new', 'New'],
  ['in_progress', 'In Progress'],
  ['answered', 'Answered'],
  ['resolved', 'Resolved'],
];

export default function Inbox() {
  const { session } = useAuth();
  const [items, setItems] = useState<PatientRequestRecord[]>([]);
  const [staff, setStaff] = useState<AssignableStaffMember[]>([]);
  const [filter, setFilter] = useState<'all' | RequestStatus>('all');
  const [search, setSearch] = useState('');

  const [openRequest, setOpenRequest] = useState<PatientRequestRecord | null>(null);
  const [messages, setMessages] = useState<RequestMessageRecord[]>([]);
  const [reply, setReply] = useState('');

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'validation' | 'error'; text: string } | null>(null);

  const loadInbox = useCallback(async () => {
    if (!session?.accessToken) return;
    const res = await requestsApi.listDoctorInbox(
      session.accessToken,
      filter === 'all' ? undefined : filter,
      search
    );
    setItems(res.requests);
    setStaff(res.assignable_staff);
  }, [session?.accessToken, filter, search]);

  const openThread = useCallback(
    async (requestId: string) => {
      if (!session?.accessToken) return;
      setMsg(null);
      const detail = await requestsApi.getById(session.accessToken, requestId);
      setOpenRequest(detail.request);
      setMessages(detail.messages);
    },
    [session?.accessToken]
  );

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    loadInbox()
      .catch((err) => {
        if (!cancelled) {
          setMsg({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load communication inbox.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken, loadInbox]);

  // Periodic synchronization while a conversation is open
  useEffect(() => {
    if (!openRequest || !session?.accessToken) return;
    const id = setInterval(() => {
      openThread(openRequest.id).catch(() => {});
      loadInbox().catch(() => {});
    }, 15000);
    return () => clearInterval(id);
  }, [openRequest?.id, session?.accessToken, openThread, loadInbox]);

  async function sendResponse(e: FormEvent) {
    e.preventDefault();
    if (!session?.accessToken || !openRequest) return;
    if (!reply.trim()) {
      setMsg({ kind: 'validation', text: 'Write a response before sending.' });
      return;
    }

    setSending(true);
    setMsg(null);
    try {
      const res = await requestsApi.sendMessage(session.accessToken, openRequest.id, reply.trim());
      setMessages((prev) => [...prev, res.message]);
      setOpenRequest(res.request);
      setItems((prev) =>
        prev.map((r) =>
          r.id === res.request.id ? { ...res.request, latest_message: res.message } : r
        )
      );
      setReply('');
      setMsg({ kind: 'success', text: 'Response sent. The patient can now see it.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to send response.',
      });
    } finally {
      setSending(false);
    }
  }

  async function handleStatusChange(nextStatus: RequestStatus) {
    if (!session?.accessToken || !openRequest) return;
    setMsg(null);
    try {
      const { request } = await requestsApi.updateStatus(
        session.accessToken,
        openRequest.id,
        nextStatus
      );
      setOpenRequest(request);
      setItems((prev) =>
        prev.map((r) => (r.id === request.id ? { ...request, latest_message: r.latest_message } : r))
      );
      setMsg({ kind: 'success', text: `Status updated to ${nextStatus.replace('_', ' ')}.` });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update status.',
      });
    }
  }

  async function handleAssignChange(assignedTo: string) {
    if (!session?.accessToken || !openRequest) return;
    setMsg(null);
    try {
      const { request } = await requestsApi.assign(
        session.accessToken,
        openRequest.id,
        assignedTo || null
      );
      setOpenRequest(request);
      setItems((prev) =>
        prev.map((r) => (r.id === request.id ? { ...request, latest_message: r.latest_message } : r))
      );
      setMsg({ kind: 'success', text: 'Request assignment updated.' });
    } catch (err) {
      setMsg({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to assign request.',
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Patient Communication Inbox"
        meta="Review and respond to patient questions and clarification requests."
        actions={
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              loadInbox().catch(() => {});
              if (openRequest) openThread(openRequest.id).catch(() => {});
            }}
          >
            Refresh
          </button>
        }
      />

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      <div className="tabs" role="tablist">
        {FILTERS.map(([k, l]) => (
          <button
            key={k}
            role="tab"
            aria-selected={filter === k}
            onClick={() => setFilter(k)}
          >
            {l}
          </button>
        ))}
      </div>

      <section className="section">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="inbox-search">Search requests</label>
          <input
            id="inbox-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient name, CareBridge ID, or subject"
          />
        </div>
      </section>

      {loading && <Notice kind="loading">Loading patient requests…</Notice>}

      <section className="section flush">
        <Table<PatientRequestRecord>
          empty="No requests in this view."
          rows={items}
          columns={[
            {
              label: 'Patient',
              render: (q) => (
                <>
                  <strong>{q.patient?.full_name ?? 'Patient'}</strong>
                  <div className="hint">{q.patient?.carebridge_id ?? ''}</div>
                </>
              ),
            },
            {
              label: 'Subject & preview',
              render: (q) => (
                <>
                  <strong>{q.subject}</strong>
                  {q.latest_message && (
                    <div className="hint">
                      {q.latest_message.message.slice(0, 80)}
                      {q.latest_message.message.length > 80 ? '…' : ''}
                    </div>
                  )}
                </>
              ),
            },
            { label: 'Category', render: (q) => q.category },
            {
              label: 'Submitted',
              render: (q) => (
                <>
                  {fmtDateTime(q.created_at)}
                  <div className="hint">{elapsedLabel(q.created_at)}</div>
                </>
              ),
            },
            { label: 'Status', render: (q) => <StatusBadge status={q.status} /> },
            {
              label: 'Owner',
              render: (q) => q.assignee?.full_name ?? 'Unassigned',
            },
            {
              label: 'Action',
              render: (q) => (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setReply('');
                    openThread(q.id);
                  }}
                >
                  {q.status === 'answered' || q.status === 'resolved' ? 'View' : 'Respond'}
                </button>
              ),
            },
          ]}
        />
      </section>

      {openRequest && (
        <section className="section" aria-label="Request conversation">
          <div className="page-header tight">
            <div>
              <h2>
                {openRequest.subject} — {openRequest.patient?.full_name} (
                {openRequest.patient?.carebridge_id})
              </h2>
              <p className="hint">
                {openRequest.category} · Submitted {fmtDateTime(openRequest.created_at)}
                {openRequest.consultation
                  ? ` · Linked consultation: ${fmtDate(openRequest.consultation.consultation_date)} (${openRequest.consultation.reason_for_visit || 'Consultation'})`
                  : ''}
              </p>
            </div>
            <div className="row">
              <StatusBadge status={openRequest.status} />
              {openRequest.status !== 'resolved' && (
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => handleStatusChange('resolved')}
                >
                  Mark resolved
                </button>
              )}
              <button type="button" className="link-btn" onClick={() => setOpenRequest(null)}>
                Close
              </button>
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label htmlFor="q-status">Status</label>
              <select
                id="q-status"
                value={openRequest.status}
                onChange={(e) => handleStatusChange(e.target.value as RequestStatus)}
              >
                {STATUS_OPTIONS.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="q-owner">Assigned owner</label>
              <select
                id="q-owner"
                value={openRequest.assigned_to ?? ''}
                onChange={(e) => handleAssignChange(e.target.value)}
              >
                <option value="">Unassigned</option>
                {staff.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.full_name} ({doc.carebridge_id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            {messages.length === 0 ? (
              <p className="empty">No messages in this conversation.</p>
            ) : (
              <ul className="list">
                {messages.map((m) => {
                  const isDoctor = m.sender?.role === 'doctor';
                  return (
                    <li className="thread" key={m.id}>
                      <div className="item bare">
                        <strong>
                          {m.sender?.full_name ?? 'User'} ({m.sender?.carebridge_id ?? ''}) ·{' '}
                          {isDoctor ? 'Doctor' : 'Patient'}
                        </strong>
                        <span className="hint">{fmtDateTime(m.created_at)}</span>
                      </div>
                      <p className={isDoctor ? 'reply' : undefined}>{m.message}</p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <form onSubmit={sendResponse} noValidate>
            <div className="field">
              <label htmlFor="q-reply">Response to patient</label>
              <textarea
                id="q-reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a clear, helpful response for the patient…"
              />
            </div>
            <button className="btn" type="submit" disabled={sending}>
              {sending ? 'Sending…' : 'Send response'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
