import { useState } from 'react';
import StatusBadge from '../../components/StatusBadge';
import Notice from '../../components/Notice';
import { DEMO_PATIENT_REF, DEMO_TODAY, questions } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import type { Question } from '../../types';

export default function Messages() {
  const [items, setItems] = useState<Question[]>(questions.filter(q => q.patientRef === DEMO_PATIENT_REF));
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'validation'; text: string } | null>(null);

  function submit() {
    if (!text.trim()) { setMsg({ kind: 'validation', text: 'Write your question before sending.' }); return; }
    setItems([{ id: `Q-${90 + items.length}`, patientRef: DEMO_PATIENT_REF, text: text.trim(), category: 'General', received: DEMO_TODAY, status: 'received', owner: '' }, ...items]);
    setText(''); setMsg({ kind: 'success', text: 'Question received. You will see the reply here.' });
  }

  return (
    <>
      <div className="page-header"><h1>Messages</h1></div>
      <section className="section">
        <h2>Ask the doctor</h2>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <div className="field"><label htmlFor="m-text">Your question</label><textarea id="m-text" value={text} onChange={e => setText(e.target.value)} /></div>
        <p className="hint">Not for emergencies. In an emergency, call 112.</p>
        <button className="btn" onClick={submit}>Send question</button>
      </section>
      <section className="section">
        <h2>Your questions</h2>
        {items.length === 0 ? <p className="empty">You have not asked any questions yet.</p> : (
          <ul className="list">
            {items.map(q => (
              <li className="thread" key={q.id}>
                <div className="item bare"><span className="hint">Sent {fmtDate(q.received)}</span><StatusBadge status={q.status} /></div>
                <p>{q.text}</p>
                {q.response && <div className="reply"><p className="hint">{q.respondedBy} replied</p><p>{q.response}</p></div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
