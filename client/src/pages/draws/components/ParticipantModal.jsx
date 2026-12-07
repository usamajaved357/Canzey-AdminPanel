import { Trophy, CheckCircle, Download } from 'lucide-react';
import { IRAQ_TZ } from '../../../utils/time';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';

const ParticipantModal = ({ isOpen, onClose, draw, participants, loading, pickingWinner, onPickWinner, activeTab, formatDate }) => {
  if (!isOpen) return null;

  const exportCSV = () => {
    if (!participants.length) return;

    const headers = ['Ticket Number', 'Order Number', 'Customer Name', 'Email', 'Phone', 'Purchase Date', 'Source'];
    const rows = participants.map(t => [
      t.ticket_number  || '',
      t.order_number   || '',
      t.customer_name  || '',
      t.customer_email || '',
      t.customer_phone || '',
      t.created_at ? new Date(t.created_at).toLocaleString('en-US', { timeZone: IRAQ_TZ }) : '',
      t.source || 'purchase'
    ]);

    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    const safeName = `${draw?.product_name || 'draw'}_${draw?.campaign_title || ''}`.replace(/[^a-z0-9]/gi, '_');
    link.href     = url;
    link.download = `participants_${safeName}_${date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      title="Participants"
      size="wide"
      onClose={onClose}
      footer={
        <>
          {participants.length > 0 && (
            <button type="button" className="cz-btn cz-btn-secondary" onClick={exportCSV} title="Download all participants as CSV">
              <Download />
              Export CSV ({participants.length} tickets)
            </button>
          )}
          <button type="button" className="cz-btn cz-btn-secondary" onClick={onClose}>Close</button>
        </>
      }
    >
      <p className="draws-pool-meta">
        <span className="cz-cell-main">{draw?.product_name}</span> — {draw?.campaign_title}
        {participants.length > 0 && (
          <> · {participants.length} ticket{participants.length !== 1 ? 's' : ''} in the pool</>
        )}
      </p>

      {loading ? (
        <div className="cz-loading"><span className="cz-spinner" /> Loading participants</div>
      ) : participants.length === 0 ? (
        <div className="cz-empty">
          <Trophy />
          <span className="cz-empty-title">No tickets yet</span>
          No tickets sold for this prize yet.
        </div>
      ) : (
        <div className="cz-table-wrap draws-pool">
          <table className="cz-table">
            <thead>
              <tr>
                <th>Ticket</th>
                <th>Customer</th>
                <th>Contact</th>
                <th>Purchased</th>
                {activeTab === 'upcoming' && <th className="actions">Action</th>}
              </tr>
            </thead>
            <tbody>
              {participants.map((t) => (
                <tr key={t.id}>
                  <td>
                    <div className="cz-cell-main cz-mono">{t.ticket_number}</div>
                    <div className="cz-cell-sub">Order #{t.order_number}</div>
                    {t.source === 'donation' && (
                      <div className="draws-pool-badge"><StatusBadge status="donation" label="Donation" /></div>
                    )}
                  </td>
                  <td><span className="cz-cell-main">{t.customer_name}</span></td>
                  <td>
                    <div>{t.customer_email}</div>
                    <div className="cz-cell-sub">{t.customer_phone || 'No phone'}</div>
                  </td>
                  <td className="cz-num">{formatDate(t.created_at)}</td>
                  {activeTab === 'upcoming' && (
                    <td className="actions">
                      <button
                        type="button"
                        className="cz-btn cz-btn-primary cz-btn-sm"
                        onClick={() => onPickWinner(draw, t)}
                        disabled={pickingWinner}
                        title="Mark this ticket as winner"
                      >
                        {pickingWinner ? (
                          <span className="cz-spinner draws-btn-spinner" aria-label="Saving" />
                        ) : (
                          <><CheckCircle /> Pick as winner</>
                        )}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
};

export default ParticipantModal;
