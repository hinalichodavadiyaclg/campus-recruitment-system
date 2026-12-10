import React, { useState, useRef } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { placementService } from '../../services/placement.service.js';
import {
  UploadIcon,
  DocumentIcon,
  TrashIcon,
  AlertCircleIcon
} from '../../components/common/Icons.jsx';

function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PlacementOfferModal({ isOpen, onClose, placement, onSuccess }) {
  const { toast } = useToast();
  const fileInputRef = useRef(null);

  const [loading, setLoading] = useState(false);
  const [fileUploading, setFileUploading] = useState(false);
  const [error, setError] = useState('');
  const [uploadError, setUploadError] = useState('');

  const [formData, setFormData] = useState({
    offeredDesignation: placement?.jobSnapshot?.title || '',
    salary: placement?.salary || placement?.jobSnapshot?.compensation?.ctc || '',
    offerDeadline: '',
    offerLetterUrl: placement?.offerLetterUrl || '',
    offerLetterFileName: placement?.offerLetterFileName || '',
    offerLetterFileSize: placement?.offerLetterFileSize || null,
    offerTerms: '',
    note: ''
  });

  const [uploadedFile, setUploadedFile] = useState(
    placement?.offerLetterUrl
      ? {
          name: placement.offerLetterFileName || 'Offer_Letter.pdf',
          size: placement.offerLetterFileSize || null,
          url: placement.offerLetterUrl
        }
      : null
  );

  if (!isOpen || !placement) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const processFileUpload = async (file) => {
    if (!file) return;

    const validExtensions = ['.pdf', '.doc', '.docx'];
    const fileName = file.name.toLowerCase();
    const isValidExt = validExtensions.some((ext) => fileName.endsWith(ext));

    if (!isValidExt) {
      setUploadError('Please select a PDF or Word document (.pdf, .doc, .docx).');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File size exceeds maximum limit of 10MB.');
      return;
    }

    setUploadError('');
    setFileUploading(true);

    try {
      const uploadData = new FormData();
      uploadData.append('file', file);

      const res = await placementService.uploadOfferLetter(uploadData);
      const data = res?.data || res;

      setUploadedFile({
        name: data.fileName || file.name,
        size: data.fileSize || file.size,
        url: data.url
      });

      setFormData((prev) => ({
        ...prev,
        offerLetterUrl: data.url,
        offerLetterFileName: data.fileName || file.name,
        offerLetterFileSize: data.fileSize || file.size
      }));

      toast.success(`Offer letter attached.`);
    } catch (err) {
      setUploadError(err.message || 'Failed to upload document.');
      toast.error(err.message || 'Upload failed.');
    } finally {
      setFileUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      processFileUpload(file);
    }
  };

  const handleRemoveFile = () => {
    setUploadedFile(null);
    setUploadError('');
    setFormData((prev) => ({
      ...prev,
      offerLetterUrl: '',
      offerLetterFileName: '',
      offerLetterFileSize: null
    }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.offeredDesignation.trim()) {
      setError('Offered designation is required.');
      return;
    }
    if (formData.salary === '' || Number(formData.salary) < 0) {
      setError('Please provide a valid annual salary in INR.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const payload = {
        offeredDesignation: formData.offeredDesignation.trim(),
        salary: Number(formData.salary),
        offerDeadline: formData.offerDeadline ? new Date(formData.offerDeadline).toISOString() : null,
        offerLetterUrl: formData.offerLetterUrl.trim() || null,
        offerLetterFileName: formData.offerLetterFileName?.trim() || null,
        offerLetterFileSize: formData.offerLetterFileSize || null,
        offerTerms: formData.offerTerms.trim() || null,
        note: formData.note.trim() || undefined
      };

      await placementService.issueOffer(placement._id, payload);
      toast.success('Employment offer extended successfully.');
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to extend offer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Extend Employment Offer" maxWidth="560px">
      <form onSubmit={handleSubmit} className="placement-form">
        <div className="placement-candidate-summary">
          <div className="summary-item">
            <span className="summary-label">Candidate</span>
            <strong className="summary-value">
              {placement.studentSnapshot?.firstName} {placement.studentSnapshot?.lastName} ({placement.studentSnapshot?.universityId})
            </strong>
          </div>
          <div className="summary-item">
            <span className="summary-label">Company</span>
            <strong className="summary-value">{placement.companySnapshot?.companyName}</strong>
          </div>
        </div>

        {error && <div className="notice error mb-4">{error}</div>}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="offeredDesignation">
              Offered Designation <span className="text-red-500">*</span>
            </label>
            <input
              id="offeredDesignation"
              name="offeredDesignation"
              type="text"
              required
              placeholder="e.g. Associate Software Engineer"
              value={formData.offeredDesignation}
              onChange={handleChange}
            />
          </div>

          <div className="field">
            <label htmlFor="salary">
              Annual Salary / CTC (in ₹ INR) <span className="text-red-500">*</span>
            </label>
            <input
              id="salary"
              name="salary"
              type="number"
              min="0"
              required
              placeholder="e.g. 850000"
              value={formData.salary}
              onChange={handleChange}
            />
          </div>

          <div className="field full-width-field">
            <label htmlFor="offerDeadline">Offer Response Deadline</label>
            <input
              id="offerDeadline"
              name="offerDeadline"
              type="date"
              value={formData.offerDeadline}
              onChange={handleChange}
            />
          </div>

          {/* Clean, Compact Offer Letter Upload */}
          <div className="field full-width-field">
            <label htmlFor="offerLetterUpload">Offer Letter</label>

            <input
              ref={fileInputRef}
              id="offerLetterUpload"
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            <div className="clean-upload-row">
              <button
                type="button"
                className="secondary upload-browse-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={fileUploading}
              >
                <UploadIcon size={15} />
                <span>{fileUploading ? 'Uploading…' : uploadedFile ? 'Change File' : 'Upload File'}</span>
              </button>

              <div className="clean-upload-status">
                {uploadedFile ? (
                  <div className="uploaded-file-pill">
                    <DocumentIcon size={15} color="#087c91" />
                    <span className="file-name" title={uploadedFile.name}>{uploadedFile.name}</span>
                    {uploadedFile.size && (
                      <span className="file-size">({formatFileSize(uploadedFile.size)})</span>
                    )}
                    <button
                      type="button"
                      className="file-remove-cross"
                      onClick={handleRemoveFile}
                      title="Remove file"
                    >
                      <TrashIcon size={13} />
                    </button>
                  </div>
                ) : (
                  <span className="no-file-text">No file chosen</span>
                )}
              </div>
            </div>

            {uploadError && (
              <div className="text-xs text-red-600 flex items-center gap-1 mt-1.5">
                <AlertCircleIcon size={13} />
                <span>{uploadError}</span>
              </div>
            )}
          </div>

          <div className="field full-width-field">
            <label htmlFor="offerTerms">Offer Terms & Conditions</label>
            <textarea
              id="offerTerms"
              name="offerTerms"
              rows={3}
              placeholder="Enter terms & conditions (optional)"
              value={formData.offerTerms}
              onChange={handleChange}
            />
          </div>

          <div className="field full-width-field">
            <label htmlFor="note">Internal / Candidate Note</label>
            <input
              id="note"
              name="note"
              type="text"
              placeholder="Enter note (optional)"
              value={formData.note}
              onChange={handleChange}
            />
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: '20px' }}>
          <button type="button" className="ghost" onClick={onClose} disabled={loading || fileUploading}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={loading || fileUploading}>
            {loading ? 'Extending Offer…' : 'Extend Offer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
