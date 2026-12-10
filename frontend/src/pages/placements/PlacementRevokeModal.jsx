import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { placementService } from '../../services/placement.service.js';

export function PlacementRevokeModal({ isOpen, onClose, placement, onSuccess }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [revocationReason, setRevocationReason] = useState('');
  const [error, setError] = useState('');

  if (!isOpen || !placement) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!revocationReason.trim() || revocationReason.trim().length < 3) {
      setError('A valid revocation reason of at least 3 characters is required.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await placementService.revokeOffer(placement._id, {
        revocationReason: revocationReason.trim()
      });

      toast.success('Employment offer has been revoked.');
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to revoke offer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Revoke Employment Offer" maxWidth="520px">
      <form onSubmit={handleSubmit} className="placement-form">
        <div className="placement-candidate-summary">
          <div className="summary-item">
            <span className="summary-label">Candidate</span>
            <strong className="summary-value">
              {placement.studentSnapshot?.firstName} {placement.studentSnapshot?.lastName} ({placement.studentSnapshot?.universityId})
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-label">Designation / Role</span>
            <strong className="summary-value">{placement.offeredDesignation || placement.jobSnapshot?.title}</strong>
          </div>
        </div>

        <div className="notice error mb-4" style={{ marginTop: '12px' }}>
          <strong>Warning:</strong> Revoking an offer is a serious action. The candidate will be notified and the action will be permanently logged in the audit trail.
        </div>

        {error && <div className="notice error mb-4">{error}</div>}

        <div className="field">
          <label htmlFor="revocationReason">
            Reason for Revocation <span className="text-red-500">*</span>
          </label>
          <textarea
            id="revocationReason"
            rows={4}
            required
            placeholder="Please detail why this offer is being revoked (e.g. project cancellation, background check issue, candidate request)..."
            value={revocationReason}
            onChange={(e) => {
              setRevocationReason(e.target.value);
              setError('');
            }}
          />
        </div>

        <div className="modal-actions" style={{ marginTop: '24px' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" className="danger" disabled={loading}>
            {loading ? 'Revoking Offer…' : 'Revoke Offer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
