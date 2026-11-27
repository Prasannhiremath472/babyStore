import { Bell, Search, LogOut, Settings, Menu } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppSelector, useAppDispatch } from '../../../store';
import { adminLogout } from '../../../store/slices/adminAuthSlice';
import { setMobileNav } from '../../../store/slices/adminUiSlice';
import { useIsDesktop } from '../../hooks/useIsDesktop';
import { adminApiClient } from '../../../services/api/adminClient';
import toast from 'react-hot-toast';

export default function AdminTopbar() {
  const { user } = useAppSelector(s => s.adminAuth);
  const { sidebarCollapsed } = useAppSelector(s => s.adminUi);
  const isDesktop = useIsDesktop();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  // Same query key as the dashboard, so this shares its cached result
  const { data } = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => adminApiClient.get('/analytics/dashboard'),
    refetchInterval: 60000,
  });
  const pending  = data?.data?.data?.orders?.pending || 0;
  const lowStock = data?.data?.data?.products?.lowStock || 0;

  const handleLogout = async () => {
    try { await adminApiClient.post('/auth/logout'); } catch { /* signing out locally anyway */ }
    dispatch(adminLogout());
    toast.success('Logged out');
    navigate('/admin/login');
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/admin/products?search=${encodeURIComponent(q)}` : '/admin/products');
  };

  const bellTarget = pending > 0 ? '/admin/orders?status=PENDING' : '/admin/inventory';
  const bellLabel = `${pending} pending order${pending === 1 ? '' : 's'}, ${lowStock} low-stock item${lowStock === 1 ? '' : 's'}`;

  return (
    <header
      className="fixed top-0 right-0 z-40 bg-white border-b border-slate-200 flex items-center px-3 md:px-6 gap-2 md:gap-4"
      style={{ left: isDesktop ? (sidebarCollapsed ? 64 : 260) : 0, height: 60, transition: 'left 0.25s ease-in-out' }}
    >
      {!isDesktop && (
        <button onClick={() => dispatch(setMobileNav(true))} aria-label="Open menu" className="p-2 -ml-1 rounded-lg hover:bg-slate-100 text-slate-600 shrink-0">
          <Menu className="w-5 h-5" />
        </button>
      )}
      <form onSubmit={handleSearch} className="relative flex-1 min-w-0 max-w-sm" role="search">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search products..."
          aria-label="Search products"
          className="admin-input pl-9 py-1.5 text-sm bg-slate-50"
        />
      </form>

      <div className="flex items-center gap-2 ml-auto">
        <Link to={bellTarget} title={bellLabel} aria-label={bellLabel} className="relative p-2 rounded-lg hover:bg-slate-100 text-slate-500">
          <Bell className="w-4 h-4" />
          {pending > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
              {pending > 99 ? '99+' : pending}
            </span>
          )}
        </Link>

        <div className="relative group">
          <button className="flex items-center gap-2.5 px-1.5 sm:px-3 py-1.5 rounded-lg hover:bg-slate-100" aria-label="Account menu">
            <div className="w-7 h-7 bg-indigo-600 rounded-lg flex items-center justify-center text-white text-xs font-bold">
              {user ? `${user.firstName?.[0] || ''}${user.lastName?.[0] || ''}` : ''}
            </div>
            <div className="text-left hidden sm:block">
              <div className="text-xs font-semibold text-slate-800">{user?.firstName || ' '}</div>
              <div className="text-xs text-slate-500">{user?.role || ' '}</div>
            </div>
          </button>
          <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-lg border border-slate-200 opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all p-1.5 z-50">
            <Link to="/admin/settings" className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-700 hover:bg-slate-50">
              <Settings className="w-4 h-4" /> Settings
            </Link>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-red-500 hover:bg-red-50 w-full"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
