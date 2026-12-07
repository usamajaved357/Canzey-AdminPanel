import React, { useState, useEffect } from 'react';
import { Users, Eye, AlertTriangle, ChevronDown, Check } from 'lucide-react';
import UserDetailsModal from './UserDetailsModal';
import Modal from '../../../components/ui/Modal';
import StatusBadge from '../../../components/ui/StatusBadge';

const ROLE_LABEL = { super_admin: 'Super admin', admin: 'Admin', manager: 'Manager', staff: 'Staff' };
const ROLE_TONE = { super_admin: 'rose', admin: 'violet', manager: 'blue', staff: 'grey' };

const UserManagement = ({ 
  allUsers = [], 
  loadingUsers = false, 
  onUserAction = () => {}, 
  getUserInitials = () => 'U',
  onRefreshUsers = () => {}
}) => {
  const [selectedUser, setSelectedUser] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(null);
  const [showConfirmDialog, setShowConfirmDialog] = useState(null);

  const statusOptions = [
    { value: 'approved', label: 'Approved', tone: 'green' },
    { value: 'pending', label: 'Pending', tone: 'amber' },
    { value: 'hold', label: 'Hold', tone: 'red' }
  ];

  // Add error boundary and debugging
  console.log('UserManagement props:', { allUsers, loadingUsers });

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (!event.target.closest('.status-dropdown-container')) {
        setShowStatusDropdown(null);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleViewDetails = (user) => {
    setSelectedUser(user);
    setShowDetailsModal(true);
    setShowStatusDropdown(null);
  };

  const handleStatusChange = (user, newStatus) => {
    console.log('🔄 handleStatusChange called:', {
      userId: user.id,
      currentStatus: user.status,
      newStatus: newStatus,
      userName: user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ')
    });

    if (user.status === newStatus) {
      console.log('⚠️ Status is the same, no change needed');
      setShowStatusDropdown(null);
      return;
    }

    const statusLabel = statusOptions.find(s => s.value === newStatus)?.label || newStatus;
    console.log('✅ Setting confirmation dialog:', { statusLabel });
    
    setShowConfirmDialog({
      user,
      action: newStatus,
      title: `Change Status to ${statusLabel}`,
      message: `Are you sure you want to change ${user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ')}'s status to ${statusLabel}?`
    });
    setShowStatusDropdown(null);
  };

  const getStatusInfo = (status) => {
    return statusOptions.find(s => s.value === status) || statusOptions[1]; // Default to pending
  };

  const confirmAction = async () => {
    if (showConfirmDialog) {
      console.log('🚀 confirmAction called:', {
        userId: showConfirmDialog.user.id,
        action: showConfirmDialog.action
      });
      
      try {
        await onUserAction(showConfirmDialog.user.id, showConfirmDialog.action);
        console.log('✅ onUserAction completed successfully');
        setShowConfirmDialog(null);
        onRefreshUsers();
        console.log('🔄 Refreshing users list...');
      } catch (error) {
        console.error('❌ Error in confirmAction:', error);
      }
    } else {
      console.log('⚠️ No confirmation dialog to process');
    }
  };

  const handleUpdateUser = (updatedUser) => {
    // Update the user in the list
    onRefreshUsers();
    setShowDetailsModal(false);
  };

  const userName = (u) => u.display_name || [u.first_name, u.last_name].filter(Boolean).join(' ');
  const visibleUsers = Array.isArray(allUsers) ? allUsers.filter(u => u && u.role !== 'admin') : [];

  return (
    <section className="cz-card">
      <div className="cz-card-head">
        <div>
          <h2 className="cz-card-title"><Users size={16} /> User management</h2>
          <div className="cz-cell-sub">Manage staff and manager accounts</div>
        </div>
      </div>

      {loadingUsers ? (
        <div className="cz-loading"><span className="cz-spinner" /> Loading users</div>
      ) : (!Array.isArray(allUsers) || visibleUsers.length === 0) ? (
        <div className="cz-empty">
          <Users />
          <span className="cz-empty-title">No users found</span>
          Staff and manager accounts appear here.
        </div>
      ) : (
        <div className="cz-table-wrap">
          <table className="cz-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th className="actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.map((userData) => (
                <tr key={userData.id}>
                  <td>
                    <div className="cz-cell-media">
                      <span className="cz-avatar">
                        {userData.avatar ? (
                          <img src={userData.avatar} alt="Avatar" />
                        ) : (
                          getUserInitials(userName(userData))
                        )}
                      </span>
                      <span className="cz-cell-main">
                        {userName(userData) || 'Unknown User'}
                      </span>
                    </div>
                  </td>
                  <td>
                    <StatusBadge tone={ROLE_TONE[userData.role] || 'grey'} label={ROLE_LABEL[userData.role] || userData.role} noDot />
                  </td>
                  <td>
                    <StatusBadge tone={getStatusInfo(userData.status).tone} label={getStatusInfo(userData.status).label} />
                  </td>
                  <td className="actions">
                    <button
                      type="button"
                      className="cz-btn cz-btn-ghost cz-btn-icon cz-btn-sm"
                      onClick={() => handleViewDetails(userData)}
                      title="View details"
                      aria-label="View details"
                    >
                      <Eye />
                    </button>
                    <div className="status-dropdown-container profile-dropdown">
                      <button
                        type="button"
                        className="cz-btn cz-btn-secondary cz-btn-sm"
                        aria-haspopup="menu"
                        aria-expanded={showStatusDropdown === userData.id}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          console.log('Status dropdown clicked for user:', userData.id, 'Current dropdown:', showStatusDropdown);
                          setShowStatusDropdown(showStatusDropdown === userData.id ? null : userData.id);
                        }}
                      >
                        <span>Set status</span>
                        <ChevronDown />
                      </button>

                      {showStatusDropdown === userData.id && (
                        <div className="profile-dropdown-menu" role="menu">
                          {statusOptions.map((option) => (
                            <button
                              type="button"
                              role="menuitem"
                              key={option.value}
                              className={`profile-dropdown-item${userData.status === option.value ? ' is-active' : ''}`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                console.log('🎯 Dropdown item clicked:', {
                                  optionValue: option.value,
                                  optionLabel: option.label,
                                  userId: userData.id,
                                  currentStatus: userData.status
                                });
                                handleStatusChange(userData, option.value);
                              }}
                            >
                              {option.label}
                              {userData.status === option.value && <Check />}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <Modal
          title={showConfirmDialog.title}
          size="narrow"
          onClose={() => setShowConfirmDialog(null)}
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowConfirmDialog(null)}
                className="cz-btn cz-btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAction}
                className="cz-btn cz-btn-primary"
              >
                Confirm
              </button>
            </>
          }
        >
          <div className="cz-alert tone-amber">
            <AlertTriangle />
            <span>{showConfirmDialog.message}</span>
          </div>
        </Modal>
      )}

      {/* User Details Modal */}
      <UserDetailsModal
        user={selectedUser}
        isOpen={showDetailsModal}
        onClose={() => setShowDetailsModal(false)}
        onUpdateUser={handleUpdateUser}
      />
    </section>
  );
};

export default UserManagement;
