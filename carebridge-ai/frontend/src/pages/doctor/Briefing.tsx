import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import { DEMO_TODAY, followUps, patientName, questions, summaries } from '../../services/mockData';
import { daysSince, fmtDate } from '../../services/format';

export default function Briefing() {
  const approvals = summaries.filter(s => s.status === 'awaiting_approval' || s.status === 'draft');
  const open = questions.filter(q => q.status !== 'answered');
  const overdue = followUps.filter(f => f.status === 'overdue');
  const upcoming = followUps.filter(f => f.status !== 'resolved' && f.status !== 'overdue' && daysSince(f.due) >= -5);
  return (
    <>
      <PageHeader title="Daily Briefing" meta={`${fmtDate(DEMO_TODAY)}. AI-assisted summary of outstanding work; check details before acting.`} />
      <section className="section briefing">
        <h2>Approvals</h2>
        <p>{approvals.length} summaries need your review: {approvals.map(s => patientName(s.patientRef)).join(', ')}. <Link to="/doctor/summaries">Review</Link></p>
        <h2>Patient questions</h2>
        <p>{open.length} open. Oldest has waited {Math.max(...open.map(q => daysSince(q.received)))} days. <Link to="/doctor/inbox">Open inbox</Link></p>
        <h2>Follow-ups</h2>
        <p>{overdue.length} overdue: {overdue.map(f => `${f.action} (${patientName(f.patientRef)})`).join('; ')}.</p>
        <p>{upcoming.length} due in the next 5 days. <Link to="/doctor/follow-ups">View follow-ups</Link></p>
      </section>
    </>
  );
}
