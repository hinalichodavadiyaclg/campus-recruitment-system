import { apiRequest, getToken } from './api.js';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export const placementService = {
  /**
   * List placement records with server-side filtering, sorting, and pagination.
   * Returns: { items, total, page, limit, totalPages, statistics }
   */
  listPlacements: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page);
    if (params.limit) searchParams.set('limit', params.limit);
    if (params.search && params.search.trim()) searchParams.set('search', params.search.trim());
    if (params.departmentId) searchParams.set('departmentId', params.departmentId);
    if (params.department) searchParams.set('department', params.department);
    if (params.courseId) searchParams.set('courseId', params.courseId);
    if (params.course) searchParams.set('course', params.course);
    if (params.companyId) searchParams.set('companyId', params.companyId);
    if (params.company) searchParams.set('company', params.company);
    if (params.jobId) searchParams.set('jobId', params.jobId);
    if (params.passingYear) searchParams.set('passingYear', params.passingYear);
    if (params.status) searchParams.set('status', params.status);
    if (params.selectedFrom) searchParams.set('selectedFrom', params.selectedFrom);
    if (params.selectedTo) searchParams.set('selectedTo', params.selectedTo);
    if (params.joiningFrom) searchParams.set('joiningFrom', params.joiningFrom);
    if (params.joiningTo) searchParams.set('joiningTo', params.joiningTo);
    if (params.isJoined !== undefined && params.isJoined !== null && params.isJoined !== '') {
      searchParams.set('isJoined', String(params.isJoined));
    }
    if (params.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder);

    const qs = searchParams.toString();
    return apiRequest(`/api/placements${qs ? `?${qs}` : ''}`);
  },

  /**
   * Get single placement details by ID (business ID or ObjectId).
   */
  getPlacementById: (id) => apiRequest(`/api/placements/${id}`),

  /**
   * Upload an official offer letter document (PDF / Word)
   * @param {FormData} formData
   */
  uploadOfferLetter: (formData) =>
    apiRequest('/api/placements/upload-offer-letter', {
      method: 'POST',
      body: formData
    }),

  /**
   * Issue / publish employment offer (Company recruiter)
   */
  issueOffer: (id, payload) =>
    apiRequest(`/api/placements/${id}/offer`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  /**
   * Student responds to offer (Accept or Decline)
   */
  respondToOffer: (id, payload) =>
    apiRequest(`/api/placements/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  /**
   * Record candidate joining confirmation (Company or Placement Staff)
   */
  recordJoining: (id, payload) =>
    apiRequest(`/api/placements/${id}/join`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  /**
   * Revoke offer (Company or Super Admin)
   */
  revokeOffer: (id, payload) =>
    apiRequest(`/api/placements/${id}/revoke`, {
      method: 'POST',
      body: JSON.stringify(payload)
    }),

  /**
   * Controlled administrative correction (Placement Head or Super Admin)
   */
  adminCorrection: (id, payload) =>
    apiRequest(`/api/placements/${id}/correction`, {
      method: 'PATCH',
      body: JSON.stringify(payload)
    }),

  /**
   * Export all matching placement records (CSV or Excel) matching active filters
   */
  exportPlacements: async (format = 'csv', params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.search && params.search.trim()) searchParams.set('search', params.search.trim());
    if (params.departmentId) searchParams.set('departmentId', params.departmentId);
    if (params.department) searchParams.set('department', params.department);
    if (params.courseId) searchParams.set('courseId', params.courseId);
    if (params.course) searchParams.set('course', params.course);
    if (params.companyId) searchParams.set('companyId', params.companyId);
    if (params.company) searchParams.set('company', params.company);
    if (params.jobId) searchParams.set('jobId', params.jobId);
    if (params.passingYear) searchParams.set('passingYear', params.passingYear);
    if (params.status) searchParams.set('status', params.status);
    if (params.selectedFrom) searchParams.set('selectedFrom', params.selectedFrom);
    if (params.selectedTo) searchParams.set('selectedTo', params.selectedTo);
    if (params.joiningFrom) searchParams.set('joiningFrom', params.joiningFrom);
    if (params.joiningTo) searchParams.set('joiningTo', params.joiningTo);
    if (params.isJoined !== undefined && params.isJoined !== null && params.isJoined !== '') {
      searchParams.set('isJoined', String(params.isJoined));
    }
    if (params.sortBy) searchParams.set('sortBy', params.sortBy);
    if (params.sortOrder) searchParams.set('sortOrder', params.sortOrder);

    const token = getToken();
    const headers = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const endpoint = format === 'excel' ? '/api/placements/export/excel' : '/api/placements/export/csv';
    const qs = searchParams.toString();
    const url = `${BASE_URL}${endpoint}${qs ? `?${qs}` : ''}`;

    const response = await fetch(url, { headers });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const error = new Error(errorBody?.error?.message || `Failed to export ${format.toUpperCase()} file.`);
      error.status = response.status;
      throw error;
    }

    // Extract filename from Content-Disposition header if available
    let filename = `placements-export-${new Date().toISOString().split('T')[0]}.${format === 'excel' ? 'xlsx' : 'csv'}`;
    const disposition = response.headers.get('content-disposition');
    if (disposition && disposition.includes('filename=')) {
      const match = disposition.match(/filename=["']?([^"';]+)["']?/);
      if (match && match[1]) {
        filename = match[1];
      }
    }

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = downloadUrl;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.URL.revokeObjectURL(downloadUrl);

    return { filename };
  }
};
