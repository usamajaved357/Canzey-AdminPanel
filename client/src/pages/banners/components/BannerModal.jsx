import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, AlertTriangle, CheckCircle2, Smartphone, Eye, EyeOff, Info } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { API_BASE_URL, getAuthHeaders } from '../../../config/api';
import AppHomePreview from './AppHomePreview';
import LinkPicker, { linkValueFrom, linkFromValue, linkProblem } from '../../../components/ui/LinkPicker';
import { assetUrl, BEST_SIZE } from '../bannerUtils';

// The app shows about 350 × 180; images far from that shape lose more of their edges.
const qualityOf = (w, h) => {
  if (!w || !h) return null;
  const r = w / h;
  if (w < 700) return { tone: 'amber', text: `Only ${w} px wide, so it may look blurry on large phones. Use at least 1080 px.` };
  if (r < 1.5) return { tone: 'amber', text: 'This image is quite tall. The app cuts off the top and bottom to fit.' };
  if (r > 2.6) return { tone: 'amber', text: 'This image is very wide. The app cuts off the left and right to fit.' };
  return { tone: 'green', text: 'Good size and shape for the app.' };
};

const BannerModal = ({ banner, products, nextPriority, onClose, onSaved }) => {
  const [title, setTitle] = useState(banner?.title || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(banner ? assetUrl(banner.image_url) : '');
  const [size, setSize] = useState(banner ? { w: banner.width, h: banner.height } : null);
  const [linkValue, setLinkValue] = useState(() => linkValueFrom(banner?.link_url));
  const [active, setActive] = useState(banner ? Boolean(banner.is_active) : true);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const input = useRef(null);

  // Free the object URL of a picked file.
  useEffect(() => () => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); }, [preview]);

  const pick = (f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErrors(e => ({ ...e, image: 'Choose an image file (JPG, PNG or WebP).' })); return; }
    if (f.size > 5 * 1024 * 1024) { setErrors(e => ({ ...e, image: 'This image is over 5 MB. Use a smaller file.' })); return; }
    const src = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => setSize({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = src;
    setFile(f);
    setPreview(src);
    setErrors(e => ({ ...e, image: undefined }));
  };

  const link = linkFromValue(linkValue);
  const quality = file ? qualityOf(size?.w, size?.h) : null;

  const validate = () => {
    const e = {};
    if (!title.trim()) e.title = 'Give the banner a name.';
    if (!banner && !file) e.image = 'Add the banner image.';
    const lp = linkProblem(linkValue);
    if (lp) e.link = lp;
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    setServerError('');
    try {
      const body = new FormData();
      body.append('title', title.trim());
      body.append('width', size?.w || banner?.width || 1080);
      body.append('height', size?.h || banner?.height || 560);
      body.append('priority', banner ? banner.priority : nextPriority);
      body.append('is_active', String(active));
      body.append('link_url', link);
      if (file) body.append('image', file);
      const res = await fetch(banner ? `${API_BASE_URL}/api/admin/banners/${banner.id}` : `${API_BASE_URL}/api/admin/banners`, {
        method: banner ? 'PUT' : 'POST', headers: getAuthHeaders(), body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'The banner was not saved');
      onSaved(banner ? 'Banner saved' : active ? 'Banner added and live in the app' : 'Banner added (hidden)');
    } catch (err) {
      setServerError(err.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      title={banner ? 'Edit banner' : 'Add banner'}
      onClose={onClose}
      size="wide"
      closeOnBackdrop={!saving}
      footer={
        <>
          {serverError && <span className="bnm-server-error"><AlertTriangle size={13} />{serverError}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="bn-form" className="cz-btn cz-btn-primary" disabled={saving}>
            {saving && <span className="cz-spinner" />}
            {saving ? 'Saving…' : banner ? 'Save changes' : active ? 'Add banner' : 'Save as hidden'}
          </button>
        </>
      }
    >
      <form id="bn-form" className="bnm" onSubmit={submit} noValidate>
        <div className="bnm-form">
          {/* image */}
          <div className="bnm-field">
            <span className="bnm-label">Image<em>Best size {BEST_SIZE} px</em></span>
            <div
              className={`bnm-drop${preview ? ' has-image' : ''}${dragging ? ' is-drag' : ''}${errors.image ? ' has-error' : ''}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); pick(e.dataTransfer.files?.[0]); }}
            >
              {preview ? (
                <>
                  <img src={preview} alt="" />
                  <button type="button" className="bnm-replace" onClick={() => input.current?.click()}><RefreshCw size={13} />Replace</button>
                </>
              ) : (
                <button type="button" className="bnm-drop-empty" onClick={() => input.current?.click()}>
                  <span className="bnm-drop-ico"><ImagePlus size={20} /></span>
                  <b>Drop an image here or <u>choose a file</u></b>
                  <small>JPG, PNG or WebP · up to 5 MB</small>
                </button>
              )}
            </div>
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            {errors.image && <span className="bnm-error">{errors.image}</span>}
            {quality && (
              <span className={`bnm-quality is-${quality.tone}`}>
                {quality.tone === 'green' ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                <span><b>{size.w} × {size.h} px.</b> {quality.text}</span>
              </span>
            )}
          </div>

          {/* name */}
          <label className="bnm-field">
            <span className="bnm-label">Name<em>Only admins see this</em></span>
            <input className={`bnm-input${errors.title ? ' has-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. BMW XM prize, December" maxLength={255} />
            {errors.title && <span className="bnm-error">{errors.title}</span>}
          </label>

          {/* link */}
          <div className="bnm-field">
            <span className="bnm-label">When a customer taps it</span>
            <LinkPicker
              value={linkValue}
              onChange={(v) => { setLinkValue(v); setErrors(e => ({ ...e, link: undefined })); }}
              products={products}
              error={errors.link}
              noneNote="The banner is just a picture. Nothing opens when it's tapped."
            />
          </div>

          {/* visibility */}
          <label className={`bnm-live${active ? ' is-on' : ''}`}>
            <span className="bnm-live-ico">{active ? <Eye size={16} /> : <EyeOff size={16} />}</span>
            <span className="bnm-live-text">
              <b>{active ? 'Live in the app' : 'Hidden'}</b>
              <small>{active ? (banner ? 'Customers see it in the Home screen carousel.' : 'Customers see it first in the carousel once you add it.') : 'Saved here, but customers don’t see it.'}</small>
            </span>
            <span className="toggle-switch">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span className="slider" />
            </span>
          </label>
        </div>

        <aside className="bnm-side">
          <span className="bnm-label"><Smartphone size={13} />Preview on the Home screen</span>
          <div className="bnm-phone">
            <AppHomePreview slides={preview ? [{ key: preview, src: preview }] : []} rotate={false} empty="Your banner shows here" />
          </div>
          <p className="bnm-hint"><Info size={13} />The app fills this space and trims what doesn't fit. Keep words and faces near the middle.</p>
        </aside>
      </form>
    </Modal>
  );
};

export default BannerModal;
