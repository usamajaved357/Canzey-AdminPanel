import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Trophy, Ticket } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import DrawCard from './components/DrawCard';
import ParticipantModal from './components/ParticipantModal';
import './Draws.css';
import { IRAQ_TZ } from '../../utils/time';

const TAB_LABELS = { active: 'Active', upcoming: 'Ready to draw', past: 'Past results' };
const EMPTY_TEXT = {
  active: 'Prizes that are still selling shirts appear here.',
  upcoming: 'Prizes appear here once all their shirts are sold.',
  past: 'Drawn prizes and their winners appear here.',
};

const Draws = () => {
  const [activeTab, setActiveTab] = useState('active');
  const [draws, setDraws] = useState({ upcoming: [], active: [], past: [] });
  const [loading, setLoading] = useState(true);
  const [selectedDraw, setSelectedDraw] = useState(null);
  const [ticketPool, setTicketPool] = useState([]);
  const [loadingPool, setLoadingPool] = useState(false);
  const [showPoolModal, setShowPoolModal] = useState(false);
  const [pickingWinner, setPickingWinner] = useState(false);
  const [winnerResult, setWinnerResult] = useState(null);

  useEffect(() => {
    fetchDraws();
  }, []);

  const fetchDraws = async () => {
    try {
      const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/admin/draws`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (response.data.success) {
        setDraws({
          upcoming: response.data.upcoming || [],
          active: response.data.active || [],
          past: response.data.past || []
        });
      }
    } catch (error) {
      console.error('Error fetching draws:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleViewParticipants = async (draw) => {
    setLoadingPool(true);
    setSelectedDraw(draw);
    setShowPoolModal(true);
    setTicketPool([]);
    try {
      const url = `${import.meta.env.VITE_API_URL}/api/admin/draws/pool/${draw.product_id}/${draw.campaign_id}`;
      const response = await axios.get(url, {
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
      });
      if (response.data.success) {
        setTicketPool(response.data.tickets);
      }
    } catch (error) {
      console.error('Error fetching ticket pool:', error);
    } finally {
      setLoadingPool(false);
    }
  };

  // Mark a SPECIFIC ticket as winner — called when admin clicks "Pick as winner" on a row
  const onPickWinner = async (draw, ticket) => {
    if (!window.confirm(`Mark "${ticket.customer_name}" (${ticket.ticket_number}) as the winner for "${draw.product_name}"?`)) return;

    setPickingWinner(true);
    try {
      await axios.post(
        `${import.meta.env.VITE_API_URL}/api/tickets/admin/mark-winner/${ticket.id}`,
        { is_winner: true },
        { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } }
      );

      setShowPoolModal(false);
      setWinnerResult({ winner: ticket, draw });

      await fetchDraws();
      setTimeout(() => setActiveTab('past'), 500);

    } catch (error) {
      console.error('Error marking winner:', error);
      alert('Failed to mark winner. Please try again.');
    } finally {
      setPickingWinner(false);
    }
  };


  const getImageUrl = (url) => {
    if (!url) return '/favicon.svg'; // no product photo: show the Canzey mark instead of a dead placeholder service
    if (url.startsWith('http')) return url;
    return `${import.meta.env.VITE_API_URL}${url}`;
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'Not Set';
    return new Date(dateString).toLocaleDateString('en-US', { timeZone: IRAQ_TZ,
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  };

  const header = (
    <PageHeader
      title="Draws"
      subtitle="Prizes that are selling, ready to draw, and already drawn. Times are Iraq time."
    />
  );

  if (loading) {
    return (
      <Layout>
        <div className="cz-page draws-page">
          {header}
          <div className="cz-card">
            <div className="cz-loading"><span className="cz-spinner" /> Loading draws</div>
          </div>
        </div>
      </Layout>
    );
  }

  const currentList = activeTab === 'active' ? draws.active :
                     activeTab === 'upcoming' ? draws.upcoming :
                     draws.past;

  return (
    <Layout>
      <div className="cz-page draws-page">
        {header}

        {draws.upcoming.length > 0 && (() => {
          const next = draws.upcoming[0];
          return (
            <section className="draws-spotlight">
              <span className="draws-spotlight-tile"><Trophy size={28} /></span>
              <div className="draws-spotlight-text">
                <span className="draws-spotlight-tag">Ready to draw{draws.upcoming.length > 1 ? ` · ${draws.upcoming.length} prizes waiting` : ''}</span>
                <h2>{next.campaign_title || next.product_name}</h2>
                <p>
                  {next.tickets_required} of {next.tickets_required} {next.product_name} shirts sold
                  {next.draw_date ? ` · draw set for ${formatDate(next.draw_date)}` : ' · set a draw date on the product'}
                </p>
              </div>
              <button type="button" className="cz-btn draws-spotlight-btn" onClick={() => handleViewParticipants(next)}>
                View tickets and pick the winner
              </button>
            </section>
          );
        })()}

        <div className="draws-tabs-row">
          <div className="cz-tabs" role="tablist">
            {['active', 'upcoming', 'past'].map(tab => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                className={`cz-tab${activeTab === tab ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {TAB_LABELS[tab]}
                <span className="cz-count">{draws[tab].length}</span>
              </button>
            ))}
          </div>
        </div>

        {currentList.length === 0 ? (
          <div className="cz-card">
            <div className="cz-empty">
              <Trophy />
              <span className="cz-empty-title">No {TAB_LABELS[activeTab].toLowerCase()} draws</span>
              {EMPTY_TEXT[activeTab]}
            </div>
          </div>
        ) : (
          <div className="cz-card-grid">
            {currentList.map((draw) => (
              <DrawCard
                key={`${draw.product_id}-${draw.campaign_id}`}
                draw={draw}
                activeTab={activeTab}
                onViewParticipants={handleViewParticipants}
                getImageUrl={getImageUrl}
                formatDate={formatDate}
              />
            ))}
          </div>
        )}

        <ParticipantModal
          isOpen={showPoolModal}
          onClose={() => setShowPoolModal(false)}
          draw={selectedDraw}
          participants={ticketPool}
          loading={loadingPool}
          pickingWinner={pickingWinner}
          onPickWinner={onPickWinner}
          activeTab={activeTab}
          formatDate={formatDate}
        />

        {/* Winner result */}
        {winnerResult && (
          <Modal
            title="Winner picked"
            size="narrow"
            onClose={() => setWinnerResult(null)}
            footer={
              <button type="button" className="cz-btn cz-btn-primary" onClick={() => setWinnerResult(null)}>
                View past results
              </button>
            }
          >
            <div className="draws-result">
              <img
                className="draws-result-img"
                src={getImageUrl(winnerResult.draw.product_image)}
                alt={winnerResult.draw.product_name}
              />
              <div>
                <div className="cz-cell-sub">{winnerResult.draw.campaign_title}</div>
                <div className="cz-cell-main">{winnerResult.draw.product_name}</div>
              </div>
              <div className="draws-winner">
                <span className="cz-avatar">{winnerResult.winner.customer_name?.[0]?.toUpperCase()}</span>
                <div>
                  <div className="cz-cell-main">{winnerResult.winner.customer_name}</div>
                  <div className="cz-cell-sub draws-ticket-line">
                    <Ticket size={13} /> <span className="cz-mono">{winnerResult.winner.ticket_number}</span>
                  </div>
                </div>
              </div>
              <p className="cz-muted draws-result-note">
                The winning ticket is saved. Contact the winner to arrange prize delivery.
              </p>
            </div>
          </Modal>
        )}
      </div>
    </Layout>
  );
};

export default Draws;
