import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { applicationService } from '../../services/application.service.js';
import { jobService } from '../../services/job.service.js';
import { PortalLayout } from '../../components/layout/PortalLayout.jsx';
import { Loading } from '../../components/common/Loading.jsx';
import {
  DocumentIcon,
  FilterIcon,
  BuildingIcon,
  UserIcon,
  SearchIcon,
  RefreshCwIcon,
  AlertCircleIcon,
  ExternalLinkIcon,
  XIcon,
  MoreVerticalIcon,
  EyeIcon,
  CheckCircleIcon,
  XCircleIcon
} from '../../components/common/Icons.jsx';
import {
  formatDate,
  APPLICATION_STATUS_INFO,
  ALLOWED_STATUS_TRANSITIONS
} from '../../utils/job-helpers.js';

import { Modal } from '../../components/common/Modal.jsx';
import { ApplicationDetailsModal } from './ApplicationDetailsModal.jsx';
import { ApplicationStatusModal } from './ApplicationStatusModal.jsx';
import { ApplicationWithdrawModal } from './ApplicationWithdrawModal.jsx';
import { JobApplyModal } from '../jobs/JobApplyModal.jsx';
import './Applications.css';

const BULK_RECRUITMENT_ACTIONS = [
  {
    targetStatus: 'UNDER_REVIEW',
    label: 'Start Review',
    actionVerb: 'Start Review',
    validFrom: ['APPLIED'],
    description: 'Transition APPLIED applications to Under Review stage.'
  },
  {
    targetStatus: 'SHORTLISTED',
    label: 'Shortlist',
    actionVerb: 'Shortlist',
    validFrom: ['APPLIED', 'UNDER_REVIEW'],
    description: 'Shortlist selected candidates for subsequent recruitment rounds.'
  },
  {
    targetStatus: 'ASSESSMENT',
    label: 'Move to Assessment',
    actionVerb: 'Move to Assessment',
    validFrom: ['UNDER_REVIEW', 'SHORTLISTED'],
    description: 'Progress candidates to technical test or assessment stage.'
  },
  {
    targetStatus: 'INTERVIEW',
    label: 'Move to Interview',
    actionVerb: 'Move to Interview',
    validFrom: ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT'],
    description: 'Progress candidates to interview stage (assessment can be skipped if not required).'
  },
  {
    targetStatus: 'SELECTED',
    label: 'Select Candidate',
    actionVerb: 'Select Candidate',
    validFrom: ['SHORTLISTED', 'ASSESSMENT', 'INTERVIEW'],
    description: 'Mark candidates as Selected. (Offer submission is handled separately in Placement Management).'
  },
  {
    targetStatus: 'REJECTED',
    label: 'Reject Applications',
    actionVerb: 'Reject Applications',
    validFrom: ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW'],
    description: 'Mark applications as Not Selected / Rejected.'
  }
];

export function ApplicationsPage() {
  const { user, role, has } = useAuth();
  const { toast } = useToast();

  const isStudent = user?.userType === 'STUDENT' || role?.id === 'ROLE_STUDENT' || user?.roleId === 'ROLE_STUDENT';
  const isCompany = user?.userType === 'COMPANY' || role?.id === 'ROLE_COMPANY' || user?.roleId === 'ROLE_COMPANY';
  const isCoordinator = role?.id === 'ROLE_PLACEMENT_COORDINATOR' || user?.roleId === 'ROLE_PLACEMENT_COORDINATOR';
  const isPlacementHead = role?.id === 'ROLE_PLACEMENT_HEAD' || user?.roleId === 'ROLE_PLACEMENT_HEAD';
  const isSuperAdmin = role?.id === 'ROLE_SUPER_ADMIN' || user?.roleId === 'ROLE_SUPER_ADMIN';

  // Helper to extract jobId from location hash (e.g. #/applications?jobId=xyz)
  const getInitialJobId = () => {
    try {
      const hash = window.location.hash || '';
      const qIndex = hash.indexOf('?');
      if (qIndex !== -1) {
        const searchParams = new URLSearchParams(hash.slice(qIndex));
        return searchParams.get('jobId') || '';
      }
    } catch {
      // fallback
    }
    return '';
  };

  // Filters
  const [selectedJobId, setSelectedJobId] = useState(getInitialJobId);
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedPassingYear, setSelectedPassingYear] = useState('');
  const [selectedMinCgpa, setSelectedMinCgpa] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const limit = 15;

  // Active 3-dots action menu id
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const toggleActionMenu = (appId) => {
    setOpenActionMenuId((prev) => (prev === appId ? null : appId));
  };

  // Sync selectedJobId if route hash updates
  useEffect(() => {
    const handleHashChange = () => {
      const nextJobId = getInitialJobId();
      if (nextJobId !== selectedJobId) {
        setSelectedJobId(nextJobId);
        setPage(1);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [selectedJobId]);

  // Data
  const [applications, setApplications] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [availableJobs, setAvailableJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals
  const [selectedAppForDetails, setSelectedAppForDetails] = useState(null);
  const [selectedAppForStatus, setSelectedAppForStatus] = useState(null);
  const [selectedAppForWithdraw, setSelectedAppForWithdraw] = useState(null);
  const [selectedJobForReapply, setSelectedJobForReapply] = useState(null);

  // Bulk actions & row expansion state
  const [selectedAppIds, setSelectedAppIds] = useState([]);
  const [showBulkMenu, setShowBulkMenu] = useState(false);
  const [activeBulkActionModal, setActiveBulkActionModal] = useState(null);
  const [bulkNote, setBulkNote] = useState('');
  const [bulkReviewing, setBulkReviewing] = useState(false);
  const [expandedRowIds, setExpandedRowIds] = useState(new Set());

  // Load available jobs for filter dropdown if user has JOB_READ and is non-student
  useEffect(() => {
    if (isStudent || !has('JOB_READ')) return;
    let mounted = true;
    async function loadJobs() {
      try {
        const res = await jobService.listJobs({ limit: 100 });
        if (mounted) setAvailableJobs(res?.jobs || res?.items || []);
      } catch (err) {
        console.error('Failed to load filter jobs:', err);
      }
    }
    loadJobs();
    return () => {
      mounted = false;
    };
  }, [isStudent, has]);

  // Main application list fetch
  const fetchApplications = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit,
        jobId: selectedJobId || undefined,
        status: selectedStatus || undefined,
        passingYear: selectedPassingYear || undefined,
        minCgpa: selectedMinCgpa || undefined,
        search: searchQuery.trim() || undefined
      };

      const res = await applicationService.listApplications(params);
      const items = res?.items || [];
      const total = res?.total || items.length;

      setApplications(items);
      setTotalCount(total);
      setTotalPages(Math.max(1, Math.ceil(total / limit)));
    } catch (err) {
      setError(err.message || 'Failed to load applications.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, selectedJobId, selectedStatus, selectedPassingYear, selectedMinCgpa, searchQuery]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  // Enriched details opening
  const handleOpenDetails = async (app) => {
    setSelectedAppForDetails(app);
    try {
      const full = await applicationService.getApplicationById(app._id);
      setSelectedAppForDetails(full);
    } catch (err) {
      console.warn('Could not enrich application details:', err);
    }
  };

  // Reapply action handler
  const handleReapplyClick = async (app) => {
    try {
      const fullJob = await jobService.getJobById(app.jobId?._id || app.jobId);
      setSelectedJobForReapply(fullJob);
    } catch (err) {
      setSelectedJobForReapply(app.jobId);
    }
  };

  // Status Update action
  const handleConfirmStatusUpdate = async (id, payload) => {
    await applicationService.updateApplicationStatus(id, payload);
    toast('Application recruitment stage updated successfully.');
    fetchApplications();
    if (selectedAppForDetails?._id === id) {
      setSelectedAppForDetails(null);
    }
  };

  // Withdraw action
  const handleConfirmWithdraw = async (id, payload) => {
    await applicationService.withdrawApplication(id, payload);
    toast('Application withdrawn successfully.');
    fetchApplications();
    if (selectedAppForDetails?._id === id) {
      setSelectedAppForDetails(null);
    }
  };

  // Permission checks
  const canCandidateWithdraw = (app) =>
    isStudent && !['SELECTED', 'REJECTED', 'WITHDRAWN'].includes(app.status);

  const canAdvanceStage = (app) =>
    has('APPLICATION_UPDATE') &&
    ALLOWED_STATUS_TRANSITIONS[app.status]?.length > 0;

  // Single Start Review action
  const handleStartReview = async (app) => {
    try {
      await applicationService.updateApplicationStatus(app._id, {
        status: 'UNDER_REVIEW',
        note: 'Review started by recruiter'
      });
      toast('Application moved to Under Review.');
      fetchApplications();
    } catch (err) {
      console.error('Failed to start review:', err);
      setError(err.message || 'Failed to start review.');
    }
  };

  // Bulk Selection and Recruitment Actions
  const canBulkReview = !isStudent && has('APPLICATION_UPDATE');

  // Any non-terminal application that can advance stage can be selected
  const eligibleApps = useMemo(() => {
    if (!canBulkReview) return [];
    return applications.filter((a) => canAdvanceStage(a));
  }, [applications, canBulkReview]);

  const allEligibleSelected =
    eligibleApps.length > 0 && eligibleApps.every((a) => selectedAppIds.includes(a._id));

  // Selected applications objects
  const selectedApps = useMemo(() => {
    return applications.filter((a) => selectedAppIds.includes(a._id));
  }, [applications, selectedAppIds]);

  // Breakdown of selected candidates by status
  const selectedStatusCounts = useMemo(() => {
    const counts = {};
    for (const app of selectedApps) {
      counts[app.status] = (counts[app.status] || 0) + 1;
    }
    return counts;
  }, [selectedApps]);

  // Calculate common valid actions using backend transition rules (intersection across all selected applications)
  const commonValidActions = useMemo(() => {
    if (selectedApps.length === 0) return [];
    return BULK_RECRUITMENT_ACTIONS.filter((action) =>
      selectedApps.every((app) => (ALLOWED_STATUS_TRANSITIONS[app.status] || []).includes(action.targetStatus))
    ).map((action) => ({
      ...action,
      eligibleApps: selectedApps,
      ineligibleApps: [],
      isApplicable: true,
      isAllApplicable: true
    }));
  }, [selectedApps]);

  const handleToggleSelectAll = () => {
    if (allEligibleSelected) {
      setSelectedAppIds((prev) => prev.filter((id) => !eligibleApps.some((a) => a._id === id)));
    } else {
      const eligibleIds = eligibleApps.map((a) => a._id);
      setSelectedAppIds((prev) => Array.from(new Set([...prev, ...eligibleIds])));
    }
  };

  const handleToggleSelectRow = (appId) => {
    setSelectedAppIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const handleExecuteBulkAction = async () => {
    if (!activeBulkActionModal || activeBulkActionModal.eligibleApps.length === 0) return;
    try {
      setBulkReviewing(true);
      const eligibleIds = activeBulkActionModal.eligibleApps.map((a) => a._id);
      const res = await applicationService.bulkUpdateStatus(eligibleIds, {
        status: activeBulkActionModal.targetStatus,
        note: bulkNote.trim() || undefined
      });

      if (res?.failureCount > 0) {
        toast(`Updated ${res.successCount} candidate(s). ${res.failureCount} failed.`);
      } else {
        const targetLabel =
          APPLICATION_STATUS_INFO[activeBulkActionModal.targetStatus]?.label ||
          activeBulkActionModal.targetStatus;
        toast(`Successfully updated ${res?.successCount || eligibleIds.length} candidate(s) to ${targetLabel}.`);
      }

      setActiveBulkActionModal(null);
      setSelectedAppIds([]);
      fetchApplications();
    } catch (err) {
      console.error('Bulk update error:', err);
      setError(err.message || 'Bulk status update failed.');
    } finally {
      setBulkReviewing(false);
    }
  };

  // Inline Expandable Attempt History
  const toggleRowExpand = (appId) => {
    setExpandedRowIds((prev) => {
      const next = new Set(prev);
      if (next.has(appId)) next.delete(appId);
      else next.add(appId);
      return next;
    });
  };

  return (
    <PortalLayout
      title="Application Management"
      subtitle={
        isStudent
          ? 'Track your submitted job applications, interview schedules, and placement status.'
          : isCompany
            ? 'Review qualified applicants, verify resumes, and advance candidates through recruitment stages.'
            : isCoordinator
              ? 'Oversee department-scoped recruitment applications and placement progression.'
              : 'Portal-wide placement application oversight, verification, and audit logs.'
      }
      category="Recruitment Module"
      section="Recruitment"
      currentPath="/applications"
    >
      {/* Filters Bar (For Students) */}
      {isStudent && (
        <div className="app-filters-card" style={{ marginBottom: '20px' }}>
          <div className="app-filter-item" style={{ minWidth: '240px', flex: '1 1 240px' }}>
            <span className="app-filter-label">Search Applications</span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                className="app-filter-input"
                placeholder="Search by job title or company…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '6px',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  fontSize: '0.86rem',
                  color: 'var(--ink)'
                }}
              />
              <span style={{ position: 'absolute', left: '10px', color: 'var(--muted)', pointerEvents: 'none' }}>
                <SearchIcon size={15} />
              </span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    color: 'var(--muted)'
                  }}
                  aria-label="Clear search"
                >
                  <XIcon size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="app-filter-item">
            <span className="app-filter-label">Application Status</span>
            <select
              className="app-filter-select"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="APPLIED">Applied</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="ASSESSMENT">Assessment</option>
              <option value="INTERVIEW">Interview</option>
              <option value="SELECTED">Selected</option>
              <option value="REJECTED">Not Selected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
          </div>

          {(searchQuery || selectedStatus) && (
            <button
              type="button"
              className="ghost"
              style={{ alignSelf: 'flex-end', height: '40px' }}
              onClick={() => {
                setSearchQuery('');
                setSelectedStatus('');
                setPage(1);
              }}
            >
              Clear
            </button>
          )}

          <button
            type="button"
            className="ghost"
            style={{ alignSelf: 'flex-end', height: '40px', marginLeft: 'auto' }}
            onClick={fetchApplications}
            title="Refresh application records"
          >
            <RefreshCwIcon size={14} /> Refresh
          </button>
        </div>
      )}

      {/* Filters Bar (For Recruiters and Placement Cell) */}
      {!isStudent && (
        <div className="app-filters-card">
          {/* Search Box */}
          <div className="app-filter-item" style={{ minWidth: '220px', flex: '1 1 200px' }}>
            <span className="app-filter-label">Search Candidates / Jobs</span>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                className="app-filter-input"
                placeholder="Search by name, roll no, job…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                style={{
                  width: '100%',
                  height: '40px',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '6px',
                  border: '1px solid var(--line)',
                  background: 'var(--card-bg, #fff)',
                  fontSize: '0.86rem',
                  color: 'var(--ink)'
                }}
              />
              <span style={{ position: 'absolute', left: '10px', color: 'var(--muted)', pointerEvents: 'none' }}>
                <SearchIcon size={15} />
              </span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    padding: '4px',
                    color: 'var(--muted)'
                  }}
                  aria-label="Clear search"
                >
                  <XIcon size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Job Filter Dropdown */}
          <div className="app-filter-item">
            <span className="app-filter-label">Filter By Job Posting</span>
            <select
              className="app-filter-select"
              value={selectedJobId}
              onChange={(e) => {
                setSelectedJobId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Job Postings</option>
              {availableJobs.map((j) => (
                <option key={j._id} value={j._id}>
                  {j.jobId} - {j.title}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter Dropdown */}
          <div className="app-filter-item">
            <span className="app-filter-label">Recruitment Stage</span>
            <select
              className="app-filter-select"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Stages</option>
              <option value="APPLIED">Applied</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="ASSESSMENT">Assessment</option>
              <option value="INTERVIEW">Interview</option>
              <option value="SELECTED">Selected</option>
              <option value="REJECTED">Not Selected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
          </div>

          {/* Passing Batch Filter */}
          <div className="app-filter-item">
            <span className="app-filter-label">Passing Batch</span>
            <select
              className="app-filter-select"
              value={selectedPassingYear}
              onChange={(e) => {
                setSelectedPassingYear(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Batches</option>
              {[2023, 2024, 2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                <option key={yr} value={yr}>
                  {yr} Batch
                </option>
              ))}
            </select>
          </div>

          {/* Min CGPA Screening Filter */}
          <div className="app-filter-item">
            <span className="app-filter-label">Min CGPA</span>
            <select
              className="app-filter-select"
              value={selectedMinCgpa}
              onChange={(e) => {
                setSelectedMinCgpa(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Any CGPA</option>
              <option value="6.0">6.0+ CGPA</option>
              <option value="6.5">6.5+ CGPA</option>
              <option value="7.0">7.0+ CGPA</option>
              <option value="7.5">7.5+ CGPA</option>
              <option value="8.0">8.0+ CGPA</option>
              <option value="8.5">8.5+ CGPA</option>
              <option value="9.0">9.0+ CGPA</option>
            </select>
          </div>

          {/* Reset Filters */}
          {(selectedJobId || selectedStatus || selectedPassingYear || selectedMinCgpa || searchQuery) && (
            <button
              type="button"
              className="ghost"
              style={{ alignSelf: 'flex-end', height: '40px' }}
              onClick={() => {
                setSelectedJobId('');
                setSelectedStatus('');
                setSelectedPassingYear('');
                setSelectedMinCgpa('');
                setSearchQuery('');
                setPage(1);
              }}
            >
              Clear Filters
            </button>
          )}

          <button
            type="button"
            className="ghost"
            style={{ alignSelf: 'flex-end', height: '40px', marginLeft: 'auto' }}
            onClick={fetchApplications}
            title="Refresh application records"
          >
            <RefreshCwIcon size={14} /> Refresh
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
          <Loading message="Loading application records…" />
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="notice error" style={{ padding: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircleIcon size={20} color="var(--red)" />
            <span>{error}</span>
          </div>
          <button type="button" className="secondary" onClick={fetchApplications}>
            Retry
          </button>
        </div>
      )}

      {/* Clean Empty State (Zero Mock Seeding) */}
      {!loading && !error && applications.length === 0 && (
        <div className="card empty" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: '#f1f5f9',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 16px',
            color: 'var(--muted)'
          }}>
            <DocumentIcon size={30} />
          </div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--ink)', margin: '0 0 6px' }}>
            No Applications Found
          </h3>
          <p style={{ margin: '0 auto 20px', maxWidth: '440px', fontSize: '0.9rem', color: 'var(--muted)', lineHeight: 1.5 }}>
            {isStudent
              ? 'You have not submitted any job applications yet. Visit Job Postings to explore eligible campus drives and apply.'
              : (selectedJobId || selectedStatus || selectedPassingYear || selectedMinCgpa)
                ? 'No applicant records match your current filter selections.'
                : 'No student applications have been received yet for your active recruitment drives.'}
          </p>
          {isStudent && (
            <a href="#/job-postings" className="primary" style={{ display: 'inline-flex' }}>
              Explore Job Postings →
            </a>
          )}
        </div>
      )}

      {/* Contextual Bulk Action Bar */}
      {canBulkReview && selectedAppIds.length > 0 && (
        <div className="bulk-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="bulk-toolbar-count">
              ✓ {selectedAppIds.length} candidate(s) selected
            </span>
            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
              {Object.entries(selectedStatusCounts).map(([st, count]) => {
                const info = APPLICATION_STATUS_INFO[st] || { label: st, badgeClass: 'neutral' };
                return (
                  <span key={st} className={`badge ${info.badgeClass}`} style={{ fontSize: '0.72rem', padding: '1px 6px' }}>
                    {count} {info.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* Single Bulk Actions Dropdown */}
            <div className="bulk-dropdown-wrap">
              <button
                type="button"
                className="btn-bulk-dropdown"
                onClick={() => setShowBulkMenu((prev) => !prev)}
                disabled={bulkReviewing}
                aria-expanded={showBulkMenu}
              >
                <span>Bulk Actions</span>
                <span style={{ fontSize: '0.72rem' }}>▼</span>
              </button>

              {showBulkMenu && (
                <>
                  <div className="bulk-dropdown-backdrop" onClick={() => setShowBulkMenu(false)} />
                  <div className="bulk-dropdown-menu">
                    <div style={{ padding: '6px 10px', fontSize: '0.75rem', fontWeight: 700, color: 'var(--muted)', borderBottom: '1px solid #f1f5f9' }}>
                      ACTIONS FOR {selectedAppIds.length} SELECTED CANDIDATE(S)
                    </div>
                    {commonValidActions.length > 0 ? (
                      commonValidActions.map((act) => (
                        <button
                          key={act.targetStatus}
                          type="button"
                          className="bulk-dropdown-item"
                          onClick={() => {
                            setShowBulkMenu(false);
                            setBulkNote('');
                            setActiveBulkActionModal(act);
                          }}
                          title={`Apply ${act.label} to all ${selectedAppIds.length} candidate(s)`}
                        >
                          <div className="bulk-dropdown-item-header">
                            <span style={{ color: act.targetStatus === 'REJECTED' ? 'var(--red, #dc2626)' : 'var(--ink)' }}>
                              {act.label}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--teal, #0f766e)' }}>
                              All {selectedAppIds.length} eligible
                            </span>
                          </div>
                          <div className="bulk-dropdown-item-desc">
                            {act.description}
                          </div>
                        </button>
                      ))
                    ) : (
                      <div style={{ padding: '16px 14px', fontSize: '0.84rem', color: 'var(--muted)', textAlign: 'center', lineHeight: 1.5 }}>
                        <div style={{ fontWeight: 600, color: 'var(--ink)', marginBottom: '4px' }}>
                          No common bulk actions available
                        </div>
                        <div>
                          The selected applications do not share a common valid stage. Please change your selection to candidates in compatible stages.
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              className="btn-bulk-clear"
              onClick={() => {
                setSelectedAppIds([]);
                setShowBulkMenu(false);
              }}
              disabled={bulkReviewing}
            >
              Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Applications Data Table */}
      {!loading && !error && applications.length > 0 && (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="data-table applications-table">
              <thead>
                <tr>
                  {canBulkReview && (
                    <th style={{ width: '38px', textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={allEligibleSelected}
                        onChange={handleToggleSelectAll}
                        disabled={eligibleApps.length === 0}
                        title="Select all APPLIED candidates on this page"
                      />
                    </th>
                  )}
                  <th>Application ID</th>
                  {!isStudent && <th>Candidate</th>}
                  {!isStudent && <th>Academic Info</th>}
                  <th>Job Title & Company</th>
                  <th style={{ textAlign: 'center' }}>Round</th>
                  <th style={{ textAlign: 'center' }}>Attempt</th>
                  <th>Applied Date</th>
                  <th>Current Stage</th>
                  {!isStudent && <th>Resume</th>}
                  <th style={{ textAlign: isStudent ? 'left' : 'center', width: isStudent ? 'auto' : '48px' }}>
                    {isStudent ? 'Actions' : ''}
                  </th>
                </tr>
              </thead>
              <tbody>
                {applications.map((app) => {
                  const studentInfo = app.studentId || {};
                  const studentFullName = `${studentInfo.firstName || ''} ${studentInfo.lastName || ''}`.trim() || 'Candidate';
                  const jobTitle = app.jobSnapshot?.title || app.jobId?.title || 'Job Posting';
                  const companyName =
                    app.companyId?.companyName || app.jobId?.companyId?.companyName || 'Recruiter';
                  const statusInfo = APPLICATION_STATUS_INFO[app.status] || {
                    label: app.status,
                    badgeClass: 'neutral'
                  };
                  const resumeUrl = app.resumeSnapshot?.url || studentInfo.resume?.url;

                  return (
                    <React.Fragment key={app._id}>
                      <tr
                        className={`clickable-app-row ${selectedAppIds.includes(app._id) ? 'row-selected' : ''}`}
                        onClick={() => handleOpenDetails(app)}
                        title="Click anywhere on this row to view application details"
                      >
                      {canBulkReview && (
                        <td style={{ width: '38px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedAppIds.includes(app._id)}
                            onChange={() => handleToggleSelectRow(app._id)}
                            disabled={!canAdvanceStage(app)}
                            title={
                              canAdvanceStage(app)
                                ? `Select ${app.applicationId} for bulk actions`
                                : `Applications in ${app.status} status cannot be transitioned`
                            }
                          />
                        </td>
                      )}
                      {/* ID */}
                      <td>
                        <strong
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: 'var(--teal, #0f766e)',
                            fontSize: '0.86rem'
                          }}
                        >
                          {app.applicationId}
                        </strong>
                      </td>

                      {/* Candidate Name (For recruiters/placement) */}
                      {!isStudent && (
                        <td>
                          <strong>{studentFullName}</strong>
                          <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                            {studentInfo.universityId || studentInfo.email}
                          </div>
                        </td>
                      )}

                      {/* Academic Info */}
                      {!isStudent && (
                        <td>
                          <div style={{ fontSize: '0.82rem' }}>
                            {studentInfo.department || '—'}
                          </div>
                          <span style={{ fontSize: '0.76rem', color: 'var(--muted)', fontWeight: 600 }}>
                            {studentInfo.cgpa !== undefined && studentInfo.cgpa !== null ? `${studentInfo.cgpa} CGPA` : ''}
                            {studentInfo.passingYear ? ` • ${studentInfo.passingYear} Batch` : ''}
                          </span>
                        </td>
                      )}

                      {/* Job Title & Company */}
                      <td>
                        <strong>{jobTitle}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <BuildingIcon size={12} /> {companyName}
                        </div>
                      </td>

                      {/* Round */}
                      <td style={{ textAlign: 'center' }}>
                        <span className="badge neutral">
                          R{app.recruitmentRound || 1}
                        </span>
                      </td>

                      {/* Attempt Info */}
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div>
                          {(app.attemptNumber === 2 || app.totalAttempts === 2) ? (
                            <span
                              className="badge warning"
                              style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}
                            >
                              Attempt 2 of 3
                            </span>
                          ) : (app.attemptNumber === 3 || app.totalAttempts === 3) ? (
                            <span
                              className="badge danger"
                              style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}
                            >
                              Attempt 3 of 3 (Final)
                            </span>
                          ) : (
                            <span
                              className="badge neutral"
                              style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center' }}
                            >
                              Attempt 1 of 3
                            </span>
                          )}

                          {((app.totalAttempts || app.allAttempts?.length || 1) > 1) && (
                            <div style={{ marginTop: '4px' }}>
                              <button
                                type="button"
                                className="app-expand-btn"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleRowExpand(app._id);
                                }}
                                title="Toggle attempt history"
                              >
                                {expandedRowIds.has(app._id)
                                  ? 'Hide History ▲'
                                  : `View History (${app.totalAttempts || app.allAttempts?.length}) ▼`}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Applied Date */}
                      <td style={{ color: 'var(--muted)', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        {formatDate(app.createdAt)}
                      </td>

                      {/* Current Stage */}
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`badge ${statusInfo.badgeClass}`}>
                          {statusInfo.label}
                        </span>
                      </td>

                      {/* Resume Document Link (For recruiters/placement) */}
                      {!isStudent && (
                        <td style={{ whiteSpace: 'nowrap' }}>
                          {resumeUrl ? (
                            <a
                              href={resumeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="app-resume-link"
                              title="Preview candidate verified resume"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <DocumentIcon size={13} />
                              <span>Resume</span>
                              <ExternalLinkIcon size={11} />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--muted)', fontSize: '0.82rem' }}>—</span>
                          )}
                        </td>
                      )}

                      {/* Actions */}
                      {isStudent ? (
                        /* Student Direct Action Buttons */
                        <td style={{ whiteSpace: 'nowrap' }} onClick={(e) => e.stopPropagation()}>
                          <div className="app-table-actions">
                            <button
                              type="button"
                              className="app-btn-action ghost"
                              onClick={() => handleOpenDetails(app)}
                              title="View application details"
                            >
                              <EyeIcon size={13} color="var(--teal)" />
                              <span>View Details</span>
                            </button>

                            {/* Reapply button if application is withdrawn and attempts remain */}
                            {app.status === 'WITHDRAWN' && (app.attemptNumber || app.totalAttempts || 1) < 3 && (
                              <button
                                type="button"
                                className="app-btn-action primary"
                                onClick={() => handleReapplyClick(app)}
                                title="Reapply to this job posting"
                              >
                                <ExternalLinkIcon size={12} />
                                <span>Reapply</span>
                              </button>
                            )}

                            {/* Candidate Withdrawal Action if active */}
                            {canCandidateWithdraw(app) && (
                              <button
                                type="button"
                                className="app-btn-action danger"
                                onClick={() => setSelectedAppForWithdraw(app)}
                                title="Withdraw this application"
                              >
                                Withdraw
                              </button>
                            )}
                          </div>
                        </td>
                      ) : (
                        /* Company / Recruiter / Placement: 3-Dots Action Dropdown Menu */
                        <td style={{ textAlign: 'center', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
                          <div className="app-action-dropdown-wrap">
                            <button
                              type="button"
                              className="app-dots-btn"
                              onClick={() => toggleActionMenu(app._id)}
                              aria-expanded={openActionMenuId === app._id}
                              title="Actions"
                            >
                              <MoreVerticalIcon size={16} />
                            </button>

                            {openActionMenuId === app._id && (
                              <>
                                <div
                                  className="app-action-menu-backdrop"
                                  onClick={() => setOpenActionMenuId(null)}
                                />
                                <div className="app-action-dropdown-menu">
                                  <button
                                    type="button"
                                    className="app-action-menu-item"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      handleOpenDetails(app);
                                    }}
                                  >
                                    <EyeIcon size={14} color="var(--teal)" />
                                    <span>View Details</span>
                                  </button>

                                  {!isStudent && canAdvanceStage(app) && app.status === 'APPLIED' && (
                                    <button
                                      type="button"
                                      className="app-action-menu-item teal"
                                      onClick={async () => {
                                        setOpenActionMenuId(null);
                                        await handleStartReview(app);
                                      }}
                                    >
                                      <CheckCircleIcon size={14} color="var(--teal)" />
                                      <span>Start Review</span>
                                    </button>
                                  )}

                                  {canAdvanceStage(app) && (
                                    <button
                                      type="button"
                                      className="app-action-menu-item"
                                      onClick={() => {
                                        setOpenActionMenuId(null);
                                        setSelectedAppForStatus(app);
                                      }}
                                    >
                                      <CheckCircleIcon size={14} color="var(--teal)" />
                                      <span>Update Stage</span>
                                    </button>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>

                    {/* Inline Expandable Attempt History Sub-row */}
                    {expandedRowIds.has(app._id) && (
                      <tr className="app-expanded-subrow">
                        <td
                          colSpan={canBulkReview ? (!isStudent ? 11 : 8) : (!isStudent ? 10 : 7)}
                          style={{ padding: '8px 14px 14px 14px', background: '#f8fafc' }}
                        >
                          <div className="app-expanded-card">
                            <div className="app-expanded-card-header">
                              <strong>Attempt History ({app.totalAttempts || app.allAttempts?.length || 1} of 3 attempts used)</strong>
                              <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                                Historical attempts are locked and read-only.
                              </span>
                            </div>
                            <div className="app-expanded-card-body">
                              {((app.allAttempts && app.allAttempts.length > 0)
                                ? [...app.allAttempts].sort((a, b) => (b.attemptNumber || 1) - (a.attemptNumber || 1))
                                : [app]
                              ).map((att) => {
                                const isCurrent = (att.attemptNumber || 1) === (app.attemptNumber || app.totalAttempts || 1);
                                const attStatus = APPLICATION_STATUS_INFO[att.status] || { label: att.status, badgeClass: 'neutral' };
                                const attResume = att.resumeSnapshot?.url;

                                return (
                                  <div key={att._id || att.attemptNumber} className={`app-attempt-item ${isCurrent ? 'current' : ''}`}>
                                    <div className="app-attempt-item-left">
                                      <span className="job-id-pill" style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.78rem' }}>
                                        {att.applicationId}
                                      </span>
                                      <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                                        Attempt {att.attemptNumber || 1} of 3
                                      </span>
                                      <span className="badge neutral" style={{ fontSize: '0.7rem' }}>
                                        Round {att.recruitmentRound || app.recruitmentRound || 1}
                                      </span>
                                      <span className={`badge ${attStatus.badgeClass}`} style={{ fontSize: '0.7rem' }}>
                                        {attStatus.label}
                                      </span>
                                      {isCurrent && (
                                        <span className="badge teal" style={{ fontSize: '0.68rem' }}>
                                          Current
                                        </span>
                                      )}
                                      <span style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                                        Applied: {formatDate(att.createdAt)}
                                      </span>
                                    </div>
                                    <div className="app-attempt-item-right">
                                      {attResume && (
                                        <a
                                          href={attResume}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="app-resume-link"
                                          style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                          onClick={(e) => e.stopPropagation()}
                                          title="Preview resume submitted with this attempt"
                                        >
                                          <DocumentIcon size={12} />
                                          <span>Resume</span>
                                          <ExternalLinkIcon size={10} />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        className="app-btn-action ghost"
                                        style={{ padding: '3px 8px', fontSize: '0.75rem', height: '26px' }}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenDetails(att);
                                        }}
                                      >
                                        Inspect
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="job-pagination-bar" style={{ padding: '14px 20px' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                Page {page} of {totalPages} ({totalCount} total)
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`pagination-btn ${p === page ? 'active' : ''}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  type="button"
                  className="pagination-btn"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {selectedAppForDetails && (
        <ApplicationDetailsModal
          isOpen={Boolean(selectedAppForDetails)}
          onClose={() => setSelectedAppForDetails(null)}
          application={selectedAppForDetails}
          canUpdateStatus={canAdvanceStage(selectedAppForDetails)}
          canWithdraw={canCandidateWithdraw(selectedAppForDetails)}
          onStatusChanged={fetchApplications}
          onUpdateStatusClick={(app) => {
            setSelectedAppForDetails(null);
            setSelectedAppForStatus(app);
          }}
          onWithdrawClick={(app) => {
            setSelectedAppForDetails(null);
            setSelectedAppForWithdraw(app);
          }}
        />
      )}

      {selectedAppForStatus && (
        <ApplicationStatusModal
          isOpen={Boolean(selectedAppForStatus)}
          onClose={() => setSelectedAppForStatus(null)}
          application={selectedAppForStatus}
          onConfirm={handleConfirmStatusUpdate}
        />
      )}

      {selectedAppForWithdraw && (
        <ApplicationWithdrawModal
          isOpen={Boolean(selectedAppForWithdraw)}
          onClose={() => setSelectedAppForWithdraw(null)}
          application={selectedAppForWithdraw}
          onConfirm={handleConfirmWithdraw}
        />
      )}

      {selectedJobForReapply && (
        <JobApplyModal
          isOpen={Boolean(selectedJobForReapply)}
          onClose={() => setSelectedJobForReapply(null)}
          job={selectedJobForReapply}
          onSuccess={() => {
            setSelectedJobForReapply(null);
            toast('Application re-submitted successfully!');
            fetchApplications();
          }}
        />
      )}

      {/* Contextual Bulk Action Confirmation Modal */}
      {activeBulkActionModal && (
        <Modal
          isOpen={Boolean(activeBulkActionModal)}
          onClose={() => setActiveBulkActionModal(null)}
          maxWidth="560px"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: '1.2rem', color: 'var(--ink)' }}>
                {activeBulkActionModal.label}
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
                Target stage: <strong>{APPLICATION_STATUS_INFO[activeBulkActionModal.targetStatus]?.label || activeBulkActionModal.targetStatus}</strong>
              </p>
            </div>
            <button
              type="button"
              className="ghost"
              onClick={() => setActiveBulkActionModal(null)}
              style={{ padding: '6px', borderRadius: '50%', minWidth: '32px', height: '32px' }}
              aria-label="Close modal"
            >
              <XIcon size={18} />
            </button>
          </div>

          <div style={{ marginBottom: '16px', fontSize: '0.88rem', color: 'var(--ink)' }}>
            <div style={{ padding: '10px 14px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', marginBottom: '14px' }}>
              <div>
                <strong>{activeBulkActionModal.eligibleApps.length}</strong> of <strong>{selectedAppIds.length}</strong> selected candidate(s) are eligible to transition to <strong>{APPLICATION_STATUS_INFO[activeBulkActionModal.targetStatus]?.label}</strong>.
              </div>
            </div>

            {/* Explicit listing of eligible candidates */}
            <div style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--teal-dark, #0d5f58)', marginBottom: '6px' }}>
                Eligible Candidate(s) ({activeBulkActionModal.eligibleApps.length}):
              </div>
              <div style={{ maxHeight: '110px', overflowY: 'auto', border: '1px solid #ccfbf1', borderRadius: '6px', background: '#f0fdfa', padding: '6px 12px' }}>
                {activeBulkActionModal.eligibleApps.map((app) => (
                  <div key={app._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', padding: '4px 0', borderBottom: '1px solid #e6fffa' }}>
                    <span>
                      <strong>{app.studentSnapshot?.firstName} {app.studentSnapshot?.lastName}</strong> ({app.applicationId || app.studentSnapshot?.universityId})
                    </span>
                    <span style={{ fontWeight: 600, fontSize: '0.76rem', color: 'var(--teal, #0f766e)' }}>
                      {APPLICATION_STATUS_INFO[app.status]?.label || app.status} → {APPLICATION_STATUS_INFO[activeBulkActionModal.targetStatus]?.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Explicit listing of ineligible candidates with clear reason */}
            {activeBulkActionModal.ineligibleApps.length > 0 && (
              <div style={{ marginBottom: '14px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--red, #b91c1c)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertCircleIcon size={15} color="var(--red, #b91c1c)" />
                  <span>Ineligible Candidate(s) ({activeBulkActionModal.ineligibleApps.length}) — Will NOT be modified:</span>
                </div>
                <div style={{ maxHeight: '120px', overflowY: 'auto', border: '1px solid #fecaca', borderRadius: '6px', background: '#fef2f2', padding: '6px 12px' }}>
                  {activeBulkActionModal.ineligibleApps.map((app) => (
                    <div key={app._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', padding: '4px 0', borderBottom: '1px dashed #fca5a5' }}>
                      <span>
                        <strong>{app.studentSnapshot?.firstName} {app.studentSnapshot?.lastName}</strong> ({app.applicationId || app.studentSnapshot?.universityId})
                      </span>
                      <span style={{ color: '#991b1b', fontSize: '0.74rem' }}>
                        Current: <strong>{APPLICATION_STATUS_INFO[app.status]?.label || app.status}</strong> (Requires: {activeBulkActionModal.validFrom.map(s => APPLICATION_STATUS_INFO[s]?.label || s).join(', ')})
                      </span>
                    </div>
                  ))}
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.76rem', color: 'var(--muted)' }}>
                  These candidates cannot transition to {APPLICATION_STATUS_INFO[activeBulkActionModal.targetStatus]?.label} from their current stage. They will remain completely untouched.
                </p>
              </div>
            )}

            <div style={{ marginTop: '14px' }}>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)', marginBottom: '6px' }}>
                Transition Note / Remarks (Optional)
              </label>
              <textarea
                rows="2"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--line)',
                  fontSize: '0.85rem',
                  fontFamily: 'inherit',
                  resize: 'vertical'
                }}
                placeholder="Add optional notes for status history and candidate notifications..."
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--line)' }}>
            <button
              type="button"
              className="ghost"
              onClick={() => setActiveBulkActionModal(null)}
              disabled={bulkReviewing}
            >
              Cancel
            </button>
            <button
              type="button"
              className={activeBulkActionModal.targetStatus === 'REJECTED' ? 'danger' : 'primary'}
              onClick={handleExecuteBulkAction}
              disabled={bulkReviewing || activeBulkActionModal.eligibleApps.length === 0}
            >
              {bulkReviewing ? 'Processing…' : `Confirm ${activeBulkActionModal.actionVerb} (${activeBulkActionModal.eligibleApps.length})`}
            </button>
          </div>
        </Modal>
      )}
    </PortalLayout>
  );
}
