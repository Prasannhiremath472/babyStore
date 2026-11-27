import { useEffect } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store';
import { adminLogout, setAdminUser } from '../../store/slices/adminAuthSlice';
import { adminApiClient } from '../../services/api/adminClient';
import AdminSidebar from '../components/layout/AdminSidebar';
import AdminTopbar from '../components/layout/AdminTopbar';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];

export default function AdminLayout() {
  const { sidebarCollapsed } = useAppSelector(s => s.adminUi);
  const { user } = useAppSelector(s => s.adminAuth);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  // Only the token survives a page refresh, so load the signed-in admin's profile again
  useEffect(() => {
    if (user) return;
    let cancelled = false;
    adminApiClient.get('/auth/me')
      .then(res => {
        if (cancelled) return;
        const me = res.data.data;
        if (!ADMIN_ROLES.includes(me.role)) { dispatch(adminLogout()); navigate('/admin/login', { replace: true }); return; }
        dispatch(setAdminUser(me));
      })
      .catch(() => { /* a 401 is handled by the API client (refresh or redirect to login) */ });
    return () => { cancelled = true; };
  }, [user, dispatch, navigate]);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <AdminSidebar />
      <div
        className="flex-1 flex flex-col transition-all duration-300"
        style={{ marginLeft: sidebarCollapsed ? 64 : 260 }}
      >
        <AdminTopbar />
        <main className="flex-1 p-6 overflow-auto" style={{ marginTop: 60 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
