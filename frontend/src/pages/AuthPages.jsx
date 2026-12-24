import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export function AuthPage({ admin = false, register = false }) {
  const [state, setState] = useState({});
  const { save } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const redirectParam = new URLSearchParams(location.search).get('redirect');
  const safeRedirect = redirectParam && /^\/student\/workshops\/\d+$/.test(redirectParam) ? redirectParam : null;

  const submit = async (event) => {
    event.preventDefault();
    if (register && state.password !== state.confirm_password) {
      toast.error('Passwords do not match');
      return;
    }

    try {
      const endpoint = register ? 'auth/register' : admin ? 'auth/admin-login' : 'auth/login';
      const payload = { ...state };
      delete payload.confirm_password;
      delete payload.role;

      const response = await api.post(`/${endpoint}`, payload);
      save(response.data);
      toast.success(response.data.message || (admin ? 'Welcome administrator' : 'Login successful'));
      nav(admin ? '/admin/dashboard' : (safeRedirect || '/student/dashboard'));
    } catch (error) {
      if (error.response) {
        toast.error(error.response.data?.message || `Server returned status ${error.response.status}`);
      } else if (error.request) {
        toast.error('Cannot reach the backend server. Please verify the service is running and try again.');
      } else {
        toast.error(`Request error: ${error.message}`);
      }
    }
  };

  const set = (key) => (event) => {
    setState((current) => ({ ...current, [key]: event.target.value }));
  };

  return (
    <main className="auth-page">
      <div className="auth-card">
        <Link to="/" className="brand-link">
          <div className="brand-mark">G</div><b>GeoAttend</b>
        </Link>
        <h1>{register ? 'Create Student Account' : admin ? 'Administrator Login' : 'Welcome Back'}</h1>
        <p>{register ? 'Register for verified workshop attendance' : admin ? 'Secure management portal' : 'Sign in to your student dashboard'}</p>

        <form onSubmit={submit}>
          {register && (
            <div className="form-grid">
              <label>Full Name<input required value={state.full_name || ''} onChange={set('full_name')} /></label>
              <label>Student ID<input required value={state.student_id || ''} onChange={set('student_id')} /></label>
            </div>
          )}
          <label>{register ? 'College Email' : 'Email'}<input type="email" required value={state.email || ''} onChange={set('email')} /></label>
          {register && (
            <>
              <div className="form-grid">
                <label>Phone<input value={state.phone || ''} onChange={set('phone')} /></label>
                <label>Department
                  <select value={state.department || ''} onChange={set('department')}>
                    <option value="">Select department</option>
                    <option>CSE</option><option>ECE</option><option>EEE</option>
                    <option>Mechanical</option><option>Civil</option><option>IT</option>
                  </select>
                </label>
              </div>
              <label>Year of Study
                <select value={state.year_of_study || ''} onChange={set('year_of_study')}>
                  <option value="">Select year</option>
                  <option>1st Year</option><option>2nd Year</option>
                  <option>3rd Year</option><option>4th Year</option>
                </select>
              </label>
            </>
          )}
          <label>Password<input type="password" required minLength={register ? 8 : 1} maxLength={128} value={state.password || ''} onChange={set('password')} /></label>
          {register && <label>Confirm Password<input type="password" required value={state.confirm_password || ''} onChange={set('confirm_password')} /></label>}
          <button className="primary full" type="submit">{register ? 'Create Account' : admin ? 'Login to Admin' : 'Login'}</button>
        </form>

        <div className="auth-links">
          {register ? (
            <Link to={safeRedirect ? `/student/login?redirect=${encodeURIComponent(safeRedirect)}` : '/student/login'}>Already registered? Login</Link>
          ) : (
            <>
              {!admin && <Link to={safeRedirect ? `/student/register?redirect=${encodeURIComponent(safeRedirect)}` : '/student/register'}>Create student account</Link>}
              <Link to={admin ? '/student/login' : '/admin/login'}>{admin ? 'Student login' : 'Admin login'}</Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
