import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Notice from '../components/Notice';
import type { Role } from '../types';

export default function Login() {
  const [role, setRole] = useState<Role>('patient');
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);
  const { signIn } = useAuth();
  const nav = useNavigate();
  const idLabel = role === 'patient' ? 'Patient ID' : 'Doctor ID';

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!id.trim() || !pw) { setError(`Enter your ${idLabel} and password.`); return; }
    // UI only: the backend will verify credentials and the real role.
    signIn({ role, userId: id.trim() });
    nav(role === 'doctor' ? '/doctor' : '/patient');
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="wordmark">CareBridge</div>
        <h1>Sign in</h1>
        <fieldset className="segmented">
          <legend className="sr-only">Sign in as</legend>
          {(['patient', 'doctor'] as Role[]).map(r => (
            <label key={r}>
              <input className="sr-only" type="radio" name="role" checked={role === r} onChange={() => { setRole(r); setError(''); }} />
              <span>{r === 'patient' ? 'Patient' : 'Doctor'}</span>
            </label>
          ))}
        </fieldset>
        {error && <Notice kind="validation">{error}</Notice>}
        <div className="field">
          <label htmlFor="uid">{idLabel}</label>
          <input id="uid" value={id} onChange={e => setId(e.target.value)} placeholder={role === 'patient' ? 'e.g. P-1042' : 'e.g. D-2001'} autoComplete="username" />
        </div>
        <div className="field">
          <label htmlFor="pw">Password</label>
          <input id="pw" type="password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="current-password" />
        </div>
        <button className="btn block" type="submit">Sign in</button>
        <button type="button" className="link-btn" onClick={() => setForgot(true)}>Forgot password?</button>
        {forgot && <p className="hint">Contact your clinic to reset your password.</p>}
        <p className="hint secure">Your access is checked against your clinic account after you sign in.</p>
      </form>
    </div>
  );
}
