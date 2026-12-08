import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, Smartphone, Eye, EyeOff, Info, Infinity as Always, CalendarRange, ChevronDown, KeyRound, PlayCircle, Megaphone,
  MessageSquare, Archive, SlidersHorizontal, ArrowUp, ArrowDown, Hash,
} from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import { API_BASE_URL, getAuthHeaders } from '../../../config/api';
import { toIraqInputValue } from '../../../utils/time';
import LinkPicker, { linkValueFrom, linkFromValue, linkProblem } from '../../../components/ui/LinkPicker';
import { HomeWithPromos, PopupScreen } from './PromoPreview';
import { promoLink, buildPayload, keyFrom, KEY_RE, KNOWN_KEYS, stateOf, byPriority } from '../promoUtils';

const KINDS = [
  { value: 'promo', label: 'Home card', sub: 'A card under the banners on Home', icon: Megaphone },
  { value: 'popup', label: 'Pop-up', sub: 'Shows once when the app opens', icon: MessageSquare },
  { value: 'other', label: 'Key for the app', sub: 'A link or text the app reads by key', icon: KeyRound },
];
const LEGACY = ['ad', 'notification', 'banner'];
const LIMITS = { promo: { title: 32, body: 80 }, popup: { title: 50, body: 220 }, other: { title: 80, body: 500 } };

const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) || n % 10 > 3 ? 0 : n % 10]}`;

const Counter = ({ n, max }) => <em className={n > max ? 'is-over' : ''}>{n}/{max}</em>;

const PromoModal = ({ item, type, items, products, banner, nextPriority, onClose, onSaved }) => {
  const [kind, setKind] = useState(item?.content_type || type || 'promo');
  const [title, setTitle] = useState(item?.title || '');
  const [body, setBody] = useState(item?.description || '');
  const [linkValue, setLinkValue] = useState(() => {
    const v = linkValueFrom(promoLink(item?.metadata));
    return !item && (type || 'promo') === 'promo' && v.kind === 'none' ? { ...v, kind: 'screen' } : v;
  });
  const [timed, setTimed] = useState(Boolean(item?.start_date || item?.end_date));
  const [start, setStart] = useState(toIraqInputValue(item?.start_date));
  const [end, setEnd] = useState(toIraqInputValue(item?.end_date));
  const [active, setActive] = useState(item ? item.status === 'active' : true);
  const [key, setKey] = useState(item?.key_name || '');
  const [keyTouched, setKeyTouched] = useState(Boolean(item));
  const [priority, setPriority] = useState(item ? Number(item.priority) || 0 : nextPriority);
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const taken = useMemo(() => items.filter(c => c.id !== item?.id).map(c => c.key_name), [items, item]);
  const keyName = keyTouched ? key : keyFrom(title, taken);
  const link = linkFromValue(linkValue);
  const known = KNOWN_KEYS[keyName];
  const limits = LIMITS[kind] || LIMITS.other;
  const legacy = LEGACY.includes(kind);

  // Position among the other switched-on items of this type (the app's order: priority, then newest).
  const place = useMemo(() => {
    const p = Number(priority) || 0;
    const others = items.filter(c => c.id !== item?.id && c.content_type === kind && c.status === 'active').sort(byPriority);
    const before = (o) => Number(o.priority) > p || (Number(o.priority) === p && item && o.id > item.id);
    const aheadList = others.filter(before);
    const behindList = others.filter(o => !before(o));
    return { at: aheadList.length + 1, of: others.length + 1, ahead: aheadList[aheadList.length - 1], behind: behindList[0] };
  }, [items, item, kind, priority]);
  const move = (dir) => {
    const n = dir < 0 ? place.ahead : place.behind;
    if (n) setPriority((Number(n.priority) || 0) + (dir < 0 ? 1 : -1));
  };

  const draft = { id: item?.id ?? 'draft', title: title.trim(), description: body.trim(), hasLink: Boolean(link) };
  // Where this one lands among the other live cards (same order as the app).
  const homeCards = useMemo(() => {
    const others = items
      .filter(c => c.id !== item?.id && c.content_type === 'promo' && stateOf(c) === 'live' && promoLink(c.metadata))
      .map(c => ({ id: c.id, title: c.title, description: c.description, hasLink: true, priority: c.priority }));
    return [...others, { ...draft, priority }].sort((a, b) => byPriority(a, b) || (a.id === draft.id ? -1 : 1));
  }, [items, item, draft.title, draft.description, draft.hasLink, priority]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickKind = (k) => {
    setKind(k);
    setErrors({});
    if (k === 'promo' && linkValue.kind === 'none') setLinkValue(v => ({ ...v, kind: 'screen' }));
  };

  const validate = () => {
    const e = {};
    if (!title.trim()) e.title = kind === 'other' ? 'Give it a name.' : 'Write a title.';
    if (kind === 'promo' && !link && !linkProblem(linkValue)) e.link = 'Home cards need something to open. Choose a screen, a T-shirt or a website.';
    const lp = linkProblem(linkValue);
    if (lp) e.link = lp;
    if (!KEY_RE.test(keyName)) e.key = 'Use 2–100 small letters, numbers or _ (for example how_it_works).';
    else if (taken.includes(keyName)) e.key = 'Another item already uses this key.';
    if (timed) {
      if (!start && !end) e.dates = 'Pick a start, an end, or both. Or choose “Always on”.';
      else if (start && end && end <= start) e.dates = 'The end must be after the start.';
    }
    if (e.key && kind !== 'other') setMore(true);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (saving || !validate()) return;
    setSaving(true);
    setServerError('');
    try {
      const payload = buildPayload({
        key_name: keyName,
        title: title.trim(),
        description: body.trim(),
        content_type: kind,
        status: active ? 'active' : 'inactive',
        priority: Number(priority) || 0,
        start_date: timed && start ? start : null,
        end_date: timed && end ? end : null,
      }, link, item);
      const res = await fetch(item ? `${API_BASE_URL}/api/content/admin/${item.id}` : `${API_BASE_URL}/api/content/admin`, {
        method: item ? 'PUT' : 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(/duplicate/i.test(data.message || '') ? 'Another item already uses this key.' : (data.message || 'It was not saved'));
      const state = stateOf({ status: payload.status, start_date: payload.start_date && new Date(`${payload.start_date}:00+03:00`), end_date: payload.end_date && new Date(`${payload.end_date}:00+03:00`) });
      onSaved(item ? 'Saved' : state === 'live' ? 'Added and live in the app' : state === 'scheduled' ? 'Added. It goes live at its start time.' : 'Added (switched off)');
    } catch (err) {
      setServerError(err.message);
      setSaving(false);
    }
  };

  const kinds = legacy ? [...KINDS, { value: kind, label: `Old type: ${kind}`, sub: 'The app doesn’t show this type', icon: Archive }] : KINDS;

  return (
    <Modal
      title={item ? 'Edit content' : 'Add content'}
      onClose={onClose}
      size="wide"
      closeOnBackdrop={!saving}
      footer={
        <>
          {serverError && <span className="bnm-server-error"><AlertTriangle size={13} />{serverError}</span>}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" form="pm-form" className="cz-btn cz-btn-primary" disabled={saving}>
            {saving && <span className="cz-spinner" />}
            {saving ? 'Saving…' : item ? 'Save changes' : active ? (kind === 'popup' ? 'Add pop-up' : kind === 'promo' ? 'Add home card' : 'Add') : 'Save switched off'}
          </button>
        </>
      }
    >
      <form id="pm-form" className="bnm pmm" onSubmit={submit} noValidate>
        <div className="bnm-form">
          {/* type */}
          <div className="bnm-field">
            <span className="bnm-label">What is it?</span>
            <div className="pmm-kinds" role="radiogroup" aria-label="Type">
              {kinds.map(k => (
                <button key={k.value} type="button" role="radio" aria-checked={kind === k.value} className={`pmm-kind${kind === k.value ? ' is-on' : ''}`} onClick={() => pickKind(k.value)}>
                  <span className="pmm-kind-ico"><k.icon size={16} /></span>
                  <b>{k.label}</b>
                  <small>{k.sub}</small>
                </button>
              ))}
            </div>
          </div>

          {/* key, up front for app keys */}
          {kind === 'other' && (
            <label className="bnm-field">
              <span className="bnm-label">Key<em>The app asks for it by this name</em></span>
              <input className={`bnm-input pmm-mono${errors.key ? ' has-error' : ''}`} value={keyName} onChange={(e) => { setKey(e.target.value.toLowerCase().replace(/\s+/g, '_')); setKeyTouched(true); }} placeholder="how_it_works" maxLength={100} />
              {errors.key ? <span className="bnm-error">{errors.key}</span> : known ? <span className="pmm-known"><PlayCircle size={13} />The app uses this key. {known.note}</span> : (
                <span className="bnm-note">The app reads <button type="button" className="pmm-suggest" onClick={() => { setKey('how_it_works'); setKeyTouched(true); if (linkValue.kind !== 'web') setLinkValue(v => ({ ...v, kind: 'web' })); }}>how_it_works</button> today. Other keys are only read if the app is built to look for them.</span>
              )}
            </label>
          )}

          {/* text */}
          <label className="bnm-field">
            <span className="bnm-label">{kind === 'other' ? 'Name' : 'Title'}{kind !== 'other' && <Counter n={title.length} max={limits.title} />}</span>
            <input className={`bnm-input${errors.title ? ' has-error' : ''}`} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'popup' ? 'e.g. The BMW XM draw is this Friday' : kind === 'promo' ? 'e.g. Double tickets weekend' : 'e.g. How it works video'} maxLength={255} />
            {errors.title ? <span className="bnm-error">{errors.title}</span> : kind === 'promo' && title.length > limits.title ? <span className="bnm-note">Long titles are cut off on the card. Keep it under {limits.title} characters.</span> : null}
          </label>

          {kind !== 'other' && (
            <label className="bnm-field">
              <span className="bnm-label">Message<em className="pmm-opt">optional</em><Counter n={body.length} max={limits.body} /></span>
              <textarea className="bnm-input pmm-textarea" rows={kind === 'popup' ? 4 : 2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={kind === 'popup' ? 'Tell customers what is happening and what to do.' : 'e.g. Every T-shirt earns 2 tickets until Sunday.'} />
              {kind === 'promo' && body.length > limits.body && <span className="bnm-note">The card shows about two lines; the rest is cut off.</span>}
            </label>
          )}

          {/* link */}
          <div className="bnm-field">
            <span className="bnm-label">{kind === 'other' ? 'Link' : 'When a customer taps it'}{kind === 'promo' && <em>Required for home cards</em>}</span>
            <LinkPicker
              value={linkValue}
              onChange={(v) => { setLinkValue(v); setErrors(e => ({ ...e, link: undefined })); }}
              products={products}
              error={errors.link}
              hideNone={kind === 'promo'}
              noneNote={kind === 'popup' ? 'The pop-up only has a “Got it” button.' : kind === 'promo' ? 'Choose what opens. Without a link the app hides this card.' : 'No link saved.'}
            />
          </div>

          {/* schedule */}
          <div className="bnm-field">
            <span className="bnm-label">When<em>Iraq time</em></span>
            <div className="pmm-when">
              <button type="button" className={`pmm-when-opt${!timed ? ' is-on' : ''}`} onClick={() => { setTimed(false); setErrors(e => ({ ...e, dates: undefined })); }}><Always size={14} />Always on</button>
              <button type="button" className={`pmm-when-opt${timed ? ' is-on' : ''}`} onClick={() => setTimed(true)}><CalendarRange size={14} />Set dates</button>
            </div>
            {timed && (
              <div className="pmm-dates">
                <label><small>Starts</small><input type="datetime-local" className={`bnm-input${errors.dates ? ' has-error' : ''}`} value={start} onChange={(e) => setStart(e.target.value)} /></label>
                <label><small>Ends</small><input type="datetime-local" className={`bnm-input${errors.dates ? ' has-error' : ''}`} value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} /></label>
              </div>
            )}
            {errors.dates && <span className="bnm-error">{errors.dates}</span>}
          </div>

          {/* on / off */}
          <label className={`bnm-live${active ? ' is-on' : ''}`}>
            <span className="bnm-live-ico">{active ? <Eye size={16} /> : <EyeOff size={16} />}</span>
            <span className="bnm-live-text">
              <b>{active ? 'Switched on' : 'Switched off'}</b>
              <small>{!active ? 'Saved here, but customers don’t see it.' : timed && start ? 'Customers see it between the dates above.' : kind === 'popup' ? 'Customers see it the next time they open the app.' : 'Customers see it straight away.'}</small>
            </span>
            <span className="toggle-switch">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
              <span className="slider" />
            </span>
          </label>

          {/* advanced */}
          {kind !== 'other' && (
            <div className={`pmm-more${more ? ' is-open' : ''}`}>
              <button type="button" className="pmm-more-btn" onClick={() => setMore(m => !m)} aria-expanded={more}>
                <span className="pmm-more-ico"><SlidersHorizontal size={14} /></span>
                <span className="pmm-more-title">More settings<small>Position and key</small></span>
                {!more && <span className="pmm-more-sum"><b>{ordinal(place.at)}</b> of {place.of}<i />{keyName || '—'}</span>}
                <ChevronDown size={15} className="pmm-more-chev" />
              </button>
              {more && (
                <div className="pmm-more-body">
                  <div className="pmm-set">
                    <span className="pmm-set-text">
                      <b>Position</b>
                      <small>{place.of > 1 ? `Where it shows among the ${place.of} ${kind === 'popup' ? 'switched-on pop-ups' : 'switched-on home cards'}.` : `It's the only switched-on ${kind === 'popup' ? 'pop-up' : 'home card'}.`}</small>
                    </span>
                    <span className="pmm-stepper">
                      <button type="button" onClick={() => move(-1)} disabled={!place.ahead} aria-label="Show earlier" title="Show earlier"><ArrowUp size={14} /></button>
                      <span className="pmm-stepper-val"><b>{ordinal(place.at)}</b><small>of {place.of}</small></span>
                      <button type="button" onClick={() => move(1)} disabled={!place.behind} aria-label="Show later" title="Show later"><ArrowDown size={14} /></button>
                    </span>
                  </div>
                  <div className="pmm-set">
                    <span className="pmm-set-text">
                      <b>Key</b>
                      <small>
                        {keyTouched ? 'Its internal name.' : 'Made from the title.'} Customers never see it.
                        {keyTouched && !item && <> <button type="button" className="pmm-link" onClick={() => { setKeyTouched(false); setErrors(e => ({ ...e, key: undefined })); }}>Use the title again</button></>}
                      </small>
                    </span>
                    <span className="pmm-key">
                      <Hash size={13} />
                      <input className={`pmm-key-input${errors.key ? ' has-error' : ''}`} value={keyName} onChange={(e) => { setKey(e.target.value.toLowerCase().replace(/\s+/g, '_')); setKeyTouched(true); }} maxLength={100} aria-label="Key" spellCheck={false} />
                    </span>
                  </div>
                  {errors.key && <span className="bnm-error pmm-set-error">{errors.key}</span>}
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="bnm-side">
          <span className="bnm-label"><Smartphone size={13} />{kind === 'promo' ? 'Preview on the Home screen' : kind === 'popup' ? 'Preview of the pop-up' : 'How the app uses it'}</span>
          {kind === 'promo' && (
            <div className="bnm-phone"><HomeWithPromos promos={homeCards} focusId={draft.id} banner={banner} /></div>
          )}
          {kind === 'popup' && (
            <div className="bnm-phone"><PopupScreen popup={draft} banner={banner} /></div>
          )}
          {(kind === 'other' || legacy) && (
            <div className="pmm-usage">
              {known ? (
                <>
                  <div className="pmm-video"><span className="pmm-video-btn"><PlayCircle size={15} />Watch the video</span></div>
                  <p>On the app's <b>How it works</b> screen. {link ? 'Tapping it opens the link above.' : 'Without a link the button is hidden.'}</p>
                </>
              ) : (
                <p>{legacy ? 'The app no longer shows this type. Switch it to a home card or a pop-up to show it to customers.' : 'The app only reads keys it is built to look for. Today that is how_it_works.'}</p>
              )}
            </div>
          )}
          <p className="bnm-hint"><Info size={13} />
            {kind === 'promo' ? 'Several home cards show side by side; customers swipe through them.'
              : kind === 'popup' ? 'Each phone sees a pop-up once. Saving changes shows it again to everyone.'
                : 'Changes reach the app the next time a customer opens that screen.'}
          </p>
        </aside>
      </form>
    </Modal>
  );
};

export default PromoModal;
