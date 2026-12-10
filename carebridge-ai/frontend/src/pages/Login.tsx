import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Notice from '../components/Notice';
import { ApiError } from '../services/api';
import type { Role } from '../types';

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<Role>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgot, setForgot] = useState(false);
  const { session, signIn, register } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (session) {
      nav(session.role === 'doctor' ? '/doctor' : '/patient', { replace: true });
    }
  }, [session, nav]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!email.trim() || !pw || (mode === 'register' && !fullName.trim())) {
      setError(
        mode === 'register'
          ? 'Enter your full name, email, and password (min 8 characters).'
          : 'Enter your email and password.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const authenticated =
        mode === 'register'
          ? await register(email.trim(), pw, fullName.trim())
          : await signIn(email.trim(), pw);

      nav(authenticated.role === 'doctor' ? '/doctor' : '/patient');
    } catch (err) {
      if (err instanceof ApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="wordmark">CareBridge</div>
        <h1>{mode === 'login' ? 'Sign in' : 'Create patient account'}</h1>

        {mode === 'login' && (
          <fieldset className="segmented">
            <legend className="sr-only">Sign in as</legend>
            {(['patient', 'doctor'] as Role[]).map((r) => (
              <label key={r}>
                <input
                  className="sr-only"
                  type="radio"
                  name="role"
                  checked={role === r}
                  onChange={() => {
                    setRole(r);
                    setError('');
                  }}
                />
                <span>{r === 'patient' ? 'Patient' : 'Doctor'}</span>
              </label>
            ))}
          </fieldset>
        )}

        {error && <Notice kind="validation">{error}</Notice>}

        {mode === 'register' && (
          <div className="field">
            <label htmlFor="fullname">Full name</label>
            <input
              id="fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Alex Rivera"
              autoComplete="name"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={role === 'patient' ? 'patient@example.com' : 'doctor@example.com'}
            autoComplete="email"
          />
        </div>

        <div className="field">
          <label htmlFor="pw">Password</label>
          <input
            id="pw"
            type="password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </div>

        <button className="btn block" type="submit" disabled={submitting}>
          {submitting
            ? 'Please wait…'
            : mode === 'login'
              ? 'Sign in'
              : 'Create account'}
        </button>

        {mode === 'login' ? (
          <>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setMode('register');
                setRole('patient');
                setError('');
              }}
            >
              New patient? Create an account
            </button>
            <button type="button" className="link-btn" onClick={() => setForgot(true)}>
              Forgot password?
            </button>
            {forgot && <p className="hint">Contact your clinic to reset your password.</p>}
          </>
        ) : (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Already have an account? Sign in
          </button>
        )}

        <p className="hint secure">Your access is checked against your clinic account after you sign in.</p>
      </form>
    </div>
  );
}
