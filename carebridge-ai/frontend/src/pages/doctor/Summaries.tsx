import { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import StatusBadge from '../../components/StatusBadge';
import AiDraft from '../../components/AiDraft';
import Notice from '../../components/Notice';
import { doctor, summaries as seed, patientName, DEMO_TODAY } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import type { Summary } from '../../types';

export default function Summaries() {
  const [items, setItems] = useState<Summary[]>(seed);
  const [tab, setTab] = useState<'review' | 'published'>('review');
  const [selId, setSelId] = useState<string>(seed[0].id);
  const [msg, setMsg] = useState('');
  const visible = items.filter(s => (tab === 'review' ? s.status !== 'published' : s.status === 'published'));
  const sel = items.find(s => s.id === selId && visible.includes(s)) ?? visible[0];
  const patch = (p: Partial<Summary>) => setItems(items.map(s => (s.id === sel!.id ? { ...s, ...p } : s)));
  const editable = sel && (sel.status === 'draft' || sel.status === 'awaiting_approval');

  return (
    <>
      <PageHeader title="AI Summaries" />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'review'} onClick={() => { setTab('review'); setMsg(''); }}>Needs review ({items.filter(s => s.status !== 'published').length})</button>
        <button role="tab" aria-selected={tab === 'published'} onClick={() => { setTab('published'); setMsg(''); }}>Published</button>
      </div>
      <div className="split">
        <ul className="pick-list">
          {visible.length === 0 && <li className="empty">No summaries waiting for review.</li>}
          {visible.map(s => (
            <li key={s.id}>
              <button aria-current={s.id === sel?.id} onClick={() => { setSelId(s.id); setMsg(''); }}>
                <strong>{patientName(s.patientRef)}</strong>
                <span className="hint">{s.patientRef}, {fmtDate(s.date)}</span>
                <StatusBadge status={s.status} />
              </button>
            </li>
          ))}
        </ul>
        {sel && (
          <section className="section">
            <div className="page-header tight">
              <div><h2>{patientName(sel.patientRef)}, consultation {fmtDate(sel.date)}</h2></div>
              <StatusBadge status={sel.status} />
            </div>
            {msg && <Notice kind="success">{msg}</Notice>}
            <AiDraft approved={!editable}>
              <div className="field"><label htmlFor="s-clin">Structured consultation summary</label>
                <textarea id="s-clin" value={sel.clinicalSummary} disabled={!editable} onChange={e => patch({ clinicalSummary: e.target.value })} /></div>
              <div className="field"><label htmlFor="s-pat">Patient-facing explanation</label>
                <textarea id="s-pat" value={sel.patientExplanation} disabled={!editable} onChange={e => patch({ patientExplanation: e.target.value })} /></div>
              <div className="field"><label htmlFor="s-check">Follow-up checklist, one item per line</label>
                <textarea id="s-check" value={sel.checklist.join('\n')} disabled={!editable} onChange={e => patch({ checklist: e.target.value.split('\n') })} /></div>
            </AiDraft>
            {sel.approvedBy && <p className="hint">Approved by {sel.approvedBy} on {fmtDate(sel.approvedOn!)}</p>}
            <div className="row">
              {editable && <>
                <button className="btn secondary" onClick={() => { patch({ status: 'awaiting_approval' }); setMsg('Changes saved.'); }}>Save changes</button>
                <button className="btn" onClick={() => { patch({ status: 'approved', approvedBy: doctor.name, approvedOn: DEMO_TODAY }); setMsg('Approved. Publish to share it with the patient.'); }}>Approve</button>
              </>}
              {sel.status === 'approved' && <>
                <button className="btn secondary" onClick={() => { patch({ status: 'awaiting_approval', approvedBy: undefined, approvedOn: undefined }); setMsg('Reopened for editing.'); }}>Reopen for editing</button>
                <button className="btn" onClick={() => { patch({ status: 'published' }); setMsg('Published to the patient portal.'); }}>Publish to patient</button>
              </>}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
