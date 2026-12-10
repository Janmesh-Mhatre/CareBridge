import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Table from '../../components/Table';
import { patients, questions } from '../../services/mockData';
import { fmtDate } from '../../services/format';
import type { Patient } from '../../types';

export default function Patients() {
  return (
    <>
      <PageHeader title="Patients" meta="Patients you are authorised to view" />
      <section className="section flush">
        <Table<Patient> empty="No patients assigned to you." rows={patients} columns={[
          { label: 'Patient', render: p => <><strong>{p.name}</strong><div className="hint">{p.ref}</div></> },
          { label: 'Last consultation', render: p => fmtDate(p.lastConsultation) },
          { label: 'Open questions', render: p => questions.filter(q => q.patientRef === p.ref && q.status !== 'answered').length },
          { label: 'Next follow-up', render: p => p.nextFollowUp ? fmtDate(p.nextFollowUp) : 'None' },
          { label: 'Actions', render: () => <Link to="/doctor/consultations">Add consultation note</Link> },
        ]} />
      </section>
    </>
  );
}
