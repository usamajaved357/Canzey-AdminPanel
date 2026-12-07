import React, { useState } from 'react';
import { X, Award, CheckCircle } from 'lucide-react';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';
import { IRAQ_TZ } from '../../../utils/time';

const TicketDetailsModal = ({ ticket, onClose, onMarkWinner }) => {
  const [processing, setProcessing] = useState(false);

  if (!ticket) return null;

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('en-US', { timeZone: IRAQ_TZ,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleToggleWinner = async () => {
    const question = ticket.is_winner
      ? `Remove winner status from ticket ${ticket.ticket_number || ticket.id}? The customer will no longer show as the winner.`
      : `Mark ticket ${ticket.ticket_number || ticket.id} as the winner?`;
    if (!window.confirm(question)) return;
    setProcessing(true);
    await onMarkWinner(ticket.id, !ticket.is_winner);
    setProcessing(false);
  };

  return (
    <Modal
      title="Ticket details"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
          <button
            type="button"
            className={`cz-btn ${ticket.is_winner ? 'cz-btn-danger' : 'cz-btn-primary'}`}
            onClick={handleToggleWinner}
            disabled={processing}
          >
            {processing ? (
              <span className={`cz-spinner tickets-btn-spinner${ticket.is_winner ? '' : ' is-light'}`} aria-label="Saving" />
            ) : ticket.is_winner ? (
              <><X /> Remove winner status</>
            ) : (
              <><CheckCircle /> Mark as winner</>
            )}
          </button>
        </>
      }
    >
      <div className="tickets-summary">
        <div>
          <div className="tickets-summary-number cz-mono">{ticket.ticket_number}</div>
          <div className="cz-cell-sub">Issued on {formatDate(ticket.created_at)}</div>
        </div>
        {ticket.is_winner
          ? <StatusBadge status="winner" label="Winner" icon={Award} />
          : <StatusBadge status={ticket.status} />}
      </div>

      <div className="tickets-sections">
        <section className="tickets-section">
          <h3 className="cz-section-title">Prize</h3>
          <dl className="cz-kv">
            <dt>Prize</dt>
            <dd>{ticket.campaign_title || 'N/A'}</dd>
            <dt>Prize ID</dt>
            <dd className="cz-mono">#{ticket.campaign_id}</dd>
            <dt>Product ID</dt>
            <dd className="cz-mono">{ticket.product_id || 'N/A'}</dd>
          </dl>
        </section>

        <section className="tickets-section">
          <h3 className="cz-section-title">Customer</h3>
          <dl className="cz-kv">
            <dt>Name</dt>
            <dd>{ticket.customer_name}</dd>
            <dt>Email</dt>
            <dd>{ticket.customer_email || 'N/A'}</dd>
            <dt>Customer ID</dt>
            <dd className="cz-mono">#{ticket.customer_id}</dd>
          </dl>
        </section>

        <section className="tickets-section">
          <h3 className="cz-section-title">Transaction</h3>
          <dl className="cz-kv">
            <dt>Order number</dt>
            <dd className="cz-mono">{ticket.order_number || 'Internal'}</dd>
            <dt>Purchase price</dt>
            <dd className="cz-num">IQD {Number(ticket.total_price || 0).toLocaleString()}</dd>
            <dt>Source</dt>
            <dd>
              {ticket.source === 'donation'
                ? <StatusBadge status="donation" label="Donation" />
                : <span className="tickets-cap">{ticket.source || 'N/A'}</span>}
            </dd>
          </dl>
        </section>

        {!!ticket.is_winner && (
          <section className="tickets-section">
            <h3 className="cz-section-title">Winner</h3>
            <dl className="cz-kv">
              <dt>Won at</dt>
              <dd>{formatDate(ticket.won_at)}</dd>
            </dl>
          </section>
        )}
      </div>
    </Modal>
  );
};

export default TicketDetailsModal;
