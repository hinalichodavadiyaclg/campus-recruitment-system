import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PortalLayout } from '../../components/layout/PortalLayout.jsx';
import { Loading } from '../../components/common/Loading.jsx';
import { placementService } from '../../services/placement.service.js';
import { departmentService } from '../../services/department.service.js';
import { courseService } from '../../services/course.service.js';
import { companyService } from '../../services/company.service.js';
import { jobService } from '../../services/job.service.js';
import {
  SearchIcon,
  FilterIcon,
  DownloadIcon,
  RefreshCwIcon,
  EyeIcon,
  CheckCircleIcon,
  XIcon,
  BuildingIcon,
  AwardIcon,
  UserCheckIcon,
  ChevronDownIcon
} from '../../components/common/Icons.jsx';
import {
  PLACEMENT_STATUS_CONFIG,
  formatSalary,
  formatPlacementDate
} from '../../utils/placement-helpers.js';

import { PlacementDetailsModal } from './PlacementDetailsModal.jsx';
import { PlacementOfferModal } from './PlacementOfferModal.jsx';
import { PlacementResponseModal } from './PlacementResponseModal.jsx';
import { PlacementJoiningModal } from './PlacementJoiningModal.jsx';
import { PlacementRevokeModal } from './PlacementRevokeModal.jsx';
import { PlacementCorrectionModal } from './PlacementCorrectionModal.jsx';
import './Placements.css';

export function PlacementsPage() {
  const { user, role } = useAuth();
  const { toast } = useToast();

  const isStudent = user?.userType === 'STUDENT' || role?.id === 'ROLE_STUDENT' || user?.roleId === 'ROLE_STUDENT';
  const isCompany = user?.userType === 'COMPANY' || role?.id === 'ROLE_COMPANY' || user?.roleId === 'ROLE_COMPANY';
  const isPlacementHead = role?.id === 'ROLE_PLACEMENT_HEAD' || user?.roleId === 'ROLE_PLACEMENT_HEAD';
  const isSuperAdmin = role?.id === 'ROLE_SUPER_ADMIN' || user?.roleId === 'ROLE_SUPER_ADMIN';
  const isCoordinator = role?.id === 'ROLE_PLACEMENT_COORDINATOR' || user?.roleId === 'ROLE_PLACEMENT_COORDINATOR';
  const isStaff = isPlacementHead || isSuperAdmin || isCoordinator;

  // Placement Records & Statistics
  const [placements, setPlacements] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [statistics, setStatistics] = useState({
    totalSelected: 0,
    totalOffered: 0,
    totalAccepted: 0,
    totalDeclined: 0,
    totalJoined: 0,
    totalRevoked: 0
  });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Dropdown reference data
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [jobs, setJobs] = useState([]);

  // Pagination & Sorting state
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [sortBy, setSortBy] = useState('selectionDate');
  const [sortOrder, setSortOrder] = useState('desc');

  // Filter state
  const [filters, setFilters] = useState({
    search: '',
    departmentId: '',
    courseId: '',
    companyId: '',
    jobId: '',
    passingYear: '',
    status: '',
    selectedFrom: '',
    selectedTo: '',
    joiningFrom: '',
    joiningTo: '',
    isJoined: ''
  });

  // Modal states
  const [selectedPlacementId, setSelectedPlacementId] = useState(null);
  const [activeModal, setActiveModal] = useState(null); // 'details' | 'offer' | 'respond' | 'join' | 'revoke' | 'correction'
  const [modalPlacement, setModalPlacement] = useState(null);

  // Load dropdown options for filters
  useEffect(() => {
    departmentService.listDepartments({ limit: 100 })
      .then((res) => setDepartments(res?.items || res || []))
      .catch(() => {});

    courseService.listCourses({ limit: 100 })
      .then((res) => setCourses(res?.items || res || []))
      .catch(() => {});

    if (!isCompany) {
      companyService.listCompanies({ limit: 100 })
        .then((res) => setCompanies(res?.items || res || []))
        .catch(() => {});
    }

    jobService.listJobs({ limit: 100 })
      .then((res) => setJobs(res?.items || res || []))
      .catch(() => {});
  }, [isCompany]);

  // Fetch placement records and backend statistics
  const fetchPlacements = useCallback(async () => {
    setLoading(true);
    try {
      const queryParams = {
        page,
        limit,
        sortBy,
        sortOrder,
        ...filters
      };

      // Clean empty keys
      Object.keys(queryParams).forEach((k) => {
        if (queryParams[k] === '' || queryParams[k] === null || queryParams[k] === undefined) {
          delete queryParams[k];
        }
      });

      const data = await placementService.listPlacements(queryParams);
      setPlacements(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.statistics) {
        setStatistics(data.statistics);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to fetch placement records.');
    } finally {
      setLoading(false);
    }
  }, [page, limit, sortBy, sortOrder, filters, toast]);

  useEffect(() => {
    fetchPlacements();
  }, [fetchPlacements]);

  // Handle Filter Change
  const handleFilterChange = (name, value) => {
    setFilters((prev) => {
      const next = { ...prev, [name]: value };
      // Prevent conflicting status and isJoined values
      if (name === 'isJoined' && value === 'true' && next.status && next.status !== 'JOINED') {
        next.status = '';
      }
      if (name === 'status' && value && value !== 'JOINED' && next.isJoined === 'true') {
        next.isJoined = '';
      }
      return next;
    });
    setPage(1); // Reset to first page
  };

  // Card filter toggle
  const handleCardFilterClick = (targetStatus, targetJoined) => {
    setFilters((prev) => {
      // Toggle off if already active
      if (targetJoined === 'true' && prev.isJoined === 'true') {
        return { ...prev, isJoined: '', status: '' };
      }
      if (targetStatus && prev.status === targetStatus && !prev.isJoined) {
        return { ...prev, status: '', isJoined: '' };
      }
      return {
        ...prev,
        status: targetStatus || '',
        isJoined: targetJoined || ''
      };
    });
    setPage(1);
  };

  // Clear all filters
  const handleClearFilters = () => {
    setFilters({
      search: '',
      departmentId: '',
      courseId: '',
      companyId: '',
      jobId: '',
      passingYear: '',
      status: '',
      selectedFrom: '',
      selectedTo: '',
      joiningFrom: '',
      joiningTo: '',
      isJoined: ''
    });
    setPage(1);
  };

  // Check active filters count
  const activeFiltersCount = useMemo(() => {
    return Object.entries(filters).filter(([_, val]) => val !== '' && val !== null && val !== undefined).length;
  }, [filters]);

  // Handle Sorting
  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('desc');
    }
    setPage(1);
  };

  // Handle Export (CSV or Excel)
  const handleExport = async (format) => {
    setShowExportMenu(false);
    setExporting(true);
    try {
      const queryParams = {
        sortBy,
        sortOrder,
        ...filters
      };
      Object.keys(queryParams).forEach((k) => {
        if (queryParams[k] === '' || queryParams[k] === null || queryParams[k] === undefined) {
          delete queryParams[k];
        }
      });

      const result = await placementService.exportPlacements(format, queryParams);
      toast.success(`Export completed successfully (${result.filename}).`);
    } catch (err) {
      toast.error(err.message || `Failed to export ${format.toUpperCase()} file.`);
    } finally {
      setExporting(false);
    }
  };

  // Open Details Modal
  const openDetails = (placement) => {
    setSelectedPlacementId(placement._id || placement.placementId);
    setModalPlacement(placement);
    setActiveModal('details');
  };

  // Open Action Modal from Table or Details
  const handleActionTrigger = (action, placement) => {
    setModalPlacement(placement);
    setActiveModal(action);
  };

  // Refresh after any action
  const handleModalSuccess = () => {
    fetchPlacements();
  };

  // Close modals
  const closeModal = () => {
    setActiveModal(null);
    setModalPlacement(null);
  };

  return (
    <PortalLayout>
      <div className="page">
        {/* Page Header */}
        <div className="page-header">
          <div>
            <div className="page-breadcrumb">
              Recruitment / <b>Placements</b>
            </div>
            <h1>Placement Management</h1>
            <p>
              Official student placement records, employment offers, joining confirmations, and institutional reporting.
            </p>
          </div>

          <div className="placement-page-actions">
            <button
              type="button"
              className="ghost flex items-center gap-1.5"
              onClick={fetchPlacements}
              disabled={loading}
              title="Refresh Records"
            >
              <RefreshCwIcon size={15} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>

            {/* Export Dropdown Button (available for Staff and Company) */}
            {!isStudent && (
              <div className="export-dropdown-wrapper">
                <button
                  type="button"
                  className="primary flex items-center gap-1.5"
                  onClick={() => setShowExportMenu((prev) => !prev)}
                  disabled={exporting || loading}
                >
                  <DownloadIcon size={15} />
                  <span>{exporting ? 'Exporting…' : 'Export Roster'}</span>
                  <ChevronDownIcon size={14} />
                </button>

                {showExportMenu && (
                  <div className="export-menu">
                    <button
                      type="button"
                      className="export-item-btn"
                      onClick={() => handleExport('csv')}
                    >
                      <DownloadIcon size={14} />
                      <span>Export as CSV (.csv)</span>
                    </button>
                    <button
                      type="button"
                      className="export-item-btn"
                      onClick={() => handleExport('excel')}
                    >
                      <DownloadIcon size={14} />
                      <span>Export as Excel (.xlsx)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 1. Summary Statistics Cards - Students Joined FIRST */}
        <div className="placement-summary-grid">
          {/* Card 1: Students Joined (Actual Placed Metric) - FIRST BADGE */}
          <div
            className={`summary-card joined-card interactive-card ${filters.isJoined === 'true' || filters.status === 'JOINED' ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('', 'true')}
            title="Click to view all officially Placed (Joined) students"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Students Joined</span>
              <UserCheckIcon size={16} color="#0d9488" />
            </div>
            <div className="summary-card-count">{statistics.totalJoined}</div>
            <span className="summary-card-desc font-bold text-teal">Actual Placed Metric</span>
          </div>

          {/* Card 2: Total Selected */}
          <div
            className={`summary-card selected-card interactive-card ${filters.status === 'SELECTED' && !filters.isJoined ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('SELECTED', '')}
            title="Click to view students with cleared interviews"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Total Selected</span>
              <AwardIcon size={16} color="#0284c7" />
            </div>
            <div className="summary-card-count">{statistics.totalSelected}</div>
            <span className="summary-card-desc">Interview cleared</span>
          </div>

          {/* Card 3: Offers Extended */}
          <div
            className={`summary-card offered-card interactive-card ${filters.status === 'OFFERED' && !filters.isJoined ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('OFFERED', '')}
            title="Click to view formal offers extended"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Offers Extended</span>
              <AwardIcon size={16} color="#8b5cf6" />
            </div>
            <div className="summary-card-count">{statistics.totalOffered}</div>
            <span className="summary-card-desc">Formal offers issued</span>
          </div>

          {/* Card 4: Offers Accepted */}
          <div
            className={`summary-card accepted-card interactive-card ${filters.status === 'ACCEPTED' && !filters.isJoined ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('ACCEPTED', '')}
            title="Click to view accepted offers"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Offers Accepted</span>
              <CheckCircleIcon size={16} color="#16a34a" />
            </div>
            <div className="summary-card-count">{statistics.totalAccepted}</div>
            <span className="summary-card-desc">Candidate agreed</span>
          </div>

          {/* Card 5: Offers Declined */}
          <div
            className={`summary-card declined-card interactive-card ${filters.status === 'OFFER_DECLINED' && !filters.isJoined ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('OFFER_DECLINED', '')}
            title="Click to view declined offers"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Offers Declined</span>
              <XIcon size={16} color="#64748b" />
            </div>
            <div className="summary-card-count">{statistics.totalDeclined}</div>
            <span className="summary-card-desc">Student opted out</span>
          </div>

          {/* Card 6: Offers Revoked */}
          <div
            className={`summary-card revoked-card interactive-card ${filters.status === 'OFFER_REVOKED' && !filters.isJoined ? 'active-card' : ''}`}
            onClick={() => handleCardFilterClick('OFFER_REVOKED', '')}
            title="Click to view revoked offers"
          >
            <div className="summary-card-header">
              <span className="summary-card-title">Offers Revoked</span>
              <XIcon size={16} color="#ef4444" />
            </div>
            <div className="summary-card-count">{statistics.totalRevoked}</div>
            <span className="summary-card-desc">Withdrawn / Cancelled</span>
          </div>
        </div>

        {/* 2. Filters & Search Section */}
        <div className="placement-filters-container">
          {/* Row 1: Search + Placed/Joined Status + Department */}
          <div className="filters-primary-row">
            <div className="filter-item search-filter-item">
              <label>Search Records</label>
              <div className="search-field-wrapper">
                <SearchIcon size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search by student name, roll/university ID, email, company, job title, or placement ID..."
                  value={filters.search}
                  onChange={(e) => handleFilterChange('search', e.target.value)}
                />
                {filters.search && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => handleFilterChange('search', '')}
                    title="Clear search"
                  >
                    <XIcon size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Placed / Joined Status Filter */}
            <div className="filter-item primary-row-filter">
              <label>Placed / Joined Status</label>
              <select
                value={filters.isJoined}
                onChange={(e) => handleFilterChange('isJoined', e.target.value)}
              >
                <option value="">Joined Status: All</option>
                <option value="true">Students Placed (Joined Only)</option>
                <option value="false">Not Yet Joined</option>
              </select>
            </div>

            {/* Department Filter */}
            {!isCoordinator && (
              <div className="filter-item primary-row-filter">
                <label>Department</label>
                <select
                  value={filters.departmentId}
                  onChange={(e) => handleFilterChange('departmentId', e.target.value)}
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Row 2: Placement Stage | Course / Program | Company | Job Posting | Passing Batch */}
          <div className="filters-grid-row">
            {/* Placement Stage Status */}
            <div className="filter-item">
              <label>Placement Stage</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
              >
                <option value="">All Placement Stages</option>
                <option value="SELECTED">Selected (Interview Cleared)</option>
                <option value="OFFERED">Offer Extended</option>
                <option value="ACCEPTED">Offer Accepted</option>
                <option value="JOINED">Joined (Confirmed)</option>
                <option value="OFFER_DECLINED">Offer Declined</option>
                <option value="OFFER_REVOKED">Offer Revoked</option>
              </select>
            </div>

            {/* Course Filter */}
            <div className="filter-item">
              <label>Course / Program</label>
              <select
                value={filters.courseId}
                onChange={(e) => handleFilterChange('courseId', e.target.value)}
              >
                <option value="">All Courses</option>
                {courses.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Company Filter (for Staff and Super Admin) */}
            {!isCompany && (
              <div className="filter-item">
                <label>Company</label>
                <select
                  value={filters.companyId}
                  onChange={(e) => handleFilterChange('companyId', e.target.value)}
                >
                  <option value="">All Companies</option>
                  {companies.map((comp) => (
                    <option key={comp._id} value={comp._id}>
                      {comp.companyName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Job Filter */}
            <div className="filter-item">
              <label>Job Posting</label>
              <select
                value={filters.jobId}
                onChange={(e) => handleFilterChange('jobId', e.target.value)}
              >
                <option value="">All Job Roles</option>
                {jobs.map((j) => (
                  <option key={j._id} value={j._id}>
                    {j.title} ({j.jobId || 'Job'})
                  </option>
                ))}
              </select>
            </div>

            {/* Passing Year Filter */}
            <div className="filter-item">
              <label>Passing Batch</label>
              <select
                value={filters.passingYear}
                onChange={(e) => handleFilterChange('passingYear', e.target.value)}
              >
                <option value="">All Passing Batches</option>
                <option value="2027">2027 Batch</option>
                <option value="2026">2026 Batch</option>
                <option value="2025">2025 Batch</option>
                <option value="2024">2024 Batch</option>
              </select>
            </div>
          </div>

          {/* Date range filters */}
          <div className="date-filters-row">
            <div className="filter-item">
              <label>Selected From</label>
              <input
                type="date"
                value={filters.selectedFrom}
                onChange={(e) => handleFilterChange('selectedFrom', e.target.value)}
              />
            </div>

            <div className="filter-item">
              <label>Selected To</label>
              <input
                type="date"
                value={filters.selectedTo}
                onChange={(e) => handleFilterChange('selectedTo', e.target.value)}
              />
            </div>

            <div className="filter-item">
              <label>Joining From</label>
              <input
                type="date"
                value={filters.joiningFrom}
                onChange={(e) => handleFilterChange('joiningFrom', e.target.value)}
              />
            </div>

            <div className="filter-item">
              <label>Joining To</label>
              <input
                type="date"
                value={filters.joiningTo}
                onChange={(e) => handleFilterChange('joiningTo', e.target.value)}
              />
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeFiltersCount > 0 && (
            <div className="active-filters-chips">
              <span className="active-filters-label">Active Filters ({activeFiltersCount}):</span>
              {filters.isJoined === 'true' && (
                <span className="filter-chip">
                  Joined: Placed Students
                  <button type="button" onClick={() => handleFilterChange('isJoined', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.isJoined === 'false' && (
                <span className="filter-chip">
                  Joined: Not Joined
                  <button type="button" onClick={() => handleFilterChange('isJoined', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.search && (
                <span className="filter-chip">
                  Search: "{filters.search}"
                  <button type="button" onClick={() => handleFilterChange('search', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.status && (
                <span className="filter-chip">
                  Status: {filters.status}
                  <button type="button" onClick={() => handleFilterChange('status', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.departmentId && (
                <span className="filter-chip">
                  Department: {departments.find(d => d._id === filters.departmentId)?.name || 'Selected'}
                  <button type="button" onClick={() => handleFilterChange('departmentId', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.courseId && (
                <span className="filter-chip">
                  Course: {courses.find(c => c._id === filters.courseId)?.name || 'Selected'}
                  <button type="button" onClick={() => handleFilterChange('courseId', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.companyId && (
                <span className="filter-chip">
                  Company: {companies.find(c => c._id === filters.companyId)?.companyName || 'Selected'}
                  <button type="button" onClick={() => handleFilterChange('companyId', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.jobId && (
                <span className="filter-chip">
                  Job: {jobs.find(j => j._id === filters.jobId)?.title || 'Selected'}
                  <button type="button" onClick={() => handleFilterChange('jobId', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.passingYear && (
                <span className="filter-chip">
                  Batch: {filters.passingYear}
                  <button type="button" onClick={() => handleFilterChange('passingYear', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.selectedFrom && (
                <span className="filter-chip">
                  Selected &gt;= {filters.selectedFrom}
                  <button type="button" onClick={() => handleFilterChange('selectedFrom', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.selectedTo && (
                <span className="filter-chip">
                  Selected &lt;= {filters.selectedTo}
                  <button type="button" onClick={() => handleFilterChange('selectedTo', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.joiningFrom && (
                <span className="filter-chip">
                  Joining &gt;= {filters.joiningFrom}
                  <button type="button" onClick={() => handleFilterChange('joiningFrom', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              {filters.joiningTo && (
                <span className="filter-chip">
                  Joining &lt;= {filters.joiningTo}
                  <button type="button" onClick={() => handleFilterChange('joiningTo', '')} title="Remove filter">
                    <XIcon size={12} />
                  </button>
                </span>
              )}
              <button
                type="button"
                className="reset-filters-btn"
                onClick={handleClearFilters}
                title="Reset all filters to view all records"
              >
                <RefreshCwIcon size={12} />
                <span>Reset Filters</span>
              </button>
            </div>
          )}
        </div>

        {/* 3. Placement Records Table */}
        <div className="placement-table-card">
          <div className="placement-table-header-info">
            <div>
              Showing <strong>{placements.length}</strong> of <strong>{total}</strong> verified placement record(s)
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">Rows per page:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className="text-xs p-1 rounded border border-slate-300"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <div className="placement-table-scroll">
            <table className="placement-data-table">
              <thead>
                <tr>
                  <th>Placement ID</th>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Course / Branch</th>
                  <th>Batch</th>
                  <th>Company</th>
                  <th>Job Title</th>
                  <th
                    className="sortable-th"
                    onClick={() => handleSort('selectionDate')}
                    title="Sort by Selection Date"
                  >
                    Selection Date {sortBy === 'selectionDate' && (sortOrder === 'asc' ? '▲' : '▼')}
                  </th>
                  <th
                    className="sortable-th"
                    onClick={() => handleSort('salary')}
                    title="Sort by Salary"
                  >
                    Salary (CTC) {sortBy === 'salary' && (sortOrder === 'asc' ? '▲' : '▼')}
                  </th>
                  <th
                    className="sortable-th"
                    onClick={() => handleSort('status')}
                    title="Sort by Status"
                  >
                    Placement Status {sortBy === 'status' && (sortOrder === 'asc' ? '▲' : '▼')}
                  </th>
                  <th
                    className="sortable-th"
                    onClick={() => handleSort('joiningDate')}
                    title="Sort by Joining Date"
                  >
                    Joining Date {sortBy === 'joiningDate' && (sortOrder === 'asc' ? '▲' : '▼')}
                  </th>
                  <th style={{ textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: '40px' }}>
                      <Loading message="Loading placement records…" />
                    </td>
                  </tr>
                ) : placements.length === 0 ? (
                  <tr>
                    <td colSpan={13}>
                      <div className="empty-table-state">
                        <AwardIcon size={36} color="#94a3b8" />
                        <h3>No Placement Records Found</h3>
                        <p>
                          {activeFiltersCount > 0
                            ? 'No placement records match the selected filter criteria. Try adjusting or clearing your filters.'
                            : 'No selected students have been recorded yet. When candidates are selected in recruitment, they will appear here automatically.'}
                        </p>
                        {activeFiltersCount > 0 && (
                          <button
                            type="button"
                            className="secondary btn-sm"
                            onClick={handleClearFilters}
                          >
                            Reset Filters
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  placements.map((p) => {
                    const st = p.studentSnapshot || {};
                    const co = p.companySnapshot || {};
                    const jb = p.jobSnapshot || {};
                    const statusConf = PLACEMENT_STATUS_CONFIG[p.status] || {};

                    return (
                      <tr
                        key={p._id}
                        className="placement-table-row clickable-row"
                        onClick={() => openDetails(p)}
                        title="Click row to view full placement details"
                      >
                        <td>
                          <span className="placement-id-pill">{p.placementId}</span>
                        </td>
                        <td className="font-mono text-xs">{st.universityId || '-'}</td>
                        <td>
                          <div className="student-col">
                            <span className="student-name">{st.firstName} {st.lastName}</span>
                            <span className="student-sub">{st.email}</span>
                          </div>
                        </td>
                        <td>{st.department || '-'}</td>
                        <td>{st.branch || '-'}</td>
                        <td>{st.passingYear || '-'}</td>
                        <td className="font-semibold">{co.companyName || '-'}</td>
                        <td>
                          <div className="job-role-col">
                            <span className="font-medium text-ink">{jb.title || p.offeredDesignation || '-'}</span>
                            {p.offeredDesignation && jb.title && p.offeredDesignation.trim().toLowerCase() !== jb.title.trim().toLowerCase() && (
                              <span className="job-designation-sub">Role: {p.offeredDesignation}</span>
                            )}
                          </div>
                        </td>
                        <td className="whitespace-nowrap">{formatPlacementDate(p.selectionDate)}</td>
                        <td className="font-semibold whitespace-nowrap">{formatSalary(p.salary)}</td>
                        <td>
                          <span className={`placement-badge ${statusConf.badgeClass || ''}`}>
                            {statusConf.label || p.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap font-medium">
                          {p.isJoined ? (
                            <span className="text-teal flex items-center gap-1 font-semibold">
                              <CheckCircleIcon size={14} color="#0d9488" />
                              {formatPlacementDate(p.joiningDate)}
                            </span>
                          ) : p.joiningDate ? (
                            formatPlacementDate(p.joiningDate)
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <div className="table-action-btns justify-center">
                            {/* Standard Details Button */}
                            <button
                              type="button"
                              className="ghost btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                openDetails(p);
                              }}
                              title="View Full Record Details"
                            >
                              <EyeIcon size={14} />
                              <span>Details</span>
                            </button>

                            {/* Contextual Quick Actions */}
                            {(isCompany || isStaff) && p.status === 'SELECTED' && (
                              <button
                                type="button"
                                className="primary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleActionTrigger('offer', p);
                                }}
                                title="Extend Employment Offer"
                              >
                                Offer
                              </button>
                            )}

                            {isStudent && p.status === 'OFFERED' && (
                              <button
                                type="button"
                                className="primary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleActionTrigger('respond', p);
                                }}
                                title="Respond to Offer"
                              >
                                Respond
                              </button>
                            )}

                            {(isCompany || isStaff) && p.status === 'ACCEPTED' && (
                              <button
                                type="button"
                                className="primary btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleActionTrigger('join', p);
                                }}
                                title="Confirm Joining"
                              >
                                Join
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="placement-pagination-bar">
              <span className="text-sm text-muted">
                Page <strong>{page}</strong> of <strong>{totalPages}</strong>
              </span>

              <div className="pagination-controls">
                <button
                  type="button"
                  className="ghost btn-sm"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="ghost btn-sm"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Details View Modal */}
      {activeModal === 'details' && (
        <PlacementDetailsModal
          isOpen={true}
          onClose={closeModal}
          placementId={selectedPlacementId}
          initialPlacement={modalPlacement}
          user={user}
          role={role}
          onActionTrigger={(action, p) => handleActionTrigger(action, p)}
        />
      )}

      {/* Offer Modal */}
      {activeModal === 'offer' && modalPlacement && (
        <PlacementOfferModal
          isOpen={true}
          onClose={closeModal}
          placement={modalPlacement}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Student Response Modal */}
      {activeModal === 'respond' && modalPlacement && (
        <PlacementResponseModal
          isOpen={true}
          onClose={closeModal}
          placement={modalPlacement}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Joining Modal */}
      {activeModal === 'join' && modalPlacement && (
        <PlacementJoiningModal
          isOpen={true}
          onClose={closeModal}
          placement={modalPlacement}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Revoke Modal */}
      {activeModal === 'revoke' && modalPlacement && (
        <PlacementRevokeModal
          isOpen={true}
          onClose={closeModal}
          placement={modalPlacement}
          onSuccess={handleModalSuccess}
        />
      )}

      {/* Correction Modal */}
      {activeModal === 'correction' && modalPlacement && (
        <PlacementCorrectionModal
          isOpen={true}
          onClose={closeModal}
          placement={modalPlacement}
          onSuccess={handleModalSuccess}
        />
      )}
    </PortalLayout>
  );
}
