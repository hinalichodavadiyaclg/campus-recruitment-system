import React, { useState, useEffect } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { placementService } from '../../services/placement.service.js';
import { getAssetUrl } from '../../services/api.js';
import {
  PLACEMENT_STATUS_CONFIG,
  formatSalary,
  formatPlacementDate,
  formatPlacementDateTime
} from '../../utils/placement-helpers.js';
import {
  UserIcon,
  BuildingIcon,
  BriefcaseIcon,
  AwardIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  EditIcon,
  XIcon
} from '../../components/common/Icons.jsx';

export function PlacementDetailsModal({
  isOpen,
  onClose,
  placementId,
  initialPlacement = null,
  user,
  role,
  onActionTrigger
}) {
  const [placement, setPlacement] = useState(initialPlacement);
  const [loading, setLoading] = useState(!initialPlacement);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'history'

  const isStudent = user?.userType === 'STUDENT' || role?.id === 'ROLE_STUDENT' || user?.roleId === 'ROLE_STUDENT';
  const isCompany = user?.userType === 'COMPANY' || role?.id === 'ROLE_COMPANY' || user?.roleId === 'ROLE_COMPANY';
  const isPlacementHead = role?.id === 'ROLE_PLACEMENT_HEAD' || user?.roleId === 'ROLE_PLACEMENT_HEAD';
  const isSuperAdmin = role?.id === 'ROLE_SUPER_ADMIN' || user?.roleId === 'ROLE_SUPER_ADMIN';
  const isCoordinator = role?.id === 'ROLE_PLACEMENT_COORDINATOR' || user?.roleId === 'ROLE_PLACEMENT_COORDINATOR';
  const isStaff = isPlacementHead || isSuperAdmin || isCoordinator;

  useEffect(() => {
    if (initialPlacement) {
      setPlacement(initialPlacement);
    }
  }, [initialPlacement]);

  useEffect(() => {
    if (!isOpen || !placementId) return;

    let isMounted = true;
    if (!initialPlacement && !placement) {
      setLoading(true);
    }
    setError('');

    placementService
      .getPlacementById(placementId)
      .then((data) => {
        if (isMounted) {
          setPlacement(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Failed to load placement details.');
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, placementId]);

  if (!isOpen) return null;

  const displayPlacementId =
    placement?.placementId ||
    initialPlacement?.placementId ||
    (typeof placementId === 'string' && placementId.startsWith('PLAC') ? placementId : '') ||
    'PLAC-0001';

  const statusConfig = placement ? PLACEMENT_STATUS_CONFIG[placement.status] || {} : {};
  const student = placement?.studentSnapshot || {};
  const company = placement?.companySnapshot || {};
  const job = placement?.jobSnapshot || {};

  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="840px">
      {/* Dedicated Placement Record Header */}
      <div className="placement-modal-header">
        <div className="placement-modal-header-left">
          <div className="placement-modal-icon-badge">
            <AwardIcon size={20} color="var(--teal, #087c91)" />
          </div>
          <div>
            <h2 className="placement-modal-title">
              Placement Record — {displayPlacementId}
            </h2>
            <p className="placement-modal-subtitle">
              Official candidate placement, offer lifecycle, and joining verification record
            </p>
          </div>
        </div>
        <button
          type="button"
          className="modal-close-icon-btn ghost"
          onClick={onClose}
          aria-label="Close modal"
          title="Close (Esc)"
        >
          <XIcon size={18} />
        </button>
      </div>

      {loading && !placement ? (
        <div className="placement-loading-box">
          <div className="spinner" />
          <p>Loading placement details and verification audit trail…</p>
        </div>
      ) : error && !placement ? (
        <div className="notice error">{error}</div>
      ) : placement ? (
        <div className="placement-details-wrapper">
          {/* Header Status Banner */}
          <div className="placement-header-banner" style={{ borderLeft: `5px solid ${statusConfig.color || '#087c91'}` }}>
            <div className="banner-left">
              <span className={`placement-badge ${statusConfig.badgeClass || ''}`}>
                {statusConfig.label || placement.status}
              </span>
              <span className="banner-meta">
                Selected: <strong>{formatPlacementDate(placement.selectionDate)}</strong>
              </span>
              {placement.isJoined && (
                <span className="banner-joined-pill">
                  <CheckCircleIcon size={14} color="#0d9488" /> Officially Placed (Joined)
                </span>
              )}
            </div>
            <div className="banner-right">
              <span className="banner-id">{placement.placementId}</span>
              <span className="banner-attempt">Attempt #{placement.attemptNumber}</span>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="placement-tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
              onClick={() => setActiveTab('overview')}
            >
              Overview & Details
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
              onClick={() => setActiveTab('history')}
            >
              Audit Trail & History ({placement.history?.length || 0})
            </button>
          </div>

          {activeTab === 'overview' ? (
            <div className="placement-grid">
              {/* Candidate Information Card */}
              <div className="placement-card">
                <div className="card-head">
                  <UserIcon size={18} color="#087c91" />
                  <h4>Candidate Information</h4>
                </div>
                <div className="card-body">
                  <div className="kv-row">
                    <span className="kv-key">Full Name</span>
                    <span className="kv-val font-semibold">{student.firstName} {student.lastName}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">University ID</span>
                    <span className="kv-val font-mono">{student.universityId || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Department</span>
                    <span className="kv-val">{student.department || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Course / Branch</span>
                    <span className="kv-val">{student.branch || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Passing Batch</span>
                    <span className="kv-val">{student.passingYear || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">CGPA</span>
                    <span className="kv-val">{student.cgpa !== null && student.cgpa !== undefined ? student.cgpa : '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Email</span>
                    <span className="kv-val">{student.email || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Mobile</span>
                    <span className="kv-val">{student.mobileNumber || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Company & Job Card */}
              <div className="placement-card">
                <div className="card-head">
                  <BuildingIcon size={18} color="#087c91" />
                  <h4>Company & Position</h4>
                </div>
                <div className="card-body">
                  <div className="kv-row">
                    <span className="kv-key">Company</span>
                    <span className="kv-val font-semibold">{company.companyName}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Company ID</span>
                    <span className="kv-val font-mono">{company.companyId || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Industry Type</span>
                    <span className="kv-val">{company.industryType || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Applied Job Title</span>
                    <span className="kv-val font-semibold">{job.title}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Job ID</span>
                    <span className="kv-val font-mono">{job.jobId || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Work Mode</span>
                    <span className="kv-val">{job.workMode || '-'}</span>
                  </div>
                  <div className="kv-row">
                    <span className="kv-key">Location</span>
                    <span className="kv-val">{job.location || '-'}</span>
                  </div>
                </div>
              </div>

              {/* Offer Details Card */}
              <div className="placement-card full-width">
                <div className="card-head">
                  <AwardIcon size={18} color="#7c3aed" />
                  <h4>Employment Offer Details</h4>
                </div>
                <div className="card-body">
                  {placement.status === 'SELECTED' ? (
                    <div className="empty-section-notice">
                      <ClockIcon size={16} />
                      <span>Candidate selected. Employment offer has not been extended yet.</span>
                    </div>
                  ) : (
                    <div className="offer-grid-fields">
                      <div className="kv-row">
                        <span className="kv-key">Offered Role</span>
                        <span className="kv-val font-semibold text-teal">{placement.offeredDesignation || '-'}</span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Annual Salary / CTC</span>
                        <span className="kv-val font-bold text-lg text-green-700">{formatSalary(placement.salary)}</span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Offer Extended On</span>
                        <span className="kv-val">{formatPlacementDate(placement.offerDate)}</span>
                      </div>
                      <div className="kv-row">
                        <span className="kv-key">Response Deadline</span>
                        <span className="kv-val">{formatPlacementDate(placement.offerDeadline)}</span>
                      </div>
                      {placement.offerLetterUrl && (
                        <div className="kv-row">
                          <span className="kv-key">Offer Letter</span>
                          <span className="kv-val">
                            <a
                              href={placement.offerLetterUrl.startsWith('http') ? placement.offerLetterUrl : getAssetUrl(placement.offerLetterUrl)}
                              target="_blank"
                              rel="noreferrer"
                              className="text-link flex items-center gap-1"
                            >
                              <span>View Offer Letter {placement.offerLetterFileName ? `(${placement.offerLetterFileName})` : ''}</span>
                              <ExternalLinkIcon size={14} />
                            </a>
                          </span>
                        </div>
                      )}
                      {placement.offerTerms && (
                        <div className="kv-row full-width-field">
                          <span className="kv-key">Terms & Conditions</span>
                          <p className="kv-val-box">{placement.offerTerms}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Candidate Decision & Joining Card */}
              <div className="placement-card full-width">
                <div className="card-head">
                  <CheckCircleIcon size={18} color="#16a34a" />
                  <h4>Candidate Response & Official Joining</h4>
                </div>
                <div className="card-body">
                  <div className="offer-grid-fields">
                    <div className="kv-row">
                      <span className="kv-key">Candidate Response</span>
                      <span className="kv-val">
                        {placement.studentResponse === 'ACCEPTED' ? (
                          <span className="badge-pill bg-green-100 text-green-800 font-semibold">Accepted</span>
                        ) : placement.studentResponse === 'DECLINED' ? (
                          <span className="badge-pill bg-slate-100 text-slate-700 font-semibold">Declined</span>
                        ) : (
                          <span className="badge-pill bg-amber-100 text-amber-800 font-semibold">Pending Response</span>
                        )}
                      </span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Decision Date</span>
                      <span className="kv-val">{formatPlacementDate(placement.responseDate)}</span>
                    </div>
                    {placement.studentResponseNote && (
                      <div className="kv-row full-width-field">
                        <span className="kv-key">Candidate Response Note</span>
                        <p className="kv-val-box italic">"{placement.studentResponseNote}"</p>
                      </div>
                    )}
                    <div className="kv-row">
                      <span className="kv-key">Official Joining Date</span>
                      <span className="kv-val font-semibold">{formatPlacementDate(placement.joiningDate)}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Reporting Location</span>
                      <span className="kv-val">{placement.joiningLocation || '-'}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Final Designation</span>
                      <span className="kv-val">{placement.joiningDesignation || placement.offeredDesignation || '-'}</span>
                    </div>
                    <div className="kv-row">
                      <span className="kv-key">Official Placement Metric</span>
                      <span className="kv-val font-bold">
                        {placement.isJoined ? (
                          <span className="text-teal font-semibold">✓ Counted as Placed (Joined)</span>
                        ) : (
                          <span className="text-slate-500">Not Joined Yet</span>
                        )}
                      </span>
                    </div>
                    {placement.joiningNotes && (
                      <div className="kv-row full-width-field">
                        <span className="kv-key">Joining Notes</span>
                        <p className="kv-val-box">{placement.joiningNotes}</p>
                      </div>
                    )}
                    {placement.status === 'OFFER_REVOKED' && (
                      <div className="kv-row full-width-field bg-red-50 p-3 rounded">
                        <span className="kv-key text-red-700 font-semibold">Revocation Details</span>
                        <p className="text-red-900 mt-1">
                          Revoked on {formatPlacementDate(placement.revokedAt)}. Reason: {placement.revocationReason}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Audit Trail & History Tab */
            <div className="placement-history-timeline">
              {placement.history?.length > 0 ? (
                placement.history.map((h, idx) => (
                  <div key={idx} className="timeline-item">
                    <div className="timeline-marker" />
                    <div className="timeline-content">
                      <div className="timeline-header">
                        <strong className="timeline-action">{h.action}</strong>
                        <span className="timeline-time">{formatPlacementDateTime(h.changedAt)}</span>
                      </div>
                      {h.previousStatus && h.newStatus && (
                        <div className="timeline-transition">
                          <span className="old-status">{h.previousStatus}</span>
                          <span className="arrow">➔</span>
                          <span className="new-status">{h.newStatus}</span>
                        </div>
                      )}
                      {h.note && <p className="timeline-note">{h.note}</p>}
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-text">No audit entries recorded yet.</p>
              )}
            </div>
          )}

          {/* Action Buttons Footer according to role and status */}
          <div className="placement-modal-footer">
            <div className="footer-left">
              {/* Placement Head & Super Admin: Controlled Correction */}
              {(isPlacementHead || isSuperAdmin) && (
                <button
                  type="button"
                  className="ghost flex items-center gap-1.5"
                  onClick={() => onActionTrigger?.('correction', placement)}
                >
                  <EditIcon size={14} />
                  <span>Admin Correction</span>
                </button>
              )}
            </div>

            <div className="footer-right">
              {/* Issue Offer (if SELECTED) - Company or Placement Staff */}
              {(isCompany || isStaff) && placement.status === 'SELECTED' && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => onActionTrigger?.('offer', placement)}
                >
                  Extend Offer
                </button>
              )}

              {/* Student Action: Accept / Decline Offer (if OFFERED) */}
              {isStudent && placement.status === 'OFFERED' && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => onActionTrigger?.('respond', placement)}
                >
                  Respond to Offer
                </button>
              )}

              {/* Company & Placement Staff: Confirm Joining (if ACCEPTED) */}
              {(isCompany || isStaff) && placement.status === 'ACCEPTED' && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => onActionTrigger?.('join', placement)}
                >
                  Confirm Joining (Mark Placed)
                </button>
              )}

              {/* Company or Super Admin: Revoke Offer (if OFFERED or ACCEPTED) */}
              {(isCompany || isSuperAdmin) &&
                (placement.status === 'OFFERED' || placement.status === 'ACCEPTED') && (
                  <button
                    type="button"
                    className="danger"
                    onClick={() => onActionTrigger?.('revoke', placement)}
                  >
                    Revoke Offer
                  </button>
                )}

              <button type="button" className="ghost" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
