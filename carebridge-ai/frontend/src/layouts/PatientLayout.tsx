import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV = [
  ['Dashboard', '/patient'],
  ['My Consultations', '/patient/consultation'],
  ['Follow-ups', '/patient/follow-ups'],
  ['Ask the Doctor', '/patient/messages'],
  ['Profile', '/patient/profile'],
];

export default function PatientLayout() {
  const { session, signOut } = useAuth();
  const nav = useNavigate();

  async function handleSignOut() {
    await signOut();
    nav('/');
  }

  return (
    <div className="p-shell">
      <header className="p-top">
        <div className="p-top-inner">
          <div className="row">
            <div className="wordmark">CareBridge</div>
            {session && <span className="hint">{session.fullName} ({session.carebridgeId})</span>}
          </div>
          <button className="link-btn" onClick={handleSignOut}>Sign out</button>
        </div>
        <nav className="p-nav" aria-label="Patient portal">
          {NAV.map(([label, to]) => (
            <NavLink key={to} to={to} end={to === '/patient'}>
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="p-main"><Outlet /></main>
      <footer className="p-footer">
        CareBridge messages are not an emergency service and may not be monitored at all times.
        In an emergency, call 112 or go to the nearest hospital.
      </footer>
    </div>
  );
}
