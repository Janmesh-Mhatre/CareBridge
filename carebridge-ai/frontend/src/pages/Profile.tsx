import { useEffect, useState, type FormEvent } from 'react';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import { useAuth } from '../context/AuthContext';
import { ApiError, profileApi, type ProfileRecord } from '../services/api';
import { fmtDate } from '../services/format';

export default function Profile() {
  const { session, updateFullName } = useAuth();
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'validation' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!session?.accessToken) return;
    let cancelled = false;
    setLoading(true);

    profileApi
      .getMe(session.accessToken)
      .then((res) => {
        if (cancelled) return;
        setProfile(res.profile);
        setFullName(res.profile.full_name);
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({
            kind: 'error',
            text: err instanceof ApiError ? err.message : 'Failed to load profile.',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [session?.accessToken]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!session?.accessToken) return;
    if (fullName.trim().length < 2) {
      setNotice({ kind: 'validation', text: 'Full name must be at least 2 characters.' });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const res = await profileApi.updateMe(session.accessToken, fullName.trim());
      setProfile(res.profile);
      setFullName(res.profile.full_name);
      updateFullName(res.profile.full_name);
      setNotice({ kind: 'success', text: 'Profile updated.' });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update profile.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Profile" meta="Your CareBridge account details" />
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      {loading && <Notice kind="loading">Loading profile…</Notice>}

      {profile && (
        <section className="section">
          <form onSubmit={save} noValidate>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="p-cbid">CareBridge ID</label>
                <input id="p-cbid" value={profile.carebridge_id} disabled />
              </div>
              <div className="field">
                <label htmlFor="p-role">Role</label>
                <input
                  id="p-role"
                  value={profile.role === 'doctor' ? 'Doctor' : 'Patient'}
                  disabled
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="p-name">Full name</label>
              <input
                id="p-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <p className="hint" style={{ marginBottom: '1rem' }}>
              Account created {fmtDate(profile.created_at)}
            </p>

            <button className="btn" type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
