import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Notice from '../../components/Notice';
import { DEMO_TODAY, patients } from '../../services/mockData';

type Phase = 'idle' | 'saved' | 'generating' | 'generated' | 'invalid' | 'failed';

export default function Consultations() {
  const [form, setForm] = useState({ patient: '', date: DEMO_TODAY, concern: '', observations: '', assessment: '', nextSteps: '' });
  const [phase, setPhase] = useState<Phase>('idle');
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const valid = form.patient && form.observations.trim() && form.nextSteps.trim();

  function generate() {
    if (!valid) { setPhase('invalid'); return; }
    setPhase('generating');
    setTimeout(() => setPhase('generated'), 1200); // UI placeholder for the AI request
  }

  return (
    <>
      <PageHeader title="Consultation workspace" meta="Notes here are entered by you. The AI draft is created separately and needs your approval." />
      {phase === 'invalid' && <Notice kind="validation">Select a patient and fill in key observations and next steps before generating a summary.</Notice>}
      {phase === 'saved' && <Notice kind="success">Notes saved.</Notice>}
      {phase === 'generating' && <Notice kind="loading">Generating AI summary draft…</Notice>}
      {phase === 'generated' && <Notice kind="success">Draft created and awaiting your approval. <Link to="/doctor/summaries">Review in AI Summaries</Link></Notice>}
      {phase === 'failed' && <Notice kind="error">The summary service did not respond. Your notes are saved; try again.</Notice>}

      <section className="section">
        <p className="source-tag">Clinician-entered</p>
        <div className="grid-2">
          <div className="field">
            <label htmlFor="c-patient">Patient</label>
            <select id="c-patient" value={form.patient} onChange={set('patient')}>
              <option value="">Select patient</option>
              {patients.map(p => <option key={p.ref} value={p.ref}>{p.name} ({p.ref})</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="c-date">Consultation date</label>
            <input id="c-date" type="date" value={form.date} onChange={set('date')} />
          </div>
        </div>
        <div className="field"><label htmlFor="c-concern">Reason for visit</label><input id="c-concern" value={form.concern} onChange={set('concern')} /></div>
        <div className="field"><label htmlFor="c-obs">Key observations</label><textarea id="c-obs" value={form.observations} onChange={set('observations')} /></div>
        <div className="field"><label htmlFor="c-assess">Assessment notes</label><textarea id="c-assess" value={form.assessment} onChange={set('assessment')} /></div>
        <div className="field"><label htmlFor="c-next">Proposed next steps and instructions</label><textarea id="c-next" value={form.nextSteps} onChange={set('nextSteps')} /></div>
        <div className="row">
          <button className="btn secondary" onClick={() => setPhase('saved')}>Save notes</button>
          <button className="btn" onClick={generate} disabled={phase === 'generating'}>Generate AI summary draft</button>
        </div>
      </section>
    </>
  );
}
