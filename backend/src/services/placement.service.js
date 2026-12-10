import mongoose from 'mongoose';
import XLSX from 'xlsx';
import { Placement } from '../models/placement.model.js';
import { Application } from '../models/application.model.js';
import { Job } from '../models/job.model.js';
import { Student } from '../models/student.model.js';
import { Company } from '../models/company.model.js';
import { User } from '../models/user.model.js';
import { ROLE_IDS } from '../utils/access-constants.js';
import { AppError } from '../utils/app-error.js';
import { getCoordinatorDepartment } from '../utils/department-scope.js';
import { executeWithPlacementIdRetry, getNextCandidatePlacementId } from '../utils/placement-id.js';
import { findStudentByUserId } from './student.service.js';
import { findCompanyByUserId } from './company.service.js';
import { createNotification } from './notification.service.js';

export const ALLOWED_PLACEMENT_TRANSITIONS = {
  SELECTED: ['OFFERED', 'OFFER_REVOKED'],
  OFFERED: ['ACCEPTED', 'OFFER_DECLINED', 'OFFER_REVOKED'],
  ACCEPTED: ['JOINED', 'OFFER_REVOKED'],
  OFFER_DECLINED: [],
  JOINED: [],
  OFFER_REVOKED: []
};

/**
 * Formula Injection Protection:
 * Spreadsheet cells starting with =, +, -, @, \t, or \r can trigger macro/command execution in Excel.
 * Prefixing with single quote ensures strict plain-text interpretation.
 */
export function sanitizeCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  if (/^[=+\-@\t\r%]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export function formatCsvValue(value) {
  const sanitized = sanitizeCell(value);
  if (/[",\n\r]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

/**
 * Format a Date object to YYYY-MM-DD
 */
function formatDate(date) {
  if (!date) return '-';
  const d = new Date(date);
  if (isNaN(d.getTime())) return '-';
  return d.toISOString().split('T')[0];
}

/**
 * 1. Automatically create or synchronize Placement record when an Application is SELECTED
 */
export async function syncPlacementOnSelection({ application, actorId, selectionDate }) {
  if (!application || !application._id) return null;

  // Ensure idempotent single placement record per application attempt
  const existingPlacement = await Placement.findOne({ applicationId: application._id });
  if (existingPlacement) {
    return existingPlacement;
  }

  const [student, job, company] = await Promise.all([
    Student.findById(application.studentId).lean(),
    Job.findById(application.jobId).lean(),
    Company.findById(application.companyId).lean()
  ]);

  if (!student || !job || !company) {
    throw new AppError(404, 'RELATED_DOCUMENTS_NOT_FOUND', 'Could not resolve student, job, or company for placement record.');
  }

  const studentSnapshot = {
    firstName: student.firstName,
    lastName: student.lastName,
    universityId: student.universityId,
    email: student.email,
    mobileNumber: student.mobileNumber || '',
    departmentId: student.departmentId || null,
    department: student.department || '',
    courseId: student.courseId || null,
    branch: student.branch || '',
    semester: student.semester || null,
    passingYear: student.passingYear || null,
    cgpa: student.cgpa || null
  };

  const companySnapshot = {
    companyName: company.companyName,
    companyId: company.companyId || '',
    industryType: company.industryType || '',
    hrRecruiterName: company.hrRecruiterName || '',
    email: company.email || ''
  };

  const jobSnapshot = {
    title: job.title,
    jobId: job.jobId || '',
    jobType: job.jobType || '',
    workMode: job.workMode || '',
    location: job.location || '',
    compensation: job.compensation || null
  };

  const finalSelectionDate = selectionDate ? new Date(selectionDate) : new Date();

  const placement = await executeWithPlacementIdRetry(async () => {
    const placementId = await getNextCandidatePlacementId();
    return await Placement.create({
      placementId,
      applicationId: application._id,
      attemptNumber: application.attemptNumber || 1,
      jobId: application.jobId,
      studentId: application.studentId,
      companyId: application.companyId,
      selectionDate: finalSelectionDate,
      status: 'SELECTED',
      studentSnapshot,
      companySnapshot,
      jobSnapshot,
      createdBy: actorId,
      updatedBy: actorId,
      history: [
        {
          action: 'SELECTED',
          changedBy: actorId,
          changedAt: finalSelectionDate,
          previousStatus: null,
          newStatus: 'SELECTED',
          note: 'Placement record automatically created upon application selection'
        }
      ]
    });
  });

  return placement;
}

/**
 * Helper to build filtering query honoring RBAC Scoping
 */
async function buildPlacementFilter(auth, query = {}) {
  const filter = {};

  // 1. RBAC Scoping
  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    const student = await findStudentByUserId(auth.userId);
    filter.studentId = student._id;
  } else if (auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY') {
    const company = await findCompanyByUserId(auth.userId);
    filter.companyId = company._id;
  } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
    const coordDept = await getCoordinatorDepartment(auth);
    if (!coordDept) {
      throw new AppError(403, 'FORBIDDEN', 'No valid department assignment found for this coordinator.');
    }
    filter.$or = [
      { 'studentSnapshot.departmentId': coordDept.departmentId },
      { 'studentSnapshot.department': new RegExp(`^${coordDept.departmentName.trim()}$`, 'i') }
    ];
  }
  // Placement Head & Super Admin have broad institution-wide visibility

  // 2. Query Filters
  if (query.departmentId && mongoose.Types.ObjectId.isValid(query.departmentId)) {
    if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
      const coordDept = await getCoordinatorDepartment(auth);
      if (String(coordDept.departmentId) !== String(query.departmentId)) {
        throw new AppError(403, 'FORBIDDEN', 'Placement Coordinators can only filter records within their assigned department.');
      }
    }
    filter['studentSnapshot.departmentId'] = new mongoose.Types.ObjectId(query.departmentId);
  } else if (query.department) {
    filter['studentSnapshot.department'] = new RegExp(query.department.trim(), 'i');
  }

  if (query.courseId && mongoose.Types.ObjectId.isValid(query.courseId)) {
    filter['studentSnapshot.courseId'] = new mongoose.Types.ObjectId(query.courseId);
  } else if (query.course) {
    filter['studentSnapshot.branch'] = new RegExp(query.course.trim(), 'i');
  }

  if (query.companyId && mongoose.Types.ObjectId.isValid(query.companyId)) {
    if (auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY') {
      const company = await findCompanyByUserId(auth.userId);
      if (String(company._id) !== String(query.companyId)) {
        throw new AppError(403, 'FORBIDDEN', 'Companies can only view their own placement records.');
      }
    }
    filter.companyId = new mongoose.Types.ObjectId(query.companyId);
  } else if (query.company) {
    filter['companySnapshot.companyName'] = new RegExp(query.company.trim(), 'i');
  }

  if (query.jobId && mongoose.Types.ObjectId.isValid(query.jobId)) {
    filter.jobId = new mongoose.Types.ObjectId(query.jobId);
  }

  if (query.passingYear !== undefined && query.passingYear !== '') {
    filter['studentSnapshot.passingYear'] = parseInt(query.passingYear, 10);
  }

  if (query.status) {
    filter.status = query.status;
  }

  const selectedFrom = query.selectedFrom || query.selectionDateFrom;
  const selectedTo = query.selectedTo || query.selectionDateTo;
  if (selectedFrom || selectedTo) {
    filter.selectionDate = {};
    if (selectedFrom) filter.selectionDate.$gte = new Date(selectedFrom);
    if (selectedTo) filter.selectionDate.$lte = new Date(selectedTo);
  }

  if (query.joiningFrom || query.joiningTo) {
    filter.joiningDate = {};
    if (query.joiningFrom) filter.joiningDate.$gte = new Date(query.joiningFrom);
    if (query.joiningTo) filter.joiningDate.$lte = new Date(query.joiningTo);
  }

  if (query.isJoined !== undefined && query.isJoined !== '') {
    filter.isJoined = query.isJoined === true || query.isJoined === 'true';
  }

  if (query.search) {
    const regex = new RegExp(query.search.trim(), 'i');
    const searchConditions = [
      { placementId: regex },
      { 'studentSnapshot.firstName': regex },
      { 'studentSnapshot.lastName': regex },
      { 'studentSnapshot.universityId': regex },
      { 'studentSnapshot.email': regex },
      { 'companySnapshot.companyName': regex },
      { 'jobSnapshot.title': regex }
    ];
    if (filter.$or) {
      filter.$and = filter.$and || [];
      filter.$and.push({ $or: filter.$or }, { $or: searchConditions });
      delete filter.$or;
    } else {
      filter.$or = searchConditions;
    }
  }

  return filter;
}

/**
 * 2. List Placements with Rich Filtering, Sorting, and Statistics
 */
export async function listPlacements({ auth, query = {} }) {
  const filter = await buildPlacementFilter(auth, query);

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const sort = {};
  if (query.sortBy) {
    const order = query.sortOrder === 'asc' ? 1 : -1;
    sort[query.sortBy] = order;
  } else {
    sort.selectionDate = -1;
    sort.createdAt = -1;
  }

  // For statistics aggregation, preserve cohort and scoping filters (role, department, company, passingYear, search)
  // but exclude status and isJoined so summary cards display overall totals across statuses
  const statsFilter = { ...filter };
  delete statsFilter.status;
  delete statsFilter.isJoined;

  const [items, total, statsAgg] = await Promise.all([
    Placement.find(filter)
      .populate('jobId', 'title jobId jobType location vacancies')
      .populate('companyId', 'companyName companyId industryType')
      .populate('studentId', 'firstName lastName universityId email department branch cgpa')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Placement.countDocuments(filter),
    Placement.aggregate([
      { $match: statsFilter },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);

  const statistics = {
    totalSelected: 0,
    totalOffered: 0,
    totalAccepted: 0,
    totalDeclined: 0,
    totalJoined: 0,
    totalRevoked: 0
  };

  for (const st of statsAgg) {
    if (st._id === 'SELECTED') statistics.totalSelected = st.count;
    else if (st._id === 'OFFERED') statistics.totalOffered = st.count;
    else if (st._id === 'ACCEPTED') statistics.totalAccepted = st.count;
    else if (st._id === 'OFFER_DECLINED') statistics.totalDeclined = st.count;
    else if (st._id === 'JOINED') statistics.totalJoined = st.count;
    else if (st._id === 'OFFER_REVOKED') statistics.totalRevoked = st.count;
  }

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    statistics
  };
}

/**
 * Helper to fetch placement and verify RBAC read access
 */
async function fetchPlacementWithAccess(id, auth) {
  let placement;
  if (mongoose.Types.ObjectId.isValid(id)) {
    placement = await Placement.findById(id);
  }
  if (!placement) {
    placement = await Placement.findOne({ placementId: String(id).trim().toUpperCase() });
  }
  if (!placement) {
    throw new AppError(404, 'PLACEMENT_NOT_FOUND', 'Placement record not found.');
  }

  // RBAC checks
  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    const student = await findStudentByUserId(auth.userId);
    if (String(placement.studentId) !== String(student._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view another candidate\'s placement record.');
    }
  } else if (auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY') {
    const company = await findCompanyByUserId(auth.userId);
    if (String(placement.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access placement records for other companies.');
    }
  } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
    const coordDept = await getCoordinatorDepartment(auth);
    const deptId = placement.studentSnapshot?.departmentId;
    const deptName = placement.studentSnapshot?.department;
    const matchesDeptId = deptId && String(deptId) === String(coordDept.departmentId);
    const matchesDeptName = deptName && deptName.trim().toLowerCase() === coordDept.departmentName.trim().toLowerCase();
    if (!matchesDeptId && !matchesDeptName) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view placement records outside your assigned department.');
    }
  }

  return placement;
}

/**
 * 3. Get Placement by ID
 */
export async function getPlacementById({ auth, id }) {
  const placement = await fetchPlacementWithAccess(id, auth);

  await placement.populate([
    { path: 'jobId', select: 'title jobId jobType workMode location compensation deadline' },
    { path: 'companyId', select: 'companyName companyId industryType website hrRecruiterName email' },
    { path: 'studentId', select: 'firstName lastName universityId email mobileNumber department branch cgpa' },
    { path: 'applicationId', select: 'applicationId attemptNumber recruitmentRound status jobSnapshot resumeSnapshot' },
    { path: 'history.changedBy', select: 'email userType employeeId universityId' }
  ]);

  return placement;
}

/**
 * 4. Company Issues / Publishes Employment Offer
 */
export async function issueOffer({ auth, id, body }) {
  const isCompany = auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY';
  const isPlacementStaff = [ROLE_IDS.PLACEMENT_HEAD, ROLE_IDS.SUPER_ADMIN, ROLE_IDS.PLACEMENT_COORDINATOR].includes(auth.roleId) || auth.userType === 'PLACEMENT';

  if (!isCompany && !isPlacementStaff) {
    throw new AppError(403, 'FORBIDDEN', 'Only authorized company recruiters or placement staff can issue employment offers.');
  }

  const placement = await fetchPlacementWithAccess(id, auth);

  if (isCompany) {
    const company = await findCompanyByUserId(auth.userId);
    if (String(placement.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only issue offers for your own company placement records.');
    }
  }

  if (placement.status === 'OFFER_REVOKED') {
    throw new AppError(400, 'OFFER_REVOKED', 'Cannot issue an offer on a revoked placement record.');
  }
  if (placement.status === 'OFFER_DECLINED') {
    throw new AppError(400, 'OFFER_DECLINED', 'Cannot issue an offer to a candidate who has declined the offer.');
  }
  if (placement.status === 'JOINED') {
    throw new AppError(400, 'ALREADY_JOINED', 'Candidate has already joined.');
  }

  const previousStatus = placement.status;
  placement.status = 'OFFERED';
  placement.offerDate = new Date();
  placement.offeredDesignation = body.offeredDesignation.trim();
  placement.salary = Number(body.salary);
  if (body.compensationDetails) placement.compensationDetails = body.compensationDetails;
  if (body.offerLetterUrl !== undefined) placement.offerLetterUrl = body.offerLetterUrl?.trim() || null;
  if (body.offerLetterFileName !== undefined) placement.offerLetterFileName = body.offerLetterFileName?.trim() || null;
  if (body.offerLetterFileSize !== undefined) placement.offerLetterFileSize = body.offerLetterFileSize || null;
  if (body.offerDeadline !== undefined) placement.offerDeadline = body.offerDeadline ? new Date(body.offerDeadline) : null;
  if (body.offerTerms !== undefined) placement.offerTerms = body.offerTerms?.trim() || null;

  placement.studentResponse = 'PENDING';
  placement.updatedBy = auth.userId;

  placement.history.push({
    action: 'OFFER_EXTENDED',
    changedBy: auth.userId,
    changedAt: new Date(),
    previousStatus,
    newStatus: 'OFFERED',
    note: body.note || `Offer issued: ${body.offeredDesignation} with CTC ₹${body.salary}`,
    details: {
      designation: body.offeredDesignation,
      salary: body.salary,
      offerDeadline: body.offerDeadline
    }
  });

  await placement.save();

  // Notify Student
  const student = await Student.findById(placement.studentId).lean();
  if (student?.userId) {
    await createNotification({
      recipientId: student.userId,
      type: 'SYSTEM',
      title: `Job Offer Extended: ${placement.companySnapshot?.companyName || 'Company'}`,
      message: `Congratulations! ${placement.companySnapshot?.companyName} has extended an employment offer for "${body.offeredDesignation}" with CTC of ₹${body.salary}.`,
      actionUrl: `#/my-offers`,
      dedupKey: `placement_offer_${placement._id}_${new Date(placement.offerDate).getTime()}`,
      metadata: { placementId: placement._id, designation: body.offeredDesignation, salary: body.salary }
    });
  }

  return placement;
}

/**
 * 5. Student Responds to Offer (Accept or Decline)
 */
export async function respondToOffer({ auth, id, body }) {
  if (auth.roleId !== ROLE_IDS.STUDENT && auth.userType !== 'STUDENT') {
    throw new AppError(403, 'FORBIDDEN', 'Only candidates can accept or decline their employment offers.');
  }
  const student = await findStudentByUserId(auth.userId);
  const placement = await fetchPlacementWithAccess(id, auth);

  if (String(placement.studentId) !== String(student._id)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only respond to your own employment offer.');
  }

  if (placement.status !== 'OFFERED') {
    throw new AppError(
      400,
      'INVALID_STATUS_FOR_RESPONSE',
      `Cannot respond to an offer in '${placement.status}' status. An active offer must be pending.`
    );
  }

  if (placement.offerDeadline && new Date() > new Date(placement.offerDeadline)) {
    throw new AppError(400, 'OFFER_DEADLINE_EXPIRED', 'The deadline to respond to this offer has passed.');
  }

  const previousStatus = placement.status;
  const isAccept = body.response === 'ACCEPTED';
  const newStatus = isAccept ? 'ACCEPTED' : 'OFFER_DECLINED';

  placement.status = newStatus;
  placement.studentResponse = body.response;
  placement.responseDate = new Date();
  placement.studentResponseNote = body.note?.trim() || null;
  placement.updatedBy = auth.userId;

  placement.history.push({
    action: isAccept ? 'OFFER_ACCEPTED' : 'OFFER_DECLINED',
    changedBy: auth.userId,
    changedAt: new Date(),
    previousStatus,
    newStatus,
    note: body.note || (isAccept ? 'Candidate accepted the job offer.' : 'Candidate declined the job offer.')
  });

  await placement.save();

  // Notify Company Recruiter
  const recruiterUser = await User.findOne({ companyId: placement.companyId, accountStatus: 'ACTIVE' }).select('_id').lean();
  if (recruiterUser?._id) {
    const candidateName = `${placement.studentSnapshot.firstName} ${placement.studentSnapshot.lastName}`;
    await createNotification({
      recipientId: recruiterUser._id,
      type: 'SYSTEM',
      title: `Offer ${isAccept ? 'Accepted' : 'Declined'}: ${candidateName}`,
      message: `${candidateName} has ${isAccept ? 'accepted' : 'declined'} the offer for "${placement.offeredDesignation || 'Applied Role'}".`,
      actionUrl: `#/placements`,
      dedupKey: `placement_resp_${placement._id}_${newStatus}`,
      metadata: { placementId: placement._id, response: body.response }
    });
  }

  return placement;
}

/**
 * 6. Record Candidate Joining (Actually Placed)
 */
export async function recordJoining({ auth, id, body }) {
  const isCompany = auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY';
  const isPlacementStaff = [ROLE_IDS.PLACEMENT_HEAD, ROLE_IDS.SUPER_ADMIN].includes(auth.roleId) || auth.userType === 'PLACEMENT';

  if (!isCompany && !isPlacementStaff) {
    throw new AppError(403, 'FORBIDDEN', 'Only the hiring company or Placement Team can confirm candidate joining.');
  }

  const placement = await fetchPlacementWithAccess(id, auth);

  if (isCompany) {
    const company = await findCompanyByUserId(auth.userId);
    if (String(placement.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only update joining details for your own company placement records.');
    }
  }

  if (placement.status !== 'ACCEPTED' && placement.status !== 'JOINED') {
    throw new AppError(
      400,
      'INVALID_STATUS_FOR_JOINING',
      `Cannot mark candidate as joined while placement is in '${placement.status}' status. Candidate must have accepted the offer first.`
    );
  }

  const previousStatus = placement.status;
  placement.status = 'JOINED';
  placement.isJoined = true;
  placement.joiningDate = new Date(body.joiningDate);
  if (body.joiningLocation !== undefined) placement.joiningLocation = body.joiningLocation?.trim() || null;
  if (body.joiningDesignation !== undefined) placement.joiningDesignation = body.joiningDesignation?.trim() || placement.offeredDesignation;
  if (body.joiningNotes !== undefined) placement.joiningNotes = body.joiningNotes?.trim() || null;
  placement.joinedConfirmedAt = new Date();
  placement.joinedConfirmedBy = auth.userId;
  placement.updatedBy = auth.userId;

  placement.history.push({
    action: 'JOINED_CONFIRMED',
    changedBy: auth.userId,
    changedAt: new Date(),
    previousStatus,
    newStatus: 'JOINED',
    note: body.joiningNotes || `Candidate confirmed joined on ${formatDate(body.joiningDate)}`,
    details: {
      joiningDate: body.joiningDate,
      joiningLocation: body.joiningLocation
    }
  });

  await placement.save();

  // Notify Student
  const student = await Student.findById(placement.studentId).lean();
  if (student?.userId) {
    await createNotification({
      recipientId: student.userId,
      type: 'SYSTEM',
      title: `Placement Confirmed: ${placement.companySnapshot?.companyName}`,
      message: `Your joining with ${placement.companySnapshot?.companyName} has been officially recorded. Congratulations on your placement!`,
      actionUrl: `#/my-offers`,
      dedupKey: `placement_joined_${placement._id}`,
      metadata: { placementId: placement._id, joiningDate: body.joiningDate }
    });
  }

  return placement;
}

/**
 * 7. Revoke Offer
 */
export async function revokeOffer({ auth, id, body }) {
  const isCompany = auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY';
  const isSuperAdmin = auth.roleId === ROLE_IDS.SUPER_ADMIN;

  if (!isCompany && !isSuperAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only hiring companies can revoke their employment offers.');
  }

  const placement = await fetchPlacementWithAccess(id, auth);

  if (isCompany) {
    const company = await findCompanyByUserId(auth.userId);
    if (String(placement.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only revoke offers for your own company placement records.');
    }
  }

  if (placement.status === 'JOINED') {
    throw new AppError(400, 'CANNOT_REVOKE_JOINED', 'Cannot revoke an offer for a candidate who has already joined.');
  }
  if (placement.status === 'OFFER_REVOKED') {
    throw new AppError(400, 'ALREADY_REVOKED', 'This offer has already been revoked.');
  }
  if (placement.status === 'OFFER_DECLINED') {
    throw new AppError(400, 'ALREADY_DECLINED', 'Cannot revoke an offer that was already declined by the candidate.');
  }

  const previousStatus = placement.status;
  placement.status = 'OFFER_REVOKED';
  placement.revokedAt = new Date();
  placement.revocationReason = body.revocationReason.trim();
  placement.revokedBy = auth.userId;
  placement.updatedBy = auth.userId;

  placement.history.push({
    action: 'OFFER_REVOKED',
    changedBy: auth.userId,
    changedAt: new Date(),
    previousStatus,
    newStatus: 'OFFER_REVOKED',
    note: body.revocationReason.trim()
  });

  await placement.save();

  // Notify Student
  const student = await Student.findById(placement.studentId).lean();
  if (student?.userId) {
    await createNotification({
      recipientId: student.userId,
      type: 'SYSTEM',
      title: `Offer Update: ${placement.companySnapshot?.companyName}`,
      message: `The offer for "${placement.offeredDesignation || 'Role'}" from ${placement.companySnapshot?.companyName} has been revoked. Reason: ${body.revocationReason}`,
      actionUrl: `#/my-offers`,
      dedupKey: `placement_revoked_${placement._id}`,
      metadata: { placementId: placement._id, reason: body.revocationReason }
    });
  }

  return placement;
}

/**
 * 8. Controlled Correction by Placement Head or Super Admin
 */
export async function adminCorrection({ auth, id, body }) {
  const isPlacementHead = auth.roleId === ROLE_IDS.PLACEMENT_HEAD;
  const isSuperAdmin = auth.roleId === ROLE_IDS.SUPER_ADMIN;

  if (!isPlacementHead && !isSuperAdmin) {
    throw new AppError(403, 'FORBIDDEN', 'Only Placement Head and Super Admin have controlled correction authority.');
  }

  const placement = await fetchPlacementWithAccess(id, auth);
  const previousStatus = placement.status;

  if (body.status && body.status !== placement.status) {
    placement.status = body.status;
    if (body.status === 'JOINED') {
      placement.isJoined = true;
      placement.joinedConfirmedAt = new Date();
      placement.joinedConfirmedBy = auth.userId;
    }
  }

  if (body.salary !== undefined) placement.salary = Number(body.salary);
  if (body.offeredDesignation !== undefined) placement.offeredDesignation = body.offeredDesignation.trim();
  if (body.joiningDate !== undefined) {
    placement.joiningDate = body.joiningDate ? new Date(body.joiningDate) : null;
  }

  placement.updatedBy = auth.userId;

  placement.history.push({
    action: 'ADMIN_CORRECTION',
    changedBy: auth.userId,
    changedAt: new Date(),
    previousStatus,
    newStatus: placement.status,
    note: body.correctionReason.trim(),
    details: {
      status: body.status,
      salary: body.salary,
      offeredDesignation: body.offeredDesignation,
      joiningDate: body.joiningDate
    }
  });

  await placement.save();
  return placement;
}

/**
 * 9. Export Placements to CSV and Excel
 */
export async function exportPlacements({ auth, query = {}, format = 'csv' }) {
  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    throw new AppError(403, 'FORBIDDEN', 'Students are not authorized to export placement rosters.');
  }

  const filter = await buildPlacementFilter(auth, query);

  const sort = {};
  if (query.sortBy) {
    const order = query.sortOrder === 'asc' ? 1 : -1;
    sort[query.sortBy] = order;
  } else {
    sort.selectionDate = -1;
  }

  const placements = await Placement.find(filter)
    .populate('jobId', 'title jobId jobType')
    .populate('companyId', 'companyName companyId')
    .populate('studentId', 'firstName lastName universityId email mobileNumber department branch passingYear cgpa')
    .sort(sort)
    .lean();

  const headers = [
    'Placement ID',
    'Application ID',
    'Attempt',
    'University ID',
    'Student Name',
    'Email',
    'Mobile',
    'Department',
    'Course / Branch',
    'Passing Year',
    'CGPA',
    'Company Name',
    'Job Title',
    'Job Type',
    'Selection Date',
    'Placement Status',
    'Offered Designation',
    'Salary / CTC (INR)',
    'Offer Date',
    'Offer Response',
    'Response Date',
    'Joining Date',
    'Joining Location',
    'Placed (Joined)'
  ];

  const rows = placements.map((p) => {
    const s = p.studentSnapshot || {};
    const c = p.companySnapshot || {};
    const j = p.jobSnapshot || {};
    const studentName = `${s.firstName || ''} ${s.lastName || ''}`.trim();

    return [
      sanitizeCell(p.placementId),
      sanitizeCell(p.applicationId?.applicationId || p.applicationId),
      sanitizeCell(p.attemptNumber),
      sanitizeCell(s.universityId),
      sanitizeCell(studentName),
      sanitizeCell(s.email),
      sanitizeCell(s.mobileNumber),
      sanitizeCell(s.department),
      sanitizeCell(s.branch),
      sanitizeCell(s.passingYear),
      sanitizeCell(s.cgpa),
      sanitizeCell(c.companyName),
      sanitizeCell(j.title),
      sanitizeCell(j.jobType),
      sanitizeCell(formatDate(p.selectionDate)),
      sanitizeCell(p.status),
      sanitizeCell(p.offeredDesignation || '-'),
      sanitizeCell(p.salary !== null && p.salary !== undefined ? p.salary : '-'),
      sanitizeCell(formatDate(p.offerDate)),
      sanitizeCell(p.studentResponse || '-'),
      sanitizeCell(formatDate(p.responseDate)),
      sanitizeCell(formatDate(p.joiningDate)),
      sanitizeCell(p.joiningLocation || '-'),
      sanitizeCell(p.isJoined ? 'Yes' : 'No')
    ];
  });

  if (format === 'csv') {
    const csvContent = [
      headers.map(formatCsvValue).join(','),
      ...rows.map((row) => row.map(formatCsvValue).join(','))
    ].join('\r\n');

    return {
      contentType: 'text/csv; charset=utf-8',
      fileName: `placements-export-${new Date().toISOString().split('T')[0]}.csv`,
      data: csvContent
    };
  }

  // Generate Excel workbook
  const worksheetData = [headers, ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Placements');

  const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  return {
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileName: `placements-export-${new Date().toISOString().split('T')[0]}.xlsx`,
    data: excelBuffer
  };
}
