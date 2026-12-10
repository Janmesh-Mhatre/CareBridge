import { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Table from '../../components/Table';
import Notice from '../../components/Notice';
import { doctor, owners, patientName, questions as seed } from '../../services/mockData';
import { ageLabel, fmtDate } from '../../services/format';
import type { Question, QuestionStatus } from '../../types';

const FILTERS: ['all' | QuestionStatus, string][] = [['all', 'All'], ['received', 'Received'], ['under_review', 'Under review'], ['answered', 'Answered']];

export default function Inbox() {
  const [items, setItems] = useState<Question[]>(seed);
  const [filter, setFilter] = useState<'all' | QuestionStatus>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'validation'; text: string } | null>(null);
  const rows = items.filter(q => filter === 'all' || q.status === filter);
  const open = items.find(q => q.id === openId);
  const patch = (p: Partial<Question>) => setItems(items.map(q => (q.id === openId ? { ...q, ...p } : q)));

  function send() {
    if (!reply.trim()) { setMsg({ kind: 'validation', text: 'Write a response before sending.' }); return; }
    patch({ status: 'answered', response: reply.trim(), respondedBy: doctor.name });
    setReply(''); setMsg({ kind: 'success', text: 'Response sent. The patient can now see it.' });
  }

  return (
    <>
      <PageHeader title="Communication Inbox" />
      <div className="tabs" role="tablist">
        {FILTERS.map(([k, l]) => <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <section className="section flush">
        <Table<Question> empty="No requests in this view." rows={rows} columns={[
          { label: 'Patient', render: q => <><strong>{patientName(q.patientRef)}</strong><div className="hint">{q.patientRef}</div></> },
          { label: 'Request', render: q => q.text },
          { label: 'Category', render: q => q.category },
          { label: 'Received', render: q => <>{fmtDate(q.received)}<div className="hint">{ageLabel(q.received)}</div></> },
          { label: 'Status', render: q => <StatusBadge status={q.status} /> },
          { label: 'Owner', render: q => q.owner },
          { label: 'Action', render: q => <button className="btn secondary" onClick={() => { setOpenId(q.id); setMsg(null); setReply(''); }}>{q.status === 'answered' ? 'View' : 'Respond'}</button> },
        ]} />
      </section>

      {open && (
        <section className="section" aria-label="Request detail">
          <div className="page-header tight">
            <div><h2>{patientName(open.patientRef)} ({open.patientRef})</h2><p className="hint">{open.category}, received {fmtDate(open.received)}</p></div>
            <button className="link-btn" onClick={() => setOpenId(null)}>Close</button>
          </div>
          <blockquote className="quote">{open.text}</blockquote>
          {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
          <div className="grid-2">
            <div className="field"><label htmlFor="q-status">Status</label>
              <select id="q-status" value={open.status} onChange={e => patch({ status: e.target.value as QuestionStatus })}>
                <option value="received">Received</option><option value="under_review">Under review</option><option value="answered">Answered</option>
              </select></div>
            <div className="field"><label htmlFor="q-owner">Owner</label>
              <select id="q-owner" value={open.owner} onChange={e => patch({ owner: e.target.value })}>
                {owners.map(o => <option key={o}>{o}</option>)}
              </select></div>
          </div>
          {open.response ? (
            <div className="reply"><p className="hint">Response from {open.respondedBy}</p><p>{open.response}</p></div>
          ) : (
            <>
              <div className="field"><label htmlFor="q-reply">Response to patient</label><textarea id="q-reply" value={reply} onChange={e => setReply(e.target.value)} /></div>
              <button className="btn" onClick={send}>Send response</button>
            </>
          )}
        </section>
      )}
    </>
  );
}
