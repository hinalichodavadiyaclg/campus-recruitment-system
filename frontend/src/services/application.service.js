import { apiRequest } from './api.js';

export const applicationService = {
  /**
   * Submit an application for an open job (Student only)
   * @param {string|Object} payload - Either jobId string or { jobId, customResume }
   */
  submitApplication: (payload) => {
    const body = typeof payload === 'string' ? { jobId: payload } : payload;
    return apiRequest('/api/applications', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  /**
   * Upload a job-specific resume PDF (Student only)
   * @param {FormData} formData - Multipart form containing 'file'
   */
  uploadResume: (formData) =>
    apiRequest('/api/applications/upload-resume', {
      method: 'POST',
      body: formData
    }),

  /**
   * List applications with pagination and filters
   * Automatically scoped on backend according to user role:
   * - Students see only their own applications
   * - Companies see only applicants for their own jobs
   * - Coordinators see only applicants in their department
   * - Placement Head & Super Admin oversee all
   * @param {Object} params - Query params (page, limit, jobId, studentId, companyId, status, recruitmentRound)
   */
  listApplications: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page);
    if (params.limit) searchParams.set('limit', params.limit);
    if (params.jobId) searchParams.set('jobId', params.jobId);
    if (params.studentId) searchParams.set('studentId', params.studentId);
    if (params.companyId) searchParams.set('companyId', params.companyId);
    if (params.status) searchParams.set('status', params.status);
    if (params.recruitmentRound) searchParams.set('recruitmentRound', params.recruitmentRound);
    if (params.passingYear !== undefined && params.passingYear !== null && params.passingYear !== '') {
      searchParams.set('passingYear', params.passingYear);
    }
    if (params.minCgpa !== undefined && params.minCgpa !== null && params.minCgpa !== '') {
      searchParams.set('minCgpa', params.minCgpa);
    }
    if (params.search && params.search.trim()) {
      searchParams.set('search', params.search.trim());
    }
    const qs = searchParams.toString();
    return apiRequest(`/api/applications${qs ? `?${qs}` : ''}`);
  },

  /**
   * Get single application by ID with snapshots and audit history
   * @param {string} id - Application ID
   */
  getApplicationById: (id) => apiRequest(`/api/applications/${id}`),

  /**
   * Advance or update application stage
   * @param {string} id - Application ID
   * @param {Object} payload - { status: 'UNDER_REVIEW'|'SHORTLISTED'|'ASSESSMENT'|'INTERVIEW'|'SELECTED'|'REJECTED', note?: string, reviewerNotes?: string }
   */
  updateApplicationStatus: (id, { status, note, reviewerNotes }) =>
    apiRequest(`/api/applications/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note, reviewerNotes })
    }),

  /**
   * Candidate withdrawal of pending/active application
   * @param {string} id - Application ID
   * @param {Object} payload - { reason?: string }
   */
  withdrawApplication: (id, { reason } = {}) =>
    apiRequest(`/api/applications/${id}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    }),

  /**
   * Bulk update status for multiple applications (e.g. Bulk Start Review)
   * @param {string[]} applicationIds - Array of application IDs
   * @param {Object} payload - { status, note, reviewerNotes }
   */
  bulkUpdateStatus: (applicationIds, { status, note, reviewerNotes } = {}) =>
    apiRequest('/api/applications/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ applicationIds, status, note, reviewerNotes })
    })
};
