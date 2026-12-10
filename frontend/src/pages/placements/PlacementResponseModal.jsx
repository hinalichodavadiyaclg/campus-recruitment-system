import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { placementService } from '../../services/placement.service.js';
import { formatSalary, formatPlacementDate } from '../../utils/placement-helpers.js';
import { getAssetUrl } from '../../services/api.js';
import { ExternalLinkIcon } from '../../components/common/Icons.jsx';

export function PlacementResponseModal({ isOpen, onClose, placement, onSuccess }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [responseType, setResponseType] = useState('ACCEPTED');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  if (!isOpen || !placement) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      await placementService.respondToOffer(placement._id, {
        response: responseType,
        note: note.trim() || undefined
      });

      toast.success(
        responseType === 'ACCEPTED'
          ? 'Congratulations! You have accepted the employment offer.'
          : 'You have declined the employment offer.'
      );
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to submit response.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Respond to Employment Offer" maxWidth="540px">
      <form onSubmit={handleSubmit} className="placement-form">
        <div className="placement-offer-card">
          <div className="offer-header">
            <h4>{placement.companySnapshot?.companyName}</h4>
            <span className="offer-badge">{placement.offeredDesignation || placement.jobSnapshot?.title}</span>
          </div>
          <div className="offer-details-grid">
            <div>
              <span className="detail-label">Annual CTC</span>
              <strong className="detail-val">{formatSalary(placement.salary)}</strong>
            </div>
            {placement.offerDeadline && (
              <div>
                <span className="detail-label">Response Deadline</span>
                <strong className="detail-val">{formatPlacementDate(placement.offerDeadline)}</strong>
              </div>
            )}
          </div>
          {placement.offerLetterUrl && (
            <div className="mt-2 pt-2 border-t border-purple-200 flex justify-between items-center text-xs">
              <span className="font-semibold text-purple-900">Official Document:</span>
              <a
                href={placement.offerLetterUrl.startsWith('http') ? placement.offerLetterUrl : getAssetUrl(placement.offerLetterUrl)}
                target="_blank"
                rel="noreferrer"
                className="text-link flex items-center gap-1 font-bold"
              >
                <span>Download Offer Letter {placement.offerLetterFileName ? `(${placement.offerLetterFileName})` : ''}</span>
                <ExternalLinkIcon size={12} />
              </a>
            </div>
          )}
          {placement.offerTerms && (
            <div className="offer-terms-snippet">
              <span className="detail-label">Terms</span>
              <p>{placement.offerTerms}</p>
            </div>
          )}
        </div>

        {error && <div className="notice error mb-4">{error}</div>}

        <div className="field" style={{ marginTop: '16px' }}>
          <label>Your Decision <span className="text-red-500">*</span></label>
          <div className="response-radio-group">
            <label className={`radio-card ${responseType === 'ACCEPTED' ? 'selected-accept' : ''}`}>
              <input
                type="radio"
                name="responseType"
                value="ACCEPTED"
                checked={responseType === 'ACCEPTED'}
                onChange={() => setResponseType('ACCEPTED')}
              />
              <div className="radio-text">
                <strong>Accept Offer</strong>
                <span>I confirm that I agree to join this organization under the stated terms.</span>
              </div>
            </label>

            <label className={`radio-card ${responseType === 'DECLINED' ? 'selected-decline' : ''}`}>
              <input
                type="radio"
                name="responseType"
                value="DECLINED"
                checked={responseType === 'DECLINED'}
                onChange={() => setResponseType('DECLINED')}
              />
              <div className="radio-text">
                <strong>Decline Offer</strong>
                <span>I choose to decline this job offer (e.g. pursuing higher education or other opportunities).</span>
              </div>
            </label>
          </div>
        </div>

        <div className="field" style={{ marginTop: '16px' }}>
          <label htmlFor="studentNote">Optional Note to Recruiter & Placement Cell</label>
          <textarea
            id="studentNote"
            rows={3}
            placeholder={
              responseType === 'ACCEPTED'
                ? 'Thank you for this opportunity! Looking forward to joining...'
                : 'Reason for declining (e.g. pursuing higher studies)...'
            }
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="modal-actions" style={{ marginTop: '24px' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button
            type="submit"
            className={responseType === 'ACCEPTED' ? 'primary' : 'danger'}
            disabled={loading}
          >
            {loading ? 'Submitting…' : responseType === 'ACCEPTED' ? 'Accept Offer' : 'Decline Offer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
