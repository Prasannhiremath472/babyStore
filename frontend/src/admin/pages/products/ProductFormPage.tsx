import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus, Trash2, Save, ImagePlus, X } from 'lucide-react';
import { adminApiClient } from '../../../services/api/adminClient';
import toast from 'react-hot-toast';

const MAX_PHOTOS = 10;
const MAX_PHOTO_MB = 5;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

interface Photo { file: File; preview: string }

export default function ProductFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isEdit = !!id;

  const [photos, setPhotos] = useState<Photo[]>([]);
  const photosRef = useRef<Photo[]>([]);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach(p => URL.revokeObjectURL(p.preview)), []);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [form, setForm] = useState({
    name: '', description: '', shortDescription: '', brandId: '',
    categoryIds: [''], primaryCategoryId: '', ageGroup: '',
    tags: '', metaTitle: '', metaDesc: '',
    isFeatured: false, isBestseller: false, isNew: false, status: 'ACTIVE',
    variants: [{ id: undefined as string | undefined, name: 'Default', sku: '', price: 0, comparePrice: 0, costPrice: 0, attributes: {}, isDefault: true, initialStock: 0 }],
  });
  const [existingImages, setExistingImages] = useState<{ id: string; url: string; isPrimary: boolean }[]>([]);

  const { data: brandsData } = useQuery({ queryKey: ['brands'], queryFn: () => adminApiClient.get('/brands') });
  const { data: catsData }   = useQuery({ queryKey: ['categories'], queryFn: () => adminApiClient.get('/categories') });
  const brands     = brandsData?.data?.data || [];
  const categories = catsData?.data?.data   || [];

  const { data: productData } = useQuery({
    queryKey: ['product-edit', id],
    queryFn: () => adminApiClient.get(`/products/${id}`),
    enabled: isEdit,
  });

  useEffect(() => {
    if (!productData?.data?.data) return;
    const p = productData.data.data;
    let tags: string[] = [];
    try { tags = Array.isArray(p.tags) ? p.tags : JSON.parse(p.tags || '[]'); } catch { tags = []; }
    setForm(f => ({
      ...f,
      name: p.name || '', description: p.description || '', shortDescription: p.shortDescription || '',
      brandId: p.brandId || '', ageGroup: p.ageGroup || '', status: p.status || 'ACTIVE',
      isFeatured: !!p.isFeatured, isBestseller: !!p.isBestseller, isNew: !!p.isNew,
      tags: tags.join(', '),
      categoryIds: p.categoryIds?.length ? p.categoryIds : [''],
      variants: (p.variants?.length ? p.variants : []).map((v: any) => ({
        id: v.id, name: v.name, sku: v.sku, price: Number(v.price),
        comparePrice: Number(v.comparePrice || 0), costPrice: 0,
        attributes: v.attributes || {}, isDefault: !!v.isDefault, initialStock: Number(v.stock || 0),
      })),
    }));
    setExistingImages((p.images || []).map((i: any) => ({ id: i.id, url: i.url, isPrimary: !!i.isPrimary })));
  }, [productData]);

  const saveMutation = useMutation({
    mutationFn: async (d: any) => {
      const res = isEdit ? await adminApiClient.put(`/products/${id}`, d) : await adminApiClient.post('/products', d);
      const productId = isEdit ? id : res.data?.data?.id;
      let photosFailed = false;
      if (photos.length && productId) {
        // Text fields must come before the files so the server can read them first
        const fd = new FormData();
        fd.append('folder', 'products');
        fd.append('productId', productId);
        photos.forEach(p => fd.append('images', p.file));
        try {
          await adminApiClient.post('/upload/multiple', fd, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 });
        } catch { photosFailed = true; }
      }
      return { photosFailed };
    },
    onSuccess: ({ photosFailed }) => {
      qc.invalidateQueries({ queryKey: ['admin', 'products'] });
      qc.invalidateQueries({ queryKey: ['product-edit', id] });
      qc.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      if (photosFailed) toast.error('Product saved, but the photos could not be uploaded. Please try uploading them again.');
      else toast.success(`Product ${isEdit ? 'updated' : 'created'}!`);
      navigate('/admin/products');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed'),
  });

  const createCategory = useMutation({
    mutationFn: (name: string) => adminApiClient.post('/categories', { name }),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['categories'] });
      setForm(f => ({ ...f, categoryIds: [res.data.data.id] }));
      setNewCatName('');
      setShowNewCat(false);
      toast.success('Category added and selected');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Could not add category'),
  });

  const submitNewCategory = () => {
    const name = newCatName.trim();
    if (!name) return toast.error('Enter a category name');
    createCategory.mutate(name);
  };

  const addPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = ''; // allow picking the same file again
    const accepted: Photo[] = [];
    let skipped = 0;
    for (const file of picked) {
      if (!PHOTO_TYPES.includes(file.type) || file.size > MAX_PHOTO_MB * 1024 * 1024) { skipped++; continue; }
      if (existingImages.length + photos.length + accepted.length >= MAX_PHOTOS) { skipped++; continue; }
      accepted.push({ file, preview: URL.createObjectURL(file) });
    }
    if (skipped) toast.error(`${skipped} file(s) skipped. Use JPG, PNG, WebP or GIF under ${MAX_PHOTO_MB}MB, up to ${MAX_PHOTOS} photos.`);
    if (accepted.length) setPhotos(prev => [...prev, ...accepted]);
  };

  const removePhoto = (i: number) => setPhotos(prev => {
    URL.revokeObjectURL(prev[i].preview);
    return prev.filter((_, idx) => idx !== i);
  });

  const removeExistingImage = async (imageId: string) => {
    if (!confirm('Remove this photo from the product?')) return;
    try {
      await adminApiClient.delete(`/upload/product-image/${imageId}`);
      setExistingImages(prev => prev.filter(i => i.id !== imageId));
      qc.invalidateQueries({ queryKey: ['admin', 'products'] });
      toast.success('Photo removed');
    } catch (e: any) { toast.error(e.response?.data?.message || 'Could not remove the photo'); }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const skus = form.variants.map(v => v.sku.trim().toLowerCase());
    if (new Set(skus).size !== skus.length) { toast.error('Each variant needs a different SKU'); return; }
    saveMutation.mutate({
      ...form,
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
      categoryIds: form.categoryIds.filter(Boolean),
      primaryCategoryId: form.categoryIds[0],
      variants: form.variants.map(v => ({ ...v, stock: v.initialStock })),
    });
  };

  const addVariant    = () => setForm(f => ({ ...f, variants: [...f.variants, { id: undefined, name: '', sku: '', price: 0, comparePrice: 0, costPrice: 0, attributes: {}, isDefault: false, initialStock: 0 }] }));
  const removeVariant = (i: number) => setForm(f => ({ ...f, variants: f.variants.filter((_, idx) => idx !== i) }));
  const updateVariant = (i: number, key: string, val: any) => setForm(f => ({ ...f, variants: f.variants.map((v, idx) => idx === i ? { ...v, [key]: val } : v) }));
  const set = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }));

  return (
    <form onSubmit={handleSubmit}>
      <div className="section-header mb-6">
        <div className="flex items-center gap-3">
          <Link to="/admin/products" className="p-2 hover:bg-slate-100 rounded-lg"><ArrowLeft className="w-4 h-4" /></Link>
          <div>
            <h1 className="section-title">{isEdit ? 'Edit Product' : 'Add Product'}</h1>
            <p className="section-subtitle">{isEdit ? `Editing: ${form.name}` : 'Create a new product'}</p>
          </div>
        </div>
        <button type="submit" disabled={saveMutation.isPending} className="btn-admin-primary">
          <Save className="w-4 h-4" />{saveMutation.isPending ? 'Saving...' : 'Save Product'}
        </button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 mb-4">Basic Information</h3>
            <div className="space-y-4">
              <div><label className="admin-label">Product Name *</label><input required value={form.name} onChange={e => set('name', e.target.value)} className="admin-input" placeholder="e.g. Organic Baby Bodysuit" /></div>
              <div><label className="admin-label">Short Description</label><textarea value={form.shortDescription} onChange={e => set('shortDescription', e.target.value)} rows={2} className="admin-input resize-none" /></div>
              <div><label className="admin-label">Full Description</label><textarea value={form.description} onChange={e => set('description', e.target.value)} rows={5} className="admin-input resize-none" /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="admin-label">Tags (comma-separated)</label><input value={form.tags} onChange={e => set('tags', e.target.value)} className="admin-input" placeholder="organic, cotton" /></div>
                <div>
                  <label className="admin-label">Age Group</label>
                  <input
                    value={form.ageGroup} onChange={e => set('ageGroup', e.target.value)}
                    list="age-group-suggestions" maxLength={100} className="admin-input"
                    placeholder="e.g. 0-6 months, 2-4 years"
                  />
                  <datalist id="age-group-suggestions">
                    {['0-3 months','3-6 months','6-12 months','1-3 years','3-7 years','7-12 years','12+ years'].map(a => <option key={a} value={a} />)}
                  </datalist>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold text-slate-900">Product Photos</h3>
              <span className="text-xs text-slate-400">{existingImages.length + photos.length}/{MAX_PHOTOS}</span>
            </div>
            <p className="text-xs text-slate-500 mb-4">The first photo is the main image. JPG, PNG, WebP or GIF, up to {MAX_PHOTO_MB}MB each.</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {existingImages.map((img, i) => (
                <div key={img.id} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                  <img src={img.url} alt={`Current photo ${i + 1}`} className="w-full h-full object-cover" />
                  {img.isPrimary && <span className="absolute left-1 top-1 text-[10px] font-semibold bg-indigo-600 text-white px-1.5 py-0.5 rounded">Main</span>}
                  <button type="button" onClick={() => removeExistingImage(img.id)} aria-label={`Remove current photo ${i + 1}`}
                    className="absolute right-1 top-1 p-1 bg-white/90 hover:bg-white text-red-500 rounded-full shadow">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {photos.map((p, i) => (
                <div key={p.preview} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-50">
                  <img src={p.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                  {i === 0 && existingImages.length === 0 && <span className="absolute left-1 top-1 text-[10px] font-semibold bg-indigo-600 text-white px-1.5 py-0.5 rounded">Main</span>}
                  <button type="button" onClick={() => removePhoto(i)} aria-label={`Remove photo ${i + 1}`}
                    className="absolute right-1 top-1 p-1 bg-white/90 hover:bg-white text-red-500 rounded-full shadow">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {existingImages.length + photos.length < MAX_PHOTOS && (
                <label className="aspect-square rounded-lg border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/40 flex flex-col items-center justify-center gap-1 text-slate-500 cursor-pointer text-xs text-center px-1 focus-within:ring-2 focus-within:ring-indigo-500">
                  <ImagePlus className="w-5 h-5" />
                  <span>Add photos</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple onChange={addPhotos} className="sr-only" />
                </label>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-slate-900">Variants & Pricing</h3>
              <button type="button" onClick={addVariant} className="btn-admin-secondary text-xs py-1.5"><Plus className="w-3.5 h-3.5" /> Add Variant</button>
            </div>
            <div className="space-y-4">
              {form.variants.map((variant, i) => (
                <div key={i} className="border border-slate-200 rounded-xl p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-semibold text-slate-700">Variant {i + 1}</span>
                    {i > 0 && !variant.id && <button type="button" onClick={() => removeVariant(i)} className="p-1 text-red-400" aria-label={`Remove variant ${i + 1}`}><Trash2 className="w-4 h-4" /></button>}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    <div><label className="admin-label">Name *</label><input value={variant.name} onChange={e => updateVariant(i, 'name', e.target.value)} className="admin-input" required /></div>
                    <div><label className="admin-label">SKU *</label><input value={variant.sku} onChange={e => updateVariant(i, 'sku', e.target.value)} className="admin-input font-mono" required /></div>
                    <div><label className="admin-label">Sale Price (₹) *</label><input type="number" value={variant.price} onChange={e => updateVariant(i, 'price', Number(e.target.value))} className="admin-input" min="0" required /></div>
                    <div><label className="admin-label">Compare Price (₹)</label><input type="number" value={variant.comparePrice} onChange={e => updateVariant(i, 'comparePrice', Number(e.target.value))} className="admin-input" min="0" /></div>
                    <div><label className="admin-label">Cost Price (₹)</label><input type="number" value={variant.costPrice} onChange={e => updateVariant(i, 'costPrice', Number(e.target.value))} className="admin-input" min="0" /></div>
                    <div><label className="admin-label">{variant.id ? 'Stock' : 'Initial Stock'}</label><input type="number" value={variant.initialStock} onChange={e => updateVariant(i, 'initialStock', Number(e.target.value))} className="admin-input" min="0" /></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 mb-4">Organization</h3>
            <div className="space-y-3">
              <div>
                <label className="admin-label" htmlFor="prod-status">Status</label>
                <select id="prod-status" value={form.status} onChange={e => set('status', e.target.value)} className="admin-input">
                  <option value="ACTIVE">Active (visible in store)</option>
                  <option value="DRAFT">Draft (hidden)</option>
                  <option value="INACTIVE">Inactive (hidden)</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
              <div>
                <label className="admin-label">Brand</label>
                <select value={form.brandId} onChange={e => set('brandId', e.target.value)} className="admin-input">
                  <option value="">Select brand</option>
                  {brands.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label className="admin-label">Category</label>
                <select value={form.categoryIds[0]} onChange={e => set('categoryIds', [e.target.value])} className="admin-input">
                  <option value="">Select category</option>
                  {categories.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {showNewCat ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      autoFocus value={newCatName} onChange={e => setNewCatName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitNewCategory(); } }}
                      className="admin-input flex-1 min-w-0" placeholder="New category name" aria-label="New category name"
                    />
                    <button type="button" onClick={submitNewCategory} disabled={createCategory.isPending} className="btn-admin-primary text-xs px-3">
                      {createCategory.isPending ? 'Adding...' : 'Add'}
                    </button>
                    <button type="button" onClick={() => { setShowNewCat(false); setNewCatName(''); }} className="btn-admin-secondary text-xs px-3">Cancel</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setShowNewCat(true)} className="mt-2 text-xs font-medium text-indigo-600 hover:underline inline-flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add new category
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 mb-4">Product Flags</h3>
            <div className="space-y-3">
              {[{ key: 'isFeatured', label: 'Featured Product' }, { key: 'isBestseller', label: 'Bestseller' }, { key: 'isNew', label: 'New Arrival' }].map(flag => (
                <label key={flag.key} className="flex items-center gap-3 cursor-pointer">
                  <input type="checkbox" checked={(form as any)[flag.key]} onChange={e => set(flag.key, e.target.checked)} className="w-4 h-4 accent-indigo-600 rounded" />
                  <span className="text-sm text-slate-700">{flag.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-semibold text-slate-900 mb-4">SEO</h3>
            <div className="space-y-3">
              <div><label className="admin-label">Meta Title</label><input value={form.metaTitle} onChange={e => set('metaTitle', e.target.value)} className="admin-input" /></div>
              <div><label className="admin-label">Meta Description</label><textarea value={form.metaDesc} onChange={e => set('metaDesc', e.target.value)} rows={3} className="admin-input resize-none" /></div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
