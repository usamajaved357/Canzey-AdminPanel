import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Ticket, Package, Calendar, Award, Eye } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import Tabs from '../../components/ui/Tabs';
import Toast from '../../components/ui/Toast';
import { API_BASE_URL } from '../../config/api';
import TicketDetailsModal from './components/TicketDetailsModal';
import './Tickets.css';
import { IRAQ_TZ } from '../../utils/time';

const Tickets = () => {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchParams] = useSearchParams();
  // ?search= pre-fills the box (the Prizes page links here with the prize title)
  const [searchTerm, setSearchTerm] = useState(() => searchParams.get('search') || '');
  const [filterStatus, setFilterStatus] = useState('all');
  const [toast, setToast] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [stats, setStats] = useState({
    totalTickets: 0,
    activeTickets: 0,
    totalCampaigns: 0,
    winners: 0
  });

  useEffect(() => {
    fetchTickets();
  }, []);

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/tickets/admin/all`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await response.json();
      
      if (data.success) {
        setTickets(data.tickets || []);
        calculateStats(data.tickets || []);
      } else {
        setToast({ type: 'error', message: 'Failed to fetch tickets' });
      }
    } catch (error) {
      console.error('Error fetching tickets:', error);
      setToast({ type: 'error', message: 'Error loading tickets' });
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (ticketsData) => {
    const totalTickets = ticketsData.length;
    const activeTickets = ticketsData.filter(t => t.status === 'active').length;
    const uniqueCampaigns = new Set(ticketsData.map(t => t.campaign_id)).size;
    const winners = ticketsData.filter(t => t.is_winner).length;

    setStats({
      totalTickets,
      activeTickets,
      totalCampaigns: uniqueCampaigns,
      winners
    });
  };

  const handleMarkWinner = async (ticketId, isWinner) => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_BASE_URL}/api/tickets/admin/mark-winner/${ticketId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ is_winner: isWinner })
      });

      const data = await response.json();
      if (data.success) {
        // Update local state
        const updatedTickets = tickets.map(t => 
          t.id === ticketId ? { ...t, is_winner: isWinner, won_at: isWinner ? new Date().toISOString() : null } : t
        );
        setTickets(updatedTickets);
        calculateStats(updatedTickets);
        
        // Update selected ticket in modal if open
        if (selectedTicket && selectedTicket.id === ticketId) {
          setSelectedTicket({ ...selectedTicket, is_winner: isWinner, won_at: isWinner ? new Date().toISOString() : null });
        }

        setToast({ type: 'success', message: data.message });
      } else {
        setToast({ type: 'error', message: data.message });
      }
    } catch (error) {
      console.error('Error marking winner:', error);
      setToast({ type: 'error', message: 'Failed to update winner status' });
    }
  };

  const filteredTickets = tickets.filter(ticket => {
    const matchesSearch = 
      ticket.ticket_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.order_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.customer_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.campaign_title?.toLowerCase().includes(searchTerm.toLowerCase());
    
    let matchesFilter = true;
    if (filterStatus === 'winners') {
      matchesFilter = ticket.is_winner === 1 || ticket.is_winner === true;
    } else if (filterStatus !== 'all') {
      matchesFilter = ticket.status === filterStatus;
    }
    
    return matchesSearch && matchesFilter;
  });

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { timeZone: IRAQ_TZ, 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  return (
    <Layout>
      <div className="cz-page tickets-page">
        {toast && (
          <Toast
            message={toast.message}
            type={toast.type}
            onClose={() => setToast(null)}
          />
        )}

        <PageHeader
          title="Tickets"
          subtitle={`${stats.totalTickets} raffle tickets from prize T-shirt orders. Open a ticket to mark or remove a winner.`}
        />

        <div className="cz-stats">
          <div className="cz-stat">
            <span className="cz-stat-label"><Ticket /> Total tickets</span>
            <span className="cz-stat-value">{stats.totalTickets}</span>
            <span className="cz-stat-meta">Newest first, up to 100 loaded</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Award /> Winners</span>
            <span className="cz-stat-value">{stats.winners}</span>
            <span className="cz-stat-meta">Tickets marked as winner</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Package /> Prizes</span>
            <span className="cz-stat-value">{stats.totalCampaigns}</span>
            <span className="cz-stat-meta">With at least one ticket</span>
          </div>
          <div className="cz-stat">
            <span className="cz-stat-label"><Calendar /> Active tickets</span>
            <span className="cz-stat-value">{stats.activeTickets}</span>
            <span className="cz-stat-meta">Not used or expired</span>
          </div>
        </div>

        <div className="cz-card">
          <div className="cz-toolbar">
            <Tabs
              label="Filter tickets"
              value={filterStatus}
              onChange={setFilterStatus}
              items={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'winners', label: 'Winners' }, { value: 'expired', label: "Didn't win" }]}
            />
            <div className="cz-input-icon cz-grow">
              <Search />
              <input
                type="text"
                className="cz-input"
                placeholder="Search tickets, orders, customers, prizes"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <span className="cz-muted">{filteredTickets.length} shown</span>
          </div>

          {loading ? (
            <div className="cz-loading"><span className="cz-spinner" /> Loading tickets</div>
          ) : filteredTickets.length === 0 ? (
            <div className="cz-empty">
              <Ticket />
              <span className="cz-empty-title">No tickets found</span>
              Try a different search or filter.
            </div>
          ) : (
            <div className="cz-table-wrap">
              <table className="cz-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Prize</th>
                    <th>Customer</th>
                    <th>Order</th>
                    <th>Source</th>
                    <th>Result</th>
                    <th>Date</th>
                    <th className="actions"><span className="tickets-sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.map((ticket) => (
                    <tr key={ticket.id} className="is-clickable" onClick={() => setSelectedTicket(ticket)}>
                      <td><span className="cz-cell-main cz-mono">{ticket.ticket_number}</span></td>
                      <td>
                        <div className="cz-cell-main">{ticket.campaign_title}</div>
                        <div className="cz-cell-sub">Product <span className="cz-mono">{ticket.product_id || 'N/A'}</span></div>
                      </td>
                      <td>{ticket.customer_name}</td>
                      <td>
                        {ticket.order_id && ticket.order_number ? (
                          <Link
                            to={`/orders/${ticket.order_id}`}
                            className="cz-link cz-mono"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {ticket.order_number}
                          </Link>
                        ) : (
                          <span className="cz-mono cz-muted">{ticket.order_number || 'N/A'}</span>
                        )}
                      </td>
                      <td>
                        {ticket.source === 'donation'
                          ? <StatusBadge status="donation" label="Donation" />
                          : ticket.source
                            ? <StatusBadge status={ticket.source} tone="grey" />
                            : <span className="cz-muted">—</span>}
                      </td>
                      <td>
                        {ticket.is_winner
                          ? <StatusBadge status="winner" label="Winner" />
                          : <StatusBadge status={ticket.status} label={ticket.status === 'expired' ? "Didn't win" : undefined} />}
                      </td>
                      <td className="cz-num">{formatDate(ticket.created_at)}</td>
                      <td className="actions">
                        <button
                          type="button"
                          className="cz-btn cz-btn-ghost cz-btn-sm"
                          onClick={(e) => { e.stopPropagation(); setSelectedTicket(ticket); }}
                        >
                          <Eye /> Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {selectedTicket && (
          <TicketDetailsModal
            ticket={selectedTicket}
            onClose={() => setSelectedTicket(null)}
            onMarkWinner={handleMarkWinner}
          />
        )}
      </div>
    </Layout>
  );
};

export default Tickets;
