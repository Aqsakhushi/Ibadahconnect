import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import API from '../api';
import { clearAuth, getCurrentUser, getToken, isTokenExpired, logout, saveUser } from '../utils/auth';

export function AuthSessionGuard() {
  const location = useLocation();

  useEffect(() => {
    const token = getToken();
    if (!token || !isTokenExpired(token)) return;

    if (location.pathname !== '/login' && location.pathname !== '/register') {
      sessionStorage.setItem(
        'postLoginRedirect',
        `${location.pathname}${location.search}${location.hash}`
      );
      sessionStorage.setItem('authExpiredMessage', 'true');
    }
    clearAuth();
  }, [location.hash, location.pathname, location.search]);

  return null;
}

export default function RequireRole({ roles, children }) {
  const location = useLocation();
  const token = getToken();
  const user = getCurrentUser();
  const currentRole = String(user?.role || '').trim().toLowerCase();
  const normalizedRoles = (roles || []).map((role) => role.trim().toLowerCase());
  const roleKey = normalizedRoles.join('|');
  const requiredRoleLabel = roles?.join(' or ') || 'Authorized';
  const hasRequiredRole = !normalizedRoles.length || normalizedRoles.includes(currentRole);
  const hasUser = Boolean(user);
  const [roleCheck, setRoleCheck] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!token || !hasUser || hasRequiredRole) {
      setRoleCheck(null);
      return undefined;
    }

    let active = true;
    setRoleCheck({ status: 'checking' });
    API.get('/auth/me')
      .then(({ data }) => {
        const verifiedUser = data?.user;
        if (!verifiedUser?.role) throw new Error('The server did not return an account role.');
        saveUser(verifiedUser);
        const verifiedRole = String(verifiedUser.role).trim().toLowerCase();
        if (active) {
          setRoleCheck({
            status: roleKey.split('|').includes(verifiedRole) ? 'allowed' : 'denied',
            role: verifiedUser.role,
          });
        }
      })
      .catch((error) => {
        if (active) {
          setRoleCheck({
            status: 'error',
            message: error.response?.data?.message || error.message || 'Could not verify this account.',
          });
        }
      });

    return () => { active = false; };
  }, [hasRequiredRole, hasUser, retryCount, roleKey, token]);

  if (!token || isTokenExpired(token) || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!hasRequiredRole && roleCheck?.status !== 'allowed') {
    if (!roleCheck || roleCheck.status === 'checking') {
      return <div className="min-h-screen flex items-center justify-center text-gray-600">Verifying account access…</div>;
    }

    if (roleCheck.status === 'error') {
      return (
        <main className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
          <section className="max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
            <h1 className="text-xl font-bold text-gray-900">Could not verify account access</h1>
            <p className="mt-3 text-sm text-gray-600">{roleCheck.message}</p>
            <button
              type="button"
              onClick={() => setRetryCount((count) => count + 1)}
              className="mt-6 rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white"
            >
              Try again
            </button>
          </section>
        </main>
      );
    }

    return (
      <main className="min-h-screen flex items-center justify-center bg-gray-50 px-6">
        <section className="max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <h1 className="text-xl font-bold text-gray-900">{requiredRoleLabel} access required</h1>
          <p className="mt-3 text-sm text-gray-600">
            This account is registered as {roleCheck.role || 'a different role'}. Sign in with an authorized account to continue.
          </p>
          <button
            type="button"
            onClick={() => { logout(); window.location.assign('/login'); }}
            className="mt-6 rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-bold text-white"
          >
            Switch account
          </button>
        </section>
      </main>
    );
  }

  return children;
}
