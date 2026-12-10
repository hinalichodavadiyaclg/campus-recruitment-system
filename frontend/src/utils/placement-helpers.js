/**
 * Placement Status Configuration and Presentation Helpers
 */

export const PLACEMENT_STATUS_CONFIG = {
  SELECTED: {
    label: 'Selected',
    description: 'Candidate selected from interview rounds. Pending employment offer extension.',
    badgeClass: 'status-badge-selected',
    color: '#0284c7',
    bgColor: '#e0f2fe'
  },
  OFFERED: {
    label: 'Offer Extended',
    description: 'Company extended formal employment offer. Awaiting student decision.',
    badgeClass: 'status-badge-offered',
    color: '#7c3aed',
    bgColor: '#f3e8ff'
  },
  ACCEPTED: {
    label: 'Offer Accepted',
    description: 'Student accepted the employment offer. Pending joining date confirmation.',
    badgeClass: 'status-badge-accepted',
    color: '#16a34a',
    bgColor: '#dcfce7'
  },
  OFFER_DECLINED: {
    label: 'Offer Declined',
    description: 'Student declined the employment offer.',
    badgeClass: 'status-badge-declined',
    color: '#64748b',
    bgColor: '#f1f5f9'
  },
  JOINED: {
    label: 'Joined / Placed',
    description: 'Candidate has officially reported to the company and joined. Officially placed!',
    badgeClass: 'status-badge-joined',
    color: '#0d9488',
    bgColor: '#ccfbf1'
  },
  OFFER_REVOKED: {
    label: 'Offer Revoked',
    description: 'Offer was revoked by company or administrative oversight.',
    badgeClass: 'status-badge-revoked',
    color: '#dc2626',
    bgColor: '#fee2e2'
  }
};

/**
 * Format salary in INR format (e.g. ₹8,50,000 / year)
 */
export function formatSalary(amount) {
  if (amount === null || amount === undefined || amount === '') return '-';
  const num = Number(amount);
  if (isNaN(num)) return '-';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(num);
  } catch {
    return `₹${num.toLocaleString()}`;
  }
}

/**
 * Format date string to readable Indian standard date
 */
export function formatPlacementDate(date) {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Format date-time string
 */
export function formatPlacementDateTime(date) {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}
