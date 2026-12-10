import { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import Table from '../../components/Table';
import Notice from '../../components/Notice';
import { followUps as seed, owners, patients, patientName } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import type { FollowUp, FollowUpStatus } from '../../types';

const STATUSES: [FollowUpStatus, string][] = [['pending', 'Pending'], ['in_progress', 'In progress'], ['overdue', 'Overdue'], ['resolved', 'Resolved']];
const blank = { action: '', patientRef: '', owner: owners[0], due: '' };

export default function DoctorFollowUps() {
  const [items, setItems] = useState<FollowUp[]>(seed);
  const [draft, setDraft] = useState(blank);
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'validation'; text: string } | null>(null);
  const update = (id: string, p: Partial<FollowUp>) => setItems(items.map(f => (f.id === id ? { ...f, ...p } : f)));

  function create() {
    if (!draft.action.trim() || !draft.patientRef || !draft.due) { setMsg({ kind: 'validation', text: 'Fill in the action, patient and due date.' }); return; }
    setItems([{ ...draft, id: `F-${50 + items.length}`, status: 'pending', patientFacing: false }, ...items]);
    setDraft(blank); setShowForm(false); setMsg({ kind: 'success', text: 'Follow-up created.' });
  }

  return (
    <>
      <PageHeader title="Follow-ups" actions={<button className="btn" onClick={() => { setShowForm(!showForm); setMsg(null); }}>{showForm ? 'Cancel' : 'New follow-up'}</button>} />
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {showForm && (
        <section className="section">
          <h2>New follow-up</h2>
          <div className="grid-2">
            <div className="field"><label htmlFor="f-action">Action</label><input id="f-action" value={draft.action} onChange={e => setDraft({ ...draft, action: e.target.value })} placeholder="e.g. Review blood test report" /></div>
            <div className="field"><label htmlFor="f-patient">Patient</label>
              <select id="f-patient" value={draft.patientRef} onChange={e => setDraft({ ...draft, patientRef: e.target.value })}>
                <option value="">Select patient</option>{patients.map(p => <option key={p.ref} value={p.ref}>{p.name} ({p.ref})</option>)}
              </select></div>
            <div className="field"><label htmlFor="f-owner">Owner</label>
              <select id="f-owner" value={draft.owner} onChange={e => setDraft({ ...draft, owner: e.target.value })}>{owners.map(o => <option key={o}>{o}</option>)}</select></div>
            <div className="field"><label htmlFor="f-due">Due date</label><input id="f-due" type="date" value={draft.due} onChange={e => setDraft({ ...draft, due: e.target.value })} /></div>
          </div>
          <button className="btn" onClick={create}>Create follow-up</button>
        </section>
      )}
      <section className="section flush">
        <Table<FollowUp> empty="No follow-up actions." rows={items} columns={[
          { label: 'Action', render: f => <><strong>{f.action}</strong>{f.patientFacing && <div className="hint">Visible to patient</div>}</> },
          { label: 'Patient', render: f => <>{patientName(f.patientRef)}<div className="hint">{f.patientRef}</div></> },
          { label: 'Owner', render: f => (
            <select aria-label="Owner" value={f.owner} onChange={e => update(f.id, { owner: e.target.value })}>{owners.map(o => <option key={o}>{o}</option>)}</select>) },
          { label: 'Due', render: f => fmtDate(f.due) },
          { label: 'Status', render: f => <StatusBadge status={f.status} /> },
          { label: 'Update', render: f => (
            <select aria-label="Update status" value={f.status} onChange={e => update(f.id, { status: e.target.value as FollowUpStatus })}>
              {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>) },
        ]} />
      </section>
    </>
  );
}
