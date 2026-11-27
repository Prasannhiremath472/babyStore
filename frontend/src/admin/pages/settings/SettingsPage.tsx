import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Settings, Mail, CreditCard, Globe, Shield, Info } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminApiClient } from '../../../services/api/adminClient';

const TABS = [
  { id: 'general',  label: 'General',      icon: Settings   },
  { id: 'seo',      label: 'SEO',          icon: Globe      },
  { id: 'payment',  label: 'Payment',      icon: CreditCard },
  { id: 'email',    label: 'Email / SMTP', icon: Mail       },
  { id: 'security', label: 'Security',     icon: Shield     },
];

type SettingsMap = Record<string, string | number>;

const GENERAL_FIELDS: { key: string; label: string; type: string }[] = [
  { key: 'site_name',               label: 'Site Name',               type: 'text'   },
  { key: 'site_tagline',            label: 'Tagline',                 type: 'text'   },
  { key: 'support_email',           label: 'Support Email',           type: 'email'  },
  { key: 'support_phone',           label: 'Support Phone',           type: 'text'   },
  { key: 'free_shipping_threshold', label: 'Free Shipping Above (₹)', type: 'number' },
  { key: 'return_window_days',      label: 'Return Window (days)',    type: 'number' },
  { key: 'tax_rate',                label: 'Tax Rate (%)',            type: 'number' },
  { key: 'currency',                label: 'Currency Code',           type: 'text'   },
];

// These areas hold secrets or server behaviour, so they live in the server environment, not in this form
const SERVER_ONLY: Record<string, { title: string; body: string; vars: string }> = {
  payment:  { title: 'Payment configuration', body: 'Payment gateway keys are secrets and are set on the server, never stored in the database or shown in the browser.', vars: 'RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET' },
  email:    { title: 'Email / SMTP',          body: 'Outgoing email credentials are secrets and are set on the server.',                                                   vars: 'SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS' },
  security: { title: 'Security',              body: 'Session length and token secrets are set on the server. Two-factor authentication and IP allow-lists are not available yet.', vars: 'JWT_SECRET, JWT_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN' },
};

export default function SettingsPage() {
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState('general');
  const [form, setForm] = useState<SettingsMap | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => adminApiClient.get('/admin/settings'),
  });
  useEffect(() => { if (data?.data?.data) setForm(data.data.data); }, [data]);

  const saveMutation = useMutation({
    mutationFn: (values: SettingsMap) => adminApiClient.put('/admin/settings', values),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'settings'] }); toast.success('Settings saved'); },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Could not save settings'),
  });

  const set = (key: string, value: string | number) => setForm(f => (f ? { ...f, [key]: value } : f));
  const editable = activeTab === 'general' || activeTab === 'seo';

  return (
    <div>
      <div className="section-header">
        <div><h1 className="section-title">Settings</h1><p className="section-subtitle">Store configuration</p></div>
        {editable && (
          <button onClick={() => form && saveMutation.mutate(form)} disabled={!form || saveMutation.isPending} className="btn-admin-primary">
            <Save className="w-4 h-4" /> {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </button>
        )}
      </div>

      <div className="flex flex-col md:flex-row gap-6">
        <div className="md:w-52 shrink-0">
          <div className="bg-white rounded-xl border border-slate-200 p-2 shadow-sm flex md:block overflow-x-auto">
            {TABS.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-3 md:w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                <tab.icon className="w-4 h-4 shrink-0" />{tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          {isLoading && <div className="space-y-3">{[1, 2, 3].map(i => <div key={i} className="h-10 admin-skeleton" />)}</div>}
          {isError && <p className="text-sm text-red-500">Could not load settings. Please refresh the page.</p>}

          {!isLoading && !isError && form && activeTab === 'general' && (
            <div>
              <h3 className="font-semibold text-lg mb-5">General Settings</h3>
              <div className="grid md:grid-cols-2 gap-5">
                {GENERAL_FIELDS.map(f => (
                  <div key={f.key}>
                    <label className="admin-label" htmlFor={`set-${f.key}`}>{f.label}</label>
                    <input
                      id={`set-${f.key}`} type={f.type} min={f.type === 'number' ? 0 : undefined}
                      value={form[f.key] ?? ''}
                      onChange={e => set(f.key, f.type === 'number' ? Number(e.target.value) : e.target.value)}
                      className="admin-input"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-5 flex gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                <span>These values are saved for reference. Shipping, tax and return rules used at checkout are not driven by them yet.</span>
              </div>
            </div>
          )}

          {!isLoading && !isError && form && activeTab === 'seo' && (
            <div>
              <h3 className="font-semibold text-lg mb-5">SEO Settings</h3>
              <div className="space-y-4">
                <div><label className="admin-label" htmlFor="set-seo-title">Default Meta Title</label><input id="set-seo-title" type="text" value={form.seo_meta_title ?? ''} onChange={e => set('seo_meta_title', e.target.value)} className="admin-input" /></div>
                <div><label className="admin-label" htmlFor="set-seo-desc">Default Meta Description</label><textarea id="set-seo-desc" rows={3} value={form.seo_meta_description ?? ''} onChange={e => set('seo_meta_description', e.target.value)} className="admin-input resize-none" /></div>
                <div><label className="admin-label" htmlFor="set-ga">Google Analytics ID</label><input id="set-ga" type="text" placeholder="G-XXXXXXXXXX" value={form.google_analytics_id ?? ''} onChange={e => set('google_analytics_id', e.target.value)} className="admin-input" /></div>
              </div>
              <div className="mt-5 flex gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
                <span>Saved for reference. The storefront does not read these values yet.</span>
              </div>
            </div>
          )}

          {SERVER_ONLY[activeTab] && (
            <div>
              <h3 className="font-semibold text-lg mb-3">{SERVER_ONLY[activeTab].title}</h3>
              <p className="text-sm text-slate-600 mb-4">{SERVER_ONLY[activeTab].body}</p>
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-800">
                Configure these as environment variables in your hosting panel:
                <code className="block mt-2 text-xs font-mono text-amber-900">{SERVER_ONLY[activeTab].vars}</code>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
