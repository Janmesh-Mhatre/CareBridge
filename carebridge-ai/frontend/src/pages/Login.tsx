import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Notice from '../components/Notice';
import { ApiError } from '../services/api';

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [carebridgeId, setCarebridgeId] = useState('');
  const [fullName, setFullName] = useState('');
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

    if (mode === 'login') {
      if (!carebridgeId.trim() || !pw) {
        setError('Enter your CareBridge ID and password.');
        return;
      }
    } else if (!fullName.trim() || !pw) {
      setError('Enter your full name and password (min 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const authenticated =
        mode === 'register'
          ? await register(fullName.trim(), pw)
          : await signIn(carebridgeId.trim().toUpperCase(), pw);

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

        {error && <Notice kind="validation">{error}</Notice>}

        {mode === 'login' ? (
          <div className="field">
            <label htmlFor="cbid">CareBridge ID</label>
            <input
              id="cbid"
              value={carebridgeId}
              onChange={(e) => setCarebridgeId(e.target.value)}
              placeholder="e.g. CB-DOC-1001 or CB-PAT-2001"
              autoComplete="username"
            />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="fullname">Full name</label>
            <input
              id="fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Rahul Verma"
              autoComplete="name"
            />
          </div>
        )}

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
              ? 'Login'
              : 'Create account'}
        </button>

        {mode === 'login' ? (
          <>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                setMode('register');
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
            Already have a CareBridge ID? Login
          </button>
        )}

        <p className="hint secure">Your access is checked against your clinic account after you sign in.</p>
      </form>
    </div>
  );
}
