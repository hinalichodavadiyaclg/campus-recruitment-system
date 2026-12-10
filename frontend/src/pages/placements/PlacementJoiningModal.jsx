import React, { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { placementService } from '../../services/placement.service.js';

export function PlacementJoiningModal({ isOpen, onClose, placement, onSuccess }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    joiningDate: new Date().toISOString().split('T')[0],
    joiningLocation: placement?.jobSnapshot?.location || '',
    joiningDesignation: placement?.offeredDesignation || placement?.jobSnapshot?.title || '',
    joiningNotes: ''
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
    if (!formData.joiningDate) {
      setError('Joining date is required.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        joiningDate: new Date(formData.joiningDate).toISOString(),
        joiningLocation: formData.joiningLocation.trim() || undefined,
        joiningDesignation: formData.joiningDesignation.trim() || undefined,
        joiningNotes: formData.joiningNotes.trim() || undefined
      };

      await placementService.recordJoining(placement._id, payload);
      toast.success('Candidate joining confirmed! Officially counted as placed.');
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to record joining.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Confirm Candidate Joining" maxWidth="560px">
      <form onSubmit={handleSubmit} className="placement-form">
        <div className="placement-candidate-summary">
          <div className="summary-item">
            <span className="summary-label">Placed Candidate</span>
            <strong className="summary-value">
              {placement.studentSnapshot?.firstName} {placement.studentSnapshot?.lastName} ({placement.studentSnapshot?.universityId})
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-label">Hiring Company</span>
            <strong className="summary-value">{placement.companySnapshot?.companyName}</strong>
          </div>
        </div>

        <div className="notice warn mb-4" style={{ marginTop: '12px' }}>
          <strong>Important:</strong> Recording a candidate as joined designates them as officially placed according to the institution's placement metrics.
        </div>

        {error && <div className="notice error mb-4">{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="joiningDate">
              Official Joining Date <span className="text-red-500">*</span>
            </label>
            <input
              id="joiningDate"
              name="joiningDate"
              type="date"
              required
              value={formData.joiningDate}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="joiningLocation">Reporting Location / Office</label>
            <input
              id="joiningLocation"
              name="joiningLocation"
              type="text"
              placeholder="e.g. Surat Development Center, Tower B"
              value={formData.joiningLocation}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="joiningDesignation">Final Joining Designation</label>
            <input
              id="joiningDesignation"
              name="joiningDesignation"
              type="text"
              placeholder="e.g. Associate Software Engineer"
              value={formData.joiningDesignation}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="joiningNotes">Onboarding Notes / Remarks</label>
            <textarea
              id="joiningNotes"
              name="joiningNotes"
              rows={3}
              placeholder="e.g. Induction completed, employee ID EMP-849 assigned, HR documentation submitted..."
              value={formData.joiningNotes}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: '24px' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={loading}>
            {loading ? 'Recording Joining…' : 'Confirm Joining (Mark Placed)'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
