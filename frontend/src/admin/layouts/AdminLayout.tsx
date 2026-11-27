import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store';
import { adminLogout, setAdminUser } from '../../store/slices/adminAuthSlice';
import { setMobileNav } from '../../store/slices/adminUiSlice';
import { adminApiClient } from '../../services/api/adminClient';
import { useIsDesktop } from '../hooks/useIsDesktop';
import AdminSidebar from '../components/layout/AdminSidebar';
import AdminTopbar from '../components/layout/AdminTopbar';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'MANAGER'];

export default function AdminLayout() {
  const { sidebarCollapsed, mobileNavOpen } = useAppSelector(s => s.adminUi);
  const { user } = useAppSelector(s => s.adminAuth);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isDesktop = useIsDesktop();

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

  // Close the mobile drawer after navigating, on Escape, and when the screen grows to desktop size
  useEffect(() => { dispatch(setMobileNav(false)); }, [location.pathname, dispatch]);
  useEffect(() => { if (isDesktop) dispatch(setMobileNav(false)); }, [isDesktop, dispatch]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dispatch(setMobileNav(false)); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileNavOpen, dispatch]);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <AdminSidebar />
      {!isDesktop && mobileNavOpen && (
        <div className="fixed inset-0 bg-black/50 z-[45]" onClick={() => dispatch(setMobileNav(false))} aria-hidden="true" />
      )}
      <div
        className="flex-1 min-w-0 flex flex-col transition-all duration-300"
        style={{ marginLeft: isDesktop ? (sidebarCollapsed ? 64 : 260) : 0 }}
      >
        <AdminTopbar />
        <main className="flex-1 min-w-0 p-4 md:p-6 overflow-auto" style={{ marginTop: 60 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
