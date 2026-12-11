import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Table from '../../components/Table';
import Notice from '../../components/Notice';
import { useAuth } from '../../context/AuthContext';
import { ApiError, doctorApi, type DoctorPatientLink } from '../../services/api';
import { fmtDate } from '../../services/format';

export default function Patients() {
  const { session } = useAuth();
  const [patients, setPatients] = useState<DoctorPatientLink[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    doctorApi
      .getPatients(session.accessToken, search)
      .then((res) => {
        if (!cancelled) setPatients(res.patients);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Failed to load patients.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken, search]);

  return (
    <>
      <PageHeader title="Patients" meta="Patients assigned to your care" />
      {error && <Notice kind="error">{error}</Notice>}

      <section className="section">
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="patient-search">Search patients</label>
          <input
            id="patient-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by patient name or CareBridge ID (e.g. CB-PAT-2001)"
          />
        </div>
      </section>

      {loading && <Notice kind="loading">Loading assigned patients…</Notice>}

      <section className="section flush">
        <Table<DoctorPatientLink & { id: string }>
          empty={search ? 'No matching patients found.' : 'No patients assigned to you.'}
          rows={patients.map((p) => ({ ...p, id: p.relationship_id }))}
          columns={[
            {
              label: 'Patient',
              render: (row) => (
                <>
                  <strong>{row.patient.full_name}</strong>
                  <div className="hint">{row.patient.carebridge_id}</div>
                </>
              ),
            },
            {
              label: 'Relationship',
              render: (row) => row.relationship_status,
            },
            {
              label: 'Linked on',
              render: (row) => fmtDate(row.linked_at),
            },
            {
              label: 'Actions',
              render: (row) => (
                <div className="row">
                  <Link className="btn secondary" to={`/doctor/patients/${row.patient.id}`}>
                    View profile
                  </Link>
                  <Link to={`/doctor/consultations?patientId=${row.patient.id}`}>
                    New consultation
                  </Link>
                </div>
              ),
            },
          ]}
        />
      </section>
    </>
  );
}
