import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NAV = [
  ['Dashboard', '/doctor'],
  ['Patients', '/doctor/patients'],
  ['Consultations', '/doctor/consultations'],
  ['AI Summaries', '/doctor/summaries'],
  ['Communication Inbox', '/doctor/inbox'],
  ['Follow-ups', '/doctor/follow-ups'],
  ['Profile', '/doctor/profile'],
];

export default function DoctorLayout() {
  const { session, signOut } = useAuth();
  const nav = useNavigate();

  async function handleSignOut() {
    await signOut();
    nav('/');
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="wordmark">CareBridge</div>
        <nav className="nav" aria-label="Doctor workspace">
          {NAV.map(([label, to]) => (
            <NavLink key={to} to={to} end={to === '/doctor'}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          <strong>{session?.fullName}</strong>
          <span className="hint">{session?.carebridgeId}</span>
          <button className="link-btn" onClick={handleSignOut}>Sign out</button>
        </div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  );
}
