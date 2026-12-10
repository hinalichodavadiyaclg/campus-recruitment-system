import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { placementService } from '../../services/placement.service.js';

export function PlacementCorrectionModal({ isOpen, onClose, placement, onSuccess }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    status: placement?.status || 'SELECTED',
    offeredDesignation: placement?.offeredDesignation || '',
    salary: placement?.salary ?? '',
    joiningDate: placement?.joiningDate ? new Date(placement.joiningDate).toISOString().split('T')[0] : '',
    correctionReason: ''
  });
  const [error, setError] = useState('');

  if (!isOpen || !placement) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.correctionReason.trim() || formData.correctionReason.trim().length < 3) {
      setError('A documented correction reason of at least 3 characters is mandatory.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        correctionReason: formData.correctionReason.trim()
      };

      if (formData.status && formData.status !== placement.status) {
        payload.status = formData.status;
      }
      if (formData.offeredDesignation.trim()) {
        payload.offeredDesignation = formData.offeredDesignation.trim();
      }
      if (formData.salary !== '' && !isNaN(Number(formData.salary))) {
        payload.salary = Number(formData.salary);
      }
      if (formData.joiningDate) {
        payload.joiningDate = new Date(formData.joiningDate).toISOString();
      }

      await placementService.adminCorrection(placement._id, payload);
      toast.success('Administrative correction applied and logged successfully.');
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to apply correction.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Administrative Placement Correction" maxWidth="580px">
      <form onSubmit={handleSubmit} className="placement-form">
        <div className="placement-candidate-summary">
          <div className="summary-item">
            <span className="summary-label">Placement ID</span>
            <strong className="summary-value">{placement.placementId}</strong>
          </div>
          <div className="summary-item">
            <span className="summary-label">Candidate</span>
            <strong className="summary-value">
              {placement.studentSnapshot?.firstName} {placement.studentSnapshot?.lastName}
            </strong>
          </div>
        </div>

        <div className="notice warn mb-4" style={{ marginTop: '12px' }}>
          <strong>Controlled Oversight:</strong> This administrative correction overrides field values for data cleansing and reporting accuracy. An immutable audit entry is appended.
        </div>

        {error && <div className="notice error mb-4">{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="correctionStatus">Lifecycle Status Override</label>
            <select
              id="correctionStatus"
              name="status"
              value={formData.status}
              onChange={handleChange}
            >
              <option value="SELECTED">SELECTED (Selection Recorded)</option>
              <option value="OFFERED">OFFERED (Offer Extended)</option>
              <option value="ACCEPTED">ACCEPTED (Offer Accepted)</option>
              <option value="OFFER_DECLINED">OFFER_DECLINED (Offer Declined)</option>
              <option value="JOINED">JOINED (Actually Placed)</option>
              <option value="OFFER_REVOKED">OFFER_REVOKED (Offer Revoked)</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="correctionDesignation">Corrected Offered Designation</label>
            <input
              id="correctionDesignation"
              name="offeredDesignation"
              type="text"
              placeholder="e.g. Associate Software Engineer"
              value={formData.offeredDesignation}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="correctionSalary">Corrected Salary / CTC (₹)</label>
            <input
              id="correctionSalary"
              name="salary"
              type="number"
              min="0"
              placeholder="e.g. 850000"
              value={formData.salary}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="correctionJoiningDate">Corrected Joining Date</label>
            <input
              id="correctionJoiningDate"
              name="joiningDate"
              type="date"
              value={formData.joiningDate}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="correctionReason">
              Mandatory Correction Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id="correctionReason"
              name="correctionReason"
              rows={3}
              required
              placeholder="Explain the necessity for this correction (e.g. typo in company offer letter, corrected package increment, administrative resolution)..."
              value={formData.correctionReason}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: '24px' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={loading}>
            {loading ? 'Applying Correction…' : 'Apply Administrative Correction'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
