import React from 'react';
import { Ticket, ChevronRight, Trophy, Shirt } from 'lucide-react';
import StatusBadge from '../../../components/ui/StatusBadge';

const DrawCard = ({ draw, activeTab, onViewParticipants, getImageUrl, formatDate }) => {
  const statusBadge = () => {
    if (activeTab === 'active') return <StatusBadge status="live" label="Live" />;
    if (activeTab === 'upcoming') return <StatusBadge status="ready_to_draw" label="Ready to draw" />;
    return <StatusBadge status="completed" label="Drawn" />;
  };

  const isSoldOut = draw.tickets_remaining !== undefined
    ? draw.tickets_remaining <= 0
    : draw.tickets_sold >= draw.tickets_required;

  const ticketsSold = draw.tickets_required - (draw.tickets_remaining ?? 0);
  const progressPct = draw.tickets_required > 0
    ? Math.min(100, Math.round((ticketsSold / draw.tickets_required) * 100))
    : 0;

  return (
    <article className="cz-card draws-card">
      <div className="draws-card-media">
        {draw.product_image
          ? <img src={getImageUrl(draw.product_image)} alt={draw.product_name} />
          : <span className="draws-card-noimg"><Shirt size={32} /></span>}
      </div>

      <div className="draws-card-body">
        <div className="cz-row draws-card-badges">
          {statusBadge()}
          {isSoldOut && activeTab !== 'past' && <StatusBadge tone="grey" label="Sold out" />}
        </div>

        <div>
          <div className="cz-cell-sub">{draw.campaign_title}</div>
          <h3 className="draws-card-title">{draw.product_name}</h3>
        </div>

        {/* Active / ready to draw */}
        {activeTab !== 'past' && (
          <>
            <div className="draws-card-progress">
              <div className="draws-card-progress-row">
                <span className="draws-ticket-line"><Ticket size={13} /> {ticketsSold} of {draw.tickets_required} shirts sold</span>
                <span className="cz-num">{progressPct}%</span>
              </div>
              <div className={`cz-progress${progressPct >= 100 ? '' : ' is-rose'}`}>
                <span style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <dl className="cz-kv draws-card-kv">
              <dt>Draw date</dt>
              <dd>
                {draw.draw_date
                  ? formatDate(draw.draw_date)
                  : <span className="cz-muted">{isSoldOut ? 'Set the draw date after sell-out' : 'After sell-out'}</span>}
              </dd>
            </dl>
          </>
        )}

        {/* Past winner */}
        {activeTab === 'past' && (
          <>
            <div className="draws-winner">
              <span className="cz-avatar">{draw.winner_name?.[0]?.toUpperCase() ?? '?'}</span>
              <div>
                <div className="cz-cell-main">{draw.winner_name ?? 'Unknown'}</div>
                <div className="cz-cell-sub draws-ticket-line">
                  <Trophy size={13} /> <span className="cz-mono">{draw.winner_ticket}</span>
                </div>
              </div>
            </div>

            <dl className="cz-kv draws-card-kv">
              <dt>Drawn</dt>
              <dd>{formatDate(draw.draw_completed_at)}</dd>
              {draw.draw_date && (
                <>
                  <dt>Scheduled</dt>
                  <dd>{formatDate(draw.draw_date)}</dd>
                </>
              )}
              <dt>Shirts</dt>
              <dd>{draw.tickets_required} allocated</dd>
            </dl>
          </>
        )}
      </div>

      {activeTab !== 'past' && (
        <div className="draws-card-foot">
          <button
            type="button"
            className={`cz-btn cz-btn-block ${activeTab === 'upcoming' ? 'cz-btn-primary' : 'cz-btn-secondary'}`}
            onClick={() => onViewParticipants(draw)}
          >
            {activeTab === 'upcoming' ? 'View tickets and pick winner' : 'View participants'}
            <ChevronRight />
          </button>
        </div>
      )}
    </article>
  );
};

export default DrawCard;
