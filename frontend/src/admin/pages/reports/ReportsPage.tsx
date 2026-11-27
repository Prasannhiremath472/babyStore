import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, BarChart2, Users, Package } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import toast from 'react-hot-toast';
import { adminApiClient } from '../../../services/api/adminClient';
import { downloadCsv, stamp } from '../../utils/csv';

type ReportKey = 'revenue' | 'inventory' | 'customers' | 'orders';

const REPORT_TYPES: { key: ReportKey; title: string; desc: string; icon: any; color: string }[] = [
  { key: 'revenue',   title: 'Revenue Report',   desc: 'Sales and revenue for the dates selected above', icon: BarChart2, color: 'text-indigo-600 bg-indigo-50' },
  { key: 'inventory', title: 'Inventory Report', desc: 'Current stock level of every SKU',               icon: Package,  color: 'text-emerald-600 bg-emerald-50' },
  { key: 'customers', title: 'Customer Report',  desc: 'All customers with order counts and status',     icon: Users,    color: 'text-amber-600 bg-amber-50' },
  { key: 'orders',    title: 'Order Report',     desc: 'Every order with amounts and status',            icon: FileText, color: 'text-purple-600 bg-purple-50' },
];

const today = () => new Date().toISOString().split('T')[0];

export default function ReportsPage() {
  const [fromDate, setFromDate] = useState(new Date(Date.now() - 30 * 86400000).toISOString().split('T')[0]);
  const [toDate,   setToDate]   = useState(today());
  const [busy, setBusy] = useState<ReportKey | null>(null);

  const dateError = fromDate && toDate && fromDate > toDate ? 'The start date must be before the end date.' : '';

  const { data: revenueData, refetch, isFetching, isFetched } = useQuery({
    queryKey: ['admin', 'reports', 'revenue', fromDate, toDate],
    queryFn: () => adminApiClient.get('/analytics/revenue', { params: { from: fromDate, to: toDate, groupBy: 'day' } }),
    enabled: false,
  });
  const revenueChart: { period: string; revenue: number; orders: number }[] = revenueData?.data?.data || [];

  const revenueRows = (rows: typeof revenueChart) => rows.map(r => ({ Date: r.period, 'Revenue (INR)': r.revenue, Orders: r.orders }));

  const download = async (key: ReportKey) => {
    if (key === 'revenue' && dateError) { toast.error(dateError); return; }
    setBusy(key);
    try {
      let rows: Record<string, unknown>[] = [];
      if (key === 'revenue') {
        const res = await adminApiClient.get('/analytics/revenue', { params: { from: fromDate, to: toDate, groupBy: 'day' } });
        rows = revenueRows(res.data.data);
      } else if (key === 'inventory') {
        const res = await adminApiClient.get('/analytics/inventory');
        rows = (res.data.data.items as any[]).map(i => ({
          Product: i.variant?.product?.name, Variant: i.variant?.name, SKU: i.variant?.sku,
          Stock: i.quantity, Reserved: i.reservedQuantity, 'Low stock alert at': i.lowStockAlert,
          Status: i.quantity <= 0 ? 'Out of stock' : i.quantity <= i.lowStockAlert ? 'Low' : 'OK',
        }));
      } else if (key === 'customers') {
        const res = await adminApiClient.get('/users/admin/all', { params: { page: 1, limit: 5000 } });
        rows = (res.data.data as any[]).map(u => ({
          Name: `${u.firstName || ''} ${u.lastName || ''}`.trim(), Email: u.email, Phone: u.phone || '',
          Orders: u.orderCount, 'Wallet (INR)': u.walletBalance, Status: u.status,
          Joined: new Date(u.createdAt).toLocaleDateString('en-IN'),
        }));
      } else {
        const res = await adminApiClient.get('/orders/admin/all', { params: { page: 1, limit: 5000 } });
        rows = (res.data.data as any[]).map(o => ({
          'Order #': o.orderNumber, Date: new Date(o.createdAt).toLocaleString('en-IN'),
          Customer: `${o.user?.firstName || ''} ${o.user?.lastName || ''}`.trim(), Email: o.user?.email || '',
          Items: o.itemCount ?? 0, 'Total (INR)': Number(o.totalAmount), Status: o.status,
        }));
      }
      if (!downloadCsv(`${key}-report-${stamp()}.csv`, rows)) toast.error('There is no data for this report yet');
      else toast.success(`Downloaded ${rows.length} rows`);
    } catch (e: any) {
      toast.error(e.response?.data?.message || 'Could not generate the report');
    } finally { setBusy(null); }
  };

  return (
    <div>
      <div className="section-header">
        <div><h1 className="section-title">Reports</h1><p className="section-subtitle">Export and analyse business data</p></div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm mb-6">
        <h3 className="font-semibold text-slate-900 mb-4">Revenue Report Builder</h3>
        <div className="flex flex-wrap gap-4 items-end">
          <div><label className="admin-label" htmlFor="rep-from">From</label><input id="rep-from" type="date" max={today()} value={fromDate} onChange={e => setFromDate(e.target.value)} className="admin-input w-40" /></div>
          <div><label className="admin-label" htmlFor="rep-to">To</label><input id="rep-to" type="date" max={today()} value={toDate} onChange={e => setToDate(e.target.value)} className="admin-input w-40" /></div>
          <button onClick={() => refetch()} disabled={isFetching || !!dateError} className="btn-admin-primary">{isFetching ? 'Loading…' : 'Generate'}</button>
          {revenueChart.length > 0 && (
            <button
              onClick={() => { downloadCsv(`revenue-report-${fromDate}-to-${toDate}.csv`, revenueRows(revenueChart)); toast.success('Revenue report downloaded'); }}
              className="btn-admin-secondary gap-1.5"
            ><Download className="w-3.5 h-3.5" /> Export CSV</button>
          )}
        </div>
        {dateError && <p className="text-xs text-red-500 mt-2">{dateError}</p>}
        {isFetched && !isFetching && revenueChart.length === 0 && (
          <p className="text-sm text-slate-400 mt-5">No orders between these dates.</p>
        )}
        {revenueChart.length > 0 && (
          <div className="mt-5">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={revenueChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: any) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Revenue']} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="revenue" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {REPORT_TYPES.map(r => (
          <div key={r.key} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${r.color} mb-4`}><r.icon className="w-5 h-5" /></div>
            <h3 className="font-semibold text-slate-900 mb-1">{r.title}</h3>
            <p className="text-xs text-slate-500 mb-4">{r.desc}</p>
            <button onClick={() => download(r.key)} disabled={busy !== null} className="btn-admin-secondary text-xs gap-1.5 w-full justify-center">
              <Download className="w-3.5 h-3.5" /> {busy === r.key ? 'Preparing…' : 'Download CSV'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
