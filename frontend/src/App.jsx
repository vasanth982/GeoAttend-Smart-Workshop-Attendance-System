import { Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import { AuthPage } from './pages/AuthPages';
import StudentDashboard from './pages/StudentDashboard';
import StudentAttendance from './pages/StudentAttendance';
import WorkshopDetails from './pages/WorkshopDetails';
import AdminDashboard from './pages/AdminDashboard';
import ManageStudents from './pages/ManageStudents';
import ManageWorkshops from './pages/ManageWorkshops';
import AttendanceRecords from './pages/AttendanceRecords';
import EmailManagement from './pages/EmailManagement';
import ProtectedRoute from './components/ProtectedRoute';

export default function App(){
 return (
  <Routes>
   <Route path="/" element={<LandingPage/>}/>
   <Route path="/student/register" element={<AuthPage register/>}/>
   <Route path="/student/login" element={<AuthPage/>}/>
   <Route path="/admin/login" element={<AuthPage admin/>}/>
   <Route path="/student/dashboard" element={<ProtectedRoute role="STUDENT"><StudentDashboard/></ProtectedRoute>}/>
   <Route path="/student/attendance" element={<ProtectedRoute role="STUDENT"><StudentAttendance/></ProtectedRoute>}/>
   <Route path="/student/workshops/:id" element={<ProtectedRoute role="STUDENT"><WorkshopDetails/></ProtectedRoute>}/>
   <Route path="/admin/dashboard" element={<ProtectedRoute role="ADMIN"><AdminDashboard/></ProtectedRoute>}/>
   <Route path="/admin/students" element={<ProtectedRoute role="ADMIN"><ManageStudents/></ProtectedRoute>}/>
   <Route path="/admin/workshops" element={<ProtectedRoute role="ADMIN"><ManageWorkshops/></ProtectedRoute>}/>
   <Route path="/admin/attendance" element={<ProtectedRoute role="ADMIN"><AttendanceRecords/></ProtectedRoute>}/>
   <Route path="/admin/emails" element={<ProtectedRoute role="ADMIN"><EmailManagement/></ProtectedRoute>}/>
   <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>
 );
}
