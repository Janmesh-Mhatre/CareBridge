import { DEMO_PATIENT_REF, doctor, instructions } from '../../services/mockData';
import { fmtDate } from '../../services/format';

export default function CareInstructions() {
  const mine = instructions.filter(i => i.patientRef === DEMO_PATIENT_REF);
  return (
    <>
      <div className="page-header"><div><h1>Care Instructions</h1>
        {mine[0] && <p className="hint">From {doctor.name}, approved {fmtDate(mine[0].approvedOn)}</p>}</div></div>
      <section className="section">
        {mine.length === 0 ? <p className="empty">You have no care instructions right now.</p> : (
          <ul className="list">
            {mine.map(i => (
              <li className="item" key={i.id}><p>{i.text}</p>{i.date && <span className="date">{i.date}</span>}</li>
            ))}
          </ul>
        )}
      </section>
      <p className="hint">If something here is unclear, ask your doctor in Messages.</p>
    </>
  );
}
