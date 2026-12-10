import { Link } from 'react-router-dom';
export default function NotFound() {
  return <div className="center-page"><h1>Page not found</h1><p className="hint">Check the address or go back to sign in.</p><Link to="/">Go to sign in</Link></div>;
}
