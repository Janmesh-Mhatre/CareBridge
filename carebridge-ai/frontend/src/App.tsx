import { Route, Routes } from 'react-router-dom';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Profile from './pages/Profile';
import RequireRole from './components/RequireRole';
import DoctorLayout from './layouts/DoctorLayout';
import PatientLayout from './layouts/PatientLayout';
import Dashboard from './pages/doctor/Dashboard';
import Patients from './pages/doctor/Patients';
import PatientDetail from './pages/doctor/PatientDetail';
import Consultations from './pages/doctor/Consultations';
import Summaries from './pages/doctor/Summaries';
import Inbox from './pages/doctor/Inbox';
import DoctorFollowUps from './pages/doctor/FollowUps';
import Overview from './pages/patient/Overview';
import MyConsultation from './pages/patient/MyConsultation';
import PatientFollowUps from './pages/patient/FollowUps';
import Messages from './pages/patient/Messages';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/doctor" element={<RequireRole role="doctor"><DoctorLayout /></RequireRole>}>
        <Route index element={<Dashboard />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/:patientId" element={<PatientDetail />} />
        <Route path="consultations" element={<Consultations />} />
        <Route path="summaries" element={<Summaries />} />
        <Route path="inbox" element={<Inbox />} />
        <Route path="follow-ups" element={<DoctorFollowUps />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="/patient" element={<RequireRole role="patient"><PatientLayout /></RequireRole>}>
        <Route index element={<Overview />} />
        <Route path="consultation" element={<MyConsultation />} />
        <Route path="follow-ups" element={<PatientFollowUps />} />
        <Route path="messages" element={<Messages />} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
