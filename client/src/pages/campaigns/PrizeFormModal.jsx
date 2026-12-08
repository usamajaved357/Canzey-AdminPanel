import React, { useEffect, useRef, useState } from 'react';
import { X, ImagePlus, Save, Info } from 'lucide-react';
import Modal from '../../components/ui/Modal';
import { getImageUrl, API_BASE_URL } from '../../config/api';
import { toIraqInputValue } from '../../utils/time';
import { CATEGORIES } from './prizeUtils';

const MAX_IMAGES = 5;
const STATUSES = [
  { value: 'active', label: 'Show in app', hint: 'Customers can see it and buy its T-shirt.' },
  { value: 'inactive', label: 'Hidden', hint: 'Not shown in the app and its T-shirt cannot be bought.' },
  { value: 'closed', label: 'Closed', hint: 'Ended without a draw. Sales stop.' },
];

/** Create or edit a prize. Sends the same multipart form the API has always taken. */
const PrizeFormModal = ({ prize, onClose, onSaved }) => {
  const isEdit = Boolean(prize);
  const [data, setData] = useState({
    title: prize?.title || '',
    description: prize?.description || '',
    category: prize?.category || 'featured',
    status: prize?.status || 'active',
    start_at: toIraqInputValue(prize?.start_at) || '',
  });
  const [existing, setExisting] = useState(() => prize?.images?.map(i => i.image_url) || (prize?.image_url ? [prize.image_url] : []));
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  useEffect(() => () => previews.forEach(u => URL.revokeObjectURL(u)), [previews]);

  const set = (e) => setData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  const room = MAX_IMAGES - existing.length - files.length;

  const addFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;
    if (picked.length > room) setError(`Only ${MAX_IMAGES} images in total. ${room} more can be added.`);
    const take = picked.slice(0, Math.max(0, room));
    setFiles(prev => [...prev, ...take]);
    setPreviews(prev => [...prev, ...take.map(f => URL.createObjectURL(f))]);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = new FormData();
      body.append('title', data.title.trim());
      body.append('description', data.description || '');
      body.append('category', data.category);
      body.append('status', data.status);
      body.append('start_at', data.start_at || '');
      body.append('end_at', '');
      body.append('use_end_date', false);
      if (isEdit) body.append('existing_images', JSON.stringify(existing));
      files.forEach(f => body.append('images', f));
      const res = await fetch(`${API_BASE_URL}/api/admin/campaigns${isEdit ? `/${prize.id}` : ''}`, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body,
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok || out.success === false) throw new Error(out.message || 'Could not save the prize');
      onSaved(isEdit ? 'Prize saved' : 'Prize created');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const statusHint = STATUSES.find(s => s.value === data.status)?.hint;

  return (
    <Modal
      title={isEdit ? 'Edit prize' : 'Create prize'}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={(
        <>
          {error && <span className="cm-error" role="alert">{error}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" form="prize-form" className="cz-btn cz-btn-primary" disabled={saving}>
            <Save />{saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create prize'}
          </button>
        </>
      )}
    >
      <form id="prize-form" onSubmit={submit} className="cz-form-grid prz-form">
        <div className="cz-field span-2">
          <span className="cz-label">Images <span className="cz-muted">({existing.length + files.length} of {MAX_IMAGES}, the first is the cover)</span></span>
          <div className="prz-images">
            {existing.map((url, i) => (
              <div key={`e-${url}`} className="prz-image">
                <img src={getImageUrl(url)} alt="" />
                {i === 0 && <span className="prz-image-tag">Cover</span>}
                <button type="button" onClick={() => setExisting(prev => prev.filter(u => u !== url))} aria-label="Remove image"><X size={13} /></button>
              </div>
            ))}
            {previews.map((url, i) => (
              <div key={url} className="prz-image">
                <img src={url} alt="" />
                <span className="prz-image-tag is-new">{existing.length === 0 && i === 0 ? 'Cover · new' : 'New'}</span>
                <button type="button" onClick={() => { setFiles(prev => prev.filter((_, k) => k !== i)); setPreviews(prev => prev.filter((_, k) => k !== i)); }} aria-label="Remove image"><X size={13} /></button>
              </div>
            ))}
            {room > 0 && (
              <button type="button" className="prz-image-add" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={18} />
                <span>Add image</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={addFiles} />
          </div>
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="prz-title">Title<span className="req">*</span></label>
          <input className="cz-input" id="prz-title" name="title" value={data.title} onChange={set} required placeholder="e.g. iPhone 17 Pro" />
        </div>

        <div className="cz-field span-2">
          <label className="cz-label" htmlFor="prz-desc">Description</label>
          <textarea className="cz-textarea" id="prz-desc" name="description" value={data.description} onChange={set} rows="3" placeholder="What the winner gets" />
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="prz-cat">Category</label>
          <select className="cz-select" id="prz-cat" name="category" value={data.category} onChange={set}>
            {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>

        <div className="cz-field">
          <label className="cz-label" htmlFor="prz-start">Start date (Iraq time)</label>
          <input className="cz-input" type="datetime-local" id="prz-start" name="start_at" value={data.start_at} onChange={set} />
        </div>

        <div className="cz-field span-2">
          <span className="cz-label">In the app</span>
          <div className="cm-seg prz-seg" role="radiogroup" aria-label="Prize status">
            {STATUSES.map(s => (
              <button key={s.value} type="button" role="radio" aria-checked={data.status === s.value}
                className={`cm-seg-btn${data.status === s.value ? ' is-on' : ''}${s.value === 'active' ? ' is-green' : s.value === 'closed' ? ' is-red' : ''}`}
                onClick={() => setData(prev => ({ ...prev, status: s.value }))}>
                {s.label}
              </button>
            ))}
          </div>
          <span className="cz-hint">{statusHint}</span>
        </div>

        <div className="cz-field span-2">
          <p className="prz-note"><Info size={14} /> Sales stay open until the linked T-shirt sells out. Link the T-shirt and set the draw date on the Products page.</p>
        </div>
      </form>
    </Modal>
  );
};

export default PrizeFormModal;
