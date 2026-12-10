import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PortalLayout } from '../../components/layout/PortalLayout.jsx';
import { Loading } from '../../components/common/Loading.jsx';
import { placementService } from '../../services/placement.service.js';
import { getAssetUrl } from '../../services/api.js';
import {
  AwardIcon,
  CheckCircleIcon,
  ClockIcon,
  RefreshCwIcon,
  ExternalLinkIcon,
  BuildingIcon,
  UserCheckIcon,
  AlertCircleIcon
} from '../../components/common/Icons.jsx';
import {
  PLACEMENT_STATUS_CONFIG,
  formatSalary,
  formatPlacementDate
} from '../../utils/placement-helpers.js';

import { PlacementResponseModal } from '../placements/PlacementResponseModal.jsx';
import './MyOffers.css';

export function MyOffersPage() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState('ALL'); // 'ALL' | 'PENDING' | 'ACCEPTED' | 'OTHER'
  const [selectedOfferForResponse, setSelectedOfferForResponse] = useState(null);

  const fetchOffers = useCallback(async () => {
    setLoading(true);
    try {
      // Backend automatically scopes to this student's placements
      const data = await placementService.listPlacements({ limit: 50 });
      setOffers(data.items || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load employment offers.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  // Derived metrics for student
  const pendingCount = offers.filter((o) => o.status === 'OFFERED' && o.studentResponse === 'PENDING').length;
  const acceptedCount = offers.filter((o) => o.status === 'ACCEPTED' || (o.studentResponse === 'ACCEPTED' && !o.isJoined)).length;
  const joinedCount = offers.filter((o) => o.isJoined || o.status === 'JOINED').length;
  const totalCount = offers.length;

  // Filtered list according to tab
  const filteredOffers = offers.filter((o) => {
    if (filterTab === 'PENDING') return o.status === 'OFFERED' && o.studentResponse === 'PENDING';
    if (filterTab === 'ACCEPTED') return o.status === 'ACCEPTED' || o.studentResponse === 'ACCEPTED';
    if (filterTab === 'OTHER') return o.status === 'OFFER_DECLINED' || o.status === 'OFFER_REVOKED' || o.status === 'SELECTED';
    return true;
  });

  return (
    <PortalLayout>
      <div className="page">
        {/* Page Header */}
        <div className="page-header">
          <div>
            <div className="page-breadcrumb">
              Recruitment / <b>My Offers</b>
            </div>
            <h1>My Employment Offers</h1>
            <p>
              Review job offers extended to you, check deadlines, accept or decline employment offers, and track your official placement.
            </p>
          </div>

          <button
            type="button"
            className="ghost flex items-center gap-1.5"
            onClick={fetchOffers}
            disabled={loading}
            title="Refresh Offers"
          >
            <RefreshCwIcon size={15} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        {/* 1. Student Summary Cards */}
        <div className="my-offers-summary-grid">
          <div className="summary-card offered-card">
            <div className="summary-card-header">
              <span className="summary-card-title">Pending Decision</span>
              <ClockIcon size={16} color="#8b5cf6" />
            </div>
            <div className="summary-card-count">{pendingCount}</div>
            <span className="summary-card-desc">Action required</span>
          </div>

          <div className="summary-card accepted-card">
            <div className="summary-card-header">
              <span className="summary-card-title">Offers Accepted</span>
              <CheckCircleIcon size={16} color="#16a34a" />
            </div>
            <div className="summary-card-count">{acceptedCount}</div>
            <span className="summary-card-desc">Awaiting joining confirmation</span>
          </div>

          <div className="summary-card joined-card">
            <div className="summary-card-header">
              <span className="summary-card-title">Confirmed Placed</span>
              <UserCheckIcon size={16} color="#0d9488" />
            </div>
            <div className="summary-card-count">{joinedCount}</div>
            <span className="summary-card-desc font-bold text-teal">Officially Joined</span>
          </div>

          <div className="summary-card selected-card">
            <div className="summary-card-header">
              <span className="summary-card-title">Total Opportunities</span>
              <AwardIcon size={16} color="#0284c7" />
            </div>
            <div className="summary-card-count">{totalCount}</div>
            <span className="summary-card-desc">All recruitment selections</span>
          </div>
        </div>

        {/* 2. Filter Tabs */}
        <div className="placement-tabs" style={{ marginBottom: '20px' }}>
          <button
            type="button"
            className={`tab-btn ${filterTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setFilterTab('ALL')}
          >
            All Opportunities ({offers.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${filterTab === 'PENDING' ? 'active' : ''}`}
            onClick={() => setFilterTab('PENDING')}
          >
            Action Required ({pendingCount})
          </button>
          <button
            type="button"
            className={`tab-btn ${filterTab === 'ACCEPTED' ? 'active' : ''}`}
            onClick={() => setFilterTab('ACCEPTED')}
          >
            Accepted ({acceptedCount})
          </button>
          <button
            type="button"
            className={`tab-btn ${filterTab === 'OTHER' ? 'active' : ''}`}
            onClick={() => setFilterTab('OTHER')}
          >
            Other / History
          </button>
        </div>

        {/* 3. Offers List */}
        {loading ? (
          <div className="table-card p-8 text-center">
            <Loading message="Loading your employment offers…" />
          </div>
        ) : filteredOffers.length === 0 ? (
          <div className="card text-center p-12">
            <AwardIcon size={40} color="#94a3b8" />
            <h3 className="mt-3 text-lg font-bold text-slate-800">No Employment Offers Found</h3>
            <p className="text-slate-500 max-w-md mx-auto mt-1 text-sm">
              {filterTab === 'PENDING'
                ? 'You do not have any pending offers requiring your response right now.'
                : 'When participating companies extend employment offers after your recruitment rounds, your offers will appear here for review and acceptance.'}
            </p>
          </div>
        ) : (
          filteredOffers.map((offer) => {
            const statusConfig = PLACEMENT_STATUS_CONFIG[offer.status] || {};
            const isOfferActive = offer.status === 'OFFERED' && offer.studentResponse === 'PENDING';
            const hasJoined = offer.isJoined || offer.status === 'JOINED';
            const hasAccepted = offer.status === 'ACCEPTED' || offer.studentResponse === 'ACCEPTED';
            const isDeclined = offer.status === 'OFFER_DECLINED' || offer.studentResponse === 'DECLINED';
            const isRevoked = offer.status === 'OFFER_REVOKED';
            const isSelectedOnly = offer.status === 'SELECTED';

            const cardClass = hasJoined
              ? 'status-joined'
              : hasAccepted
              ? 'status-accepted'
              : isOfferActive
              ? 'status-offered'
              : isDeclined
              ? 'status-declined'
              : isRevoked
              ? 'status-revoked'
              : 'status-selected';

            return (
              <div key={offer._id} className={`my-offer-card ${cardClass}`}>
                {/* Card Top */}
                <div className="offer-card-top">
                  <div className="offer-company-info">
                    <span className="offer-company-name flex items-center gap-2">
                      <BuildingIcon size={18} color="#087c91" />
                      {offer.companySnapshot?.companyName || 'Recruiting Company'}
                    </span>
                    <span className="offer-job-title">
                      Job Posting: <strong>{offer.jobSnapshot?.title}</strong> ({offer.jobSnapshot?.jobId || 'Job'})
                    </span>
                  </div>

                  <div className="offer-status-badge-box">
                    <span className={`placement-badge ${statusConfig.badgeClass || ''}`}>
                      {statusConfig.label || offer.status}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="offer-card-body">
                  {/* Highlights Grid */}
                  <div className="offer-highlights-grid">
                    <div className="highlight-item">
                      <span className="highlight-label">Offered Role</span>
                      <strong className="highlight-val text-teal">
                        {offer.offeredDesignation || offer.jobSnapshot?.title || 'Selected Candidate'}
                      </strong>
                    </div>

                    <div className="highlight-item">
                      <span className="highlight-label">Annual CTC (Salary)</span>
                      <strong className="highlight-val salary-highlight">
                        {offer.salary ? formatSalary(offer.salary) : 'To be specified in offer'}
                      </strong>
                    </div>

                    <div className="highlight-item">
                      <span className="highlight-label">Offer Date</span>
                      <span className="highlight-val">
                        {offer.offerDate ? formatPlacementDate(offer.offerDate) : formatPlacementDate(offer.selectionDate)}
                      </span>
                    </div>

                    <div className="highlight-item">
                      <span className="highlight-label">Response Deadline</span>
                      <span className="highlight-val">
                        {offer.offerDeadline ? (
                          <span className={new Date() > new Date(offer.offerDeadline) ? 'text-red-600' : 'text-slate-800'}>
                            {formatPlacementDate(offer.offerDeadline)}
                          </span>
                        ) : (
                          'No strict deadline'
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Offer Letter & Terms if available */}
                  {(offer.offerLetterUrl || offer.offerTerms) && (
                    <div className="offer-terms-section">
                      <div className="flex justify-between items-center mb-2">
                        <span className="offer-terms-title">Offer Terms & Documentation</span>
                        {offer.offerLetterUrl && (
                          <a
                            href={offer.offerLetterUrl.startsWith('http') ? offer.offerLetterUrl : getAssetUrl(offer.offerLetterUrl)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-link text-xs flex items-center gap-1"
                          >
                            <span>Download Offer Letter {offer.offerLetterFileName ? `(${offer.offerLetterFileName})` : ''}</span>
                            <ExternalLinkIcon size={13} />
                          </a>
                        )}
                      </div>
                      {offer.offerTerms && <p className="offer-terms-text">{offer.offerTerms}</p>}
                    </div>
                  )}

                  {/* Action Banner / Status Summary */}
                  {isOfferActive ? (
                    <div className="offer-action-banner pending-action">
                      <div className="banner-desc">
                        <AlertCircleIcon size={20} color="#7c3aed" />
                        <div>
                          <strong>Action Required:</strong>
                          <span> Please review the compensation package and terms. Submit your decision before the deadline.</span>
                        </div>
                      </div>

                      <div className="banner-buttons">
                        <button
                          type="button"
                          className="primary"
                          onClick={() => setSelectedOfferForResponse(offer)}
                        >
                          Accept or Decline Offer
                        </button>
                      </div>
                    </div>
                  ) : hasJoined ? (
                    <div className="offer-action-banner joined-state">
                      <div className="banner-desc">
                        <UserCheckIcon size={20} color="#0d9488" />
                        <div>
                          <strong>Officially Placed!</strong>
                          <span> Your joining was confirmed on {formatPlacementDate(offer.joiningDate)}
                            {offer.joiningLocation ? ` at ${offer.joiningLocation}` : ''}. Congratulations!
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : hasAccepted ? (
                    <div className="offer-action-banner accepted-state">
                      <div className="banner-desc">
                        <CheckCircleIcon size={20} color="#16a34a" />
                        <div>
                          <strong>Offer Accepted:</strong>
                          <span> You accepted this employment offer on {formatPlacementDate(offer.responseDate)}. Awaiting official joining date confirmation from the hiring team.</span>
                          {offer.studentResponseNote && (
                            <p className="text-xs text-slate-600 mt-1 italic">Your note: "{offer.studentResponseNote}"</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : isDeclined ? (
                    <div className="offer-action-banner declined-state">
                      <div className="banner-desc">
                        <div>
                          <strong>Offer Declined:</strong>
                          <span> You declined this offer on {formatPlacementDate(offer.responseDate)}.</span>
                          {offer.studentResponseNote && (
                            <p className="text-xs text-slate-600 mt-1 italic">Reason: "{offer.studentResponseNote}"</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : isRevoked ? (
                    <div className="offer-action-banner revoked-state">
                      <div className="banner-desc text-red-900">
                        <div>
                          <strong>Offer Revoked:</strong>
                          <span> This offer was withdrawn by the organization. Reason: {offer.revocationReason || 'Organizational decision'}.</span>
                        </div>
                      </div>
                    </div>
                  ) : isSelectedOnly ? (
                    <div className="offer-action-banner pending-action" style={{ background: '#f0f9ff', borderColor: '#bae6fd' }}>
                      <div className="banner-desc text-sky-900">
                        <ClockIcon size={18} color="#0284c7" />
                        <div>
                          <strong>Selection Confirmed:</strong>
                          <span> You have successfully cleared the recruitment rounds! The company is preparing your formal employment offer.</span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Response Modal */}
      {selectedOfferForResponse && (
        <PlacementResponseModal
          isOpen={true}
          onClose={() => setSelectedOfferForResponse(null)}
          placement={selectedOfferForResponse}
          onSuccess={() => {
            fetchOffers();
            setSelectedOfferForResponse(null);
          }}
        />
      )}
    </PortalLayout>
  );
}
