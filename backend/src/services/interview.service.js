import mongoose from 'mongoose';
import { Interview } from '../models/interview.model.js';
import { Application } from '../models/application.model.js';
import { Job } from '../models/job.model.js';
import { Student } from '../models/student.model.js';
import { Company } from '../models/company.model.js';
import { ROLE_IDS } from '../utils/access-constants.js';
import { AppError } from '../utils/app-error.js';
import { getCoordinatorDepartment } from '../utils/department-scope.js';
import { executeWithInterviewIdRetry, getNextCandidateInterviewId } from '../utils/interview-id.js';
import { findStudentByUserId } from './student.service.js';
import { findCompanyByUserId } from './company.service.js';
import {
  dispatchInterviewScheduledNotification,
  dispatchInterviewRescheduledNotification,
  dispatchInterviewCancelledNotification,
  dispatchInterviewResultPublishedNotification,
  dispatchAssessmentScheduledNotification,
  dispatchAssessmentResultPublishedNotification
} from './notification.service.js';

export const ALLOWED_INTERVIEW_STATUS_TRANSITIONS = {
  SCHEDULED: ['RESCHEDULED', 'COMPLETED', 'CANCELLED', 'CANDIDATE_ABSENT', 'PENDING_FEEDBACK'],
  RESCHEDULED: ['RESCHEDULED', 'COMPLETED', 'CANCELLED', 'CANDIDATE_ABSENT', 'PENDING_FEEDBACK'],
  CANDIDATE_ABSENT: ['RESCHEDULED', 'CANCELLED', 'SCHEDULED'],
  PENDING_FEEDBACK: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: []
};

/**
 * Helper to redact confidential evaluations for students when unpublished
 */
function sanitizeInterviewForStudent(interviewDoc) {
  const item = interviewDoc.toObject ? interviewDoc.toObject() : { ...interviewDoc };
  if (!item.isResultPublished) {
    item.result = 'PENDING';
    item.feedback = '';
    item.feedbackRating = null;
    item.feedbackNotes = '';
    item.obtainedMarks = null;
  }
  return item;
}

/**
 * Verify and resolve Company ownership for write operations
 */
async function resolveCompanyAuth(auth) {
  if (auth.roleId !== ROLE_IDS.COMPANY && auth.userType !== 'COMPANY') {
    throw new AppError(403, 'FORBIDDEN', 'Only authorized company recruiters can manage interview schedules and evaluations.');
  }
  const company = await findCompanyByUserId(auth.userId);
  if (!company) {
    throw new AppError(403, 'FORBIDDEN', 'No company profile linked to this recruiter account.');
  }
  return company;
}

/**
 * 1. Schedule Interview Round
 */
export async function scheduleInterview({ auth, body }) {
  const company = await resolveCompanyAuth(auth);

  if (!body.applicationId || !mongoose.Types.ObjectId.isValid(body.applicationId)) {
    throw new AppError(400, 'INVALID_INPUT', 'Valid applicationId is required.');
  }

  const application = await Application.findById(body.applicationId);
  if (!application) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application record not found.');
  }

  // Company ownership validation
  if (String(application.companyId) !== String(company._id)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only schedule interviews for applications belonging to your company jobs.');
  }

  // Application attempt status validation
  const ineligibleStatuses = ['REJECTED', 'WITHDRAWN', 'SELECTED'];
  if (ineligibleStatuses.includes(application.status)) {
    throw new AppError(
      400,
      'APPLICATION_NOT_ELIGIBLE',
      `Cannot schedule interview for an application in '${application.status}' status.`
    );
  }

  const job = await Job.findById(application.jobId);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting linked to this application was not found.');
  }

  const student = await Student.findById(application.studentId);
  if (!student) {
    throw new AppError(404, 'STUDENT_NOT_FOUND', 'Candidate student profile was not found.');
  }

  // Pipeline stage and version validation
  let pipelineStageId = body.pipelineStageId?.trim();
  const availableStages = job.pipeline?.stages || application.jobSnapshot?.pipelineStages || [];
  if (pipelineStageId) {
    const stageExists = availableStages.some((s) => s.stageId === pipelineStageId);
    if (!stageExists) {
      throw new AppError(400, 'INVALID_PIPELINE_STAGE', `Pipeline stage '${pipelineStageId}' is not part of the configured recruitment pipeline.`);
    }
  } else {
    const defaultInterviewStage = availableStages.find((s) => s.mappedStatus === 'INTERVIEW') || availableStages[0];
    pipelineStageId = defaultInterviewStage?.stageId || application.currentStageId || 'stage_interview';
  }

  // Round number resolution
  let roundNumber = body.roundNumber ? parseInt(body.roundNumber, 10) : null;
  if (!roundNumber || roundNumber < 1) {
    const highestRoundDoc = await Interview.findOne({ applicationId: application._id })
      .sort({ roundNumber: -1 })
      .select('roundNumber')
      .lean();
    roundNumber = highestRoundDoc ? highestRoundDoc.roundNumber + 1 : 1;
  }

  // Ensure unique round number for this application attempt
  const existingRound = await Interview.findOne({ applicationId: application._id, roundNumber }).lean();
  if (existingRound) {
    throw new AppError(
      409,
      'DUPLICATE_ROUND',
      `Round ${roundNumber} already exists for this application attempt. Create an independent subsequent round or reschedule the existing round.`
    );
  }

  // Validate offline venue requirement
  const interviewType = body.interviewType || 'ONLINE';
  if (interviewType === 'OFFLINE' && (!body.venue || !body.venue.trim())) {
    throw new AppError(400, 'VENUE_REQUIRED', 'Venue is required for offline interviews.');
  }

  // Atomic allocation and creation with retry
  const interview = await executeWithInterviewIdRetry(async () => {
    const interviewId = await getNextCandidateInterviewId();
    return await Interview.create({
      interviewId,
      applicationId: application._id,
      attemptNumber: application.attemptNumber,
      jobId: application.jobId,
      studentId: application.studentId,
      companyId: application.companyId,
      pipelineVersion: application.pipelineVersion,
      pipelineStageId,
      roundNumber,
      roundName: body.roundName.trim(),
      interviewType,
      scheduledAt: new Date(body.scheduledAt),
      durationMinutes: body.durationMinutes || 30,
      meetingLink: body.meetingLink?.trim() || null,
      venue: body.venue?.trim() || null,
      instructions: body.instructions?.trim() || '',
      interviewerName: body.interviewerName?.trim() || null,
      interviewerDesignation: body.interviewerDesignation?.trim() || null,
      status: 'SCHEDULED',
      activityCategory: 'INTERVIEW',
      createdBy: auth.userId,
      updatedBy: auth.userId
    });
  });

  // Maintain application status: advance to INTERVIEW if in previous stage (SHORTLISTED, UNDER_REVIEW)
  if (application.status !== 'INTERVIEW') {
    const prevStatus = application.status;
    application.status = 'INTERVIEW';
    application.currentStageId = pipelineStageId;
    application.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: 'INTERVIEW',
      stageId: pipelineStageId,
      stageName: body.roundName.trim(),
      changedBy: auth.userId,
      changedAt: new Date(),
      note: `Scheduled Round ${roundNumber}: ${body.roundName.trim()}`
    });
    await application.save();
  }

  // Dispatch notification to student
  await dispatchInterviewScheduledNotification({ interview, job, student, application });

  return interview;
}

/**
 * 2. Create Assessment Activity within Interview Management
 */
export async function createAssessmentActivity({ auth, body }) {
  const company = await resolveCompanyAuth(auth);

  if (!body.applicationId || !mongoose.Types.ObjectId.isValid(body.applicationId)) {
    throw new AppError(400, 'INVALID_INPUT', 'Valid applicationId is required.');
  }

  const application = await Application.findById(body.applicationId);
  if (!application) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application record not found.');
  }

  if (String(application.companyId) !== String(company._id)) {
    throw new AppError(403, 'FORBIDDEN', 'You can only schedule assessment activities for applications to your company jobs.');
  }

  const ineligibleStatuses = ['REJECTED', 'WITHDRAWN', 'SELECTED'];
  if (ineligibleStatuses.includes(application.status)) {
    throw new AppError(
      400,
      'APPLICATION_NOT_ELIGIBLE',
      `Cannot schedule assessment activity for an application in '${application.status}' status.`
    );
  }

  const job = await Job.findById(application.jobId);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting linked to this application was not found.');
  }

  const student = await Student.findById(application.studentId);
  if (!student) {
    throw new AppError(404, 'STUDENT_NOT_FOUND', 'Candidate student profile was not found.');
  }

  let pipelineStageId = body.pipelineStageId?.trim();
  const availableStages = job.pipeline?.stages || application.jobSnapshot?.pipelineStages || [];
  if (pipelineStageId) {
    const stageExists = availableStages.some((s) => s.stageId === pipelineStageId);
    if (!stageExists) {
      throw new AppError(400, 'INVALID_PIPELINE_STAGE', `Pipeline stage '${pipelineStageId}' is not part of the configured recruitment pipeline.`);
    }
  } else {
    const defaultAssessmentStage = availableStages.find((s) => s.mappedStatus === 'ASSESSMENT') || availableStages[0];
    pipelineStageId = defaultAssessmentStage?.stageId || application.currentStageId || 'stage_assessment';
  }

  let roundNumber = body.roundNumber ? parseInt(body.roundNumber, 10) : null;
  if (!roundNumber || roundNumber < 1) {
    const highestRoundDoc = await Interview.findOne({ applicationId: application._id })
      .sort({ roundNumber: -1 })
      .select('roundNumber')
      .lean();
    roundNumber = highestRoundDoc ? highestRoundDoc.roundNumber + 1 : 1;
  }

  const existingRound = await Interview.findOne({ applicationId: application._id, roundNumber }).lean();
  if (existingRound) {
    throw new AppError(
      409,
      'DUPLICATE_ROUND',
      `Round ${roundNumber} already exists for this application attempt. Create an independent subsequent round or update the existing activity.`
    );
  }

  const assessmentTitle = body.assessmentTitle?.trim() || body.roundName?.trim() || 'Assessment Activity';
  const roundName = body.roundName?.trim() || assessmentTitle;
  const interviewType = body.venue ? 'OFFLINE' : (body.externalUrl ? 'ONLINE' : 'ONLINE');

  const interview = await executeWithInterviewIdRetry(async () => {
    const interviewId = await getNextCandidateInterviewId();
    return await Interview.create({
      interviewId,
      applicationId: application._id,
      attemptNumber: application.attemptNumber,
      jobId: application.jobId,
      studentId: application.studentId,
      companyId: application.companyId,
      pipelineVersion: application.pipelineVersion,
      pipelineStageId,
      roundNumber,
      roundName,
      interviewType,
      scheduledAt: new Date(body.scheduledAt),
      durationMinutes: body.durationMinutes || 60,
      meetingLink: body.meetingLink?.trim() || null,
      venue: body.venue?.trim() || null,
      instructions: body.instructions?.trim() || '',
      status: 'SCHEDULED',
      activityCategory: 'ASSESSMENT',
      assessmentTitle,
      assessmentType: body.assessmentType,
      externalUrl: body.externalUrl?.trim() || null,
      maxMarks: body.maxMarks !== undefined && body.maxMarks !== null ? Number(body.maxMarks) : null,
      assessmentCompletionStatus: 'PENDING',
      createdBy: auth.userId,
      updatedBy: auth.userId
    });
  });

  // Advance application if appropriate (e.g. from UNDER_REVIEW / SHORTLISTED to ASSESSMENT)
  if (application.status === 'SHORTLISTED' || application.status === 'UNDER_REVIEW') {
    const prevStatus = application.status;
    application.status = 'ASSESSMENT';
    application.currentStageId = pipelineStageId;
    application.statusHistory.push({
      previousStatus: prevStatus,
      newStatus: 'ASSESSMENT',
      stageId: pipelineStageId,
      stageName: assessmentTitle,
      changedBy: auth.userId,
      changedAt: new Date(),
      note: `Scheduled Assessment Round ${roundNumber}: ${assessmentTitle}`
    });
    await application.save();
  }

  await dispatchAssessmentScheduledNotification({ interview, job, student, application });

  return interview;
}

/**
 * 3. List Interviews with Filtering and RBAC Scoping
 */
export async function listInterviews({ auth, query = {} }) {
  const filter = {};

  // RBAC Scoping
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
    const deptStudents = await Student.find(
      {
        $or: [
          { departmentId: coordDept.departmentId },
          { department: new RegExp(`^${coordDept.departmentName.trim()}$`, 'i') }
        ]
      },
      { _id: 1 }
    ).lean();
    filter.studentId = { $in: deptStudents.map((s) => s._id) };
  }
  // Placement Head & Super Admin have institution-wide monitoring access without scope restriction

  // Apply filters
  if (query.jobId && mongoose.Types.ObjectId.isValid(query.jobId)) {
    filter.jobId = new mongoose.Types.ObjectId(query.jobId);
  }
  if (query.applicationId && mongoose.Types.ObjectId.isValid(query.applicationId)) {
    filter.applicationId = new mongoose.Types.ObjectId(query.applicationId);
  }
  const candidateId = query.studentId || query.candidateId;
  if (candidateId && mongoose.Types.ObjectId.isValid(candidateId)) {
    if (filter.studentId && filter.studentId.$in) {
      // Coordinator check: ensure candidateId is within coordinator's department
      const isAllowed = filter.studentId.$in.some((id) => String(id) === String(candidateId));
      if (!isAllowed) {
        throw new AppError(403, 'FORBIDDEN', 'The requested candidate is not in your assigned department.');
      }
      filter.studentId = new mongoose.Types.ObjectId(candidateId);
    } else if (!filter.studentId) {
      filter.studentId = new mongoose.Types.ObjectId(candidateId);
    }
  }
  if (query.roundNumber !== undefined && query.roundNumber !== '') {
    filter.roundNumber = parseInt(query.roundNumber, 10);
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.interviewType) {
    filter.interviewType = query.interviewType;
  }
  if (query.activityCategory) {
    filter.activityCategory = query.activityCategory;
  }
  if (query.dateFrom || query.dateTo) {
    filter.scheduledAt = {};
    if (query.dateFrom) filter.scheduledAt.$gte = new Date(query.dateFrom);
    if (query.dateTo) filter.scheduledAt.$lte = new Date(query.dateTo);
  }
  if (query.search) {
    const regex = new RegExp(query.search.trim(), 'i');
    filter.$or = [
      { interviewId: regex },
      { roundName: regex },
      { assessmentTitle: regex },
      { interviewerName: regex }
    ];
  }

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    Interview.find(filter)
      .populate('jobId', 'title jobId jobType location vacancies status')
      .populate('studentId', 'firstName lastName email universityId department cgpa')
      .populate('companyId', 'companyName companyId industryType')
      .sort({ scheduledAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Interview.countDocuments(filter)
  ]);

  // Sanitize for students: redact unpublished internal evaluations
  const isStudentCaller = auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT';
  const sanitizedItems = isStudentCaller
    ? items.map(sanitizeInterviewForStudent)
    : items;

  return {
    items: sanitizedItems,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1
  };
}

/**
 * Helper to fetch and verify access to an Interview record
 */
async function fetchInterviewWithAccess(id, auth) {
  let interview;
  if (mongoose.Types.ObjectId.isValid(id)) {
    interview = await Interview.findById(id);
  }
  if (!interview) {
    interview = await Interview.findOne({ interviewId: String(id).trim().toUpperCase() });
  }
  if (!interview) {
    throw new AppError(404, 'INTERVIEW_NOT_FOUND', 'Interview record not found.');
  }

  // RBAC checks
  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    const student = await findStudentByUserId(auth.userId);
    if (String(interview.studentId) !== String(student._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view interviews for other candidates.');
    }
  } else if (auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY') {
    const company = await findCompanyByUserId(auth.userId);
    if (String(interview.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to access interviews for other companies.');
    }
  } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
    const coordDept = await getCoordinatorDepartment(auth);
    const candidate = await Student.findById(interview.studentId).lean();
    if (!candidate) {
      throw new AppError(404, 'STUDENT_NOT_FOUND', 'Candidate student profile was not found.');
    }
    const matchesDeptId = candidate.departmentId && String(candidate.departmentId) === String(coordDept.departmentId);
    const matchesDeptName = candidate.department && candidate.department.trim().toLowerCase() === coordDept.departmentName.trim().toLowerCase();
    if (!matchesDeptId && !matchesDeptName) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view interview records for candidates outside your assigned department.');
    }
  }

  return interview;
}

/**
 * 4. Get Interview by ID
 */
export async function getInterviewById({ auth, id }) {
  const interview = await fetchInterviewWithAccess(id, auth);

  await interview.populate([
    { path: 'jobId', select: 'title jobId jobType workMode location pipeline vacancies status' },
    { path: 'studentId', select: 'firstName lastName email universityId department cgpa' },
    { path: 'companyId', select: 'companyName companyId industryType' },
    { path: 'applicationId', select: 'applicationId attemptNumber recruitmentRound status jobSnapshot' }
  ]);

  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    return sanitizeInterviewForStudent(interview);
  }

  return interview;
}

/**
 * 5. Reschedule Interview
 */
export async function rescheduleInterview({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'INTERVIEW_CANCELLED', 'Cannot reschedule a cancelled interview.');
  }
  if (interview.status === 'COMPLETED') {
    throw new AppError(400, 'INTERVIEW_COMPLETED', 'Cannot reschedule an already completed interview.');
  }

  const previousSchedule = interview.scheduledAt;
  interview.rescheduledFrom = previousSchedule;
  interview.scheduledAt = new Date(body.scheduledAt);
  interview.status = 'RESCHEDULED';
  if (body.durationMinutes) interview.durationMinutes = body.durationMinutes;
  if (body.meetingLink !== undefined) interview.meetingLink = body.meetingLink?.trim() || null;
  if (body.venue !== undefined) interview.venue = body.venue?.trim() || null;
  if (body.instructions !== undefined) interview.instructions = body.instructions.trim();
  if (body.rescheduleReason !== undefined) interview.rescheduleReason = body.rescheduleReason?.trim() || null;
  interview.updatedBy = auth.userId;

  await interview.save();

  const [job, student] = await Promise.all([
    Job.findById(interview.jobId),
    Student.findById(interview.studentId)
  ]);

  if (interview.activityCategory === 'ASSESSMENT') {
    await dispatchAssessmentScheduledNotification({ interview, job, student, application: null });
  } else {
    await dispatchInterviewRescheduledNotification({ interview, job, student, reason: body.rescheduleReason });
  }

  return interview;
}

/**
 * 6. Cancel Interview
 */
export async function cancelInterview({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'ALREADY_CANCELLED', 'This interview has already been cancelled.');
  }
  if (interview.status === 'COMPLETED') {
    throw new AppError(400, 'INTERVIEW_COMPLETED', 'Cannot cancel an interview that has already been completed.');
  }

  interview.status = 'CANCELLED';
  interview.cancellationReason = body.cancellationReason?.trim() || null;
  interview.cancelledAt = new Date();
  interview.updatedBy = auth.userId;

  await interview.save();

  const [job, student] = await Promise.all([
    Job.findById(interview.jobId),
    Student.findById(interview.studentId)
  ]);

  await dispatchInterviewCancelledNotification({ interview, job, student, reason: body.cancellationReason });

  return interview;
}

/**
 * 7. Update Interview Status
 */
export async function updateInterviewStatus({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  const allowedNextStatuses = ALLOWED_INTERVIEW_STATUS_TRANSITIONS[interview.status] || [];
  if (!allowedNextStatuses.includes(body.status)) {
    throw new AppError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition interview status from '${interview.status}' to '${body.status}'.`
    );
  }

  interview.status = body.status;
  interview.updatedBy = auth.userId;
  await interview.save();

  return interview;
}

/**
 * 8. Record Candidate Attendance
 */
export async function recordAttendance({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'INTERVIEW_CANCELLED', 'Cannot record attendance for a cancelled interview.');
  }

  interview.attendance = body.attendance;
  if (body.attendance === 'ABSENT') {
    interview.status = 'CANDIDATE_ABSENT';
  } else if (body.attendance === 'PRESENT') {
    if (interview.status === 'CANDIDATE_ABSENT') {
      interview.status = 'SCHEDULED';
    }
  }

  interview.updatedBy = auth.userId;
  await interview.save();

  return interview;
}

/**
 * 9. Save Interviewer Feedback
 */
export async function saveFeedback({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'INTERVIEW_CANCELLED', 'Cannot save feedback for a cancelled interview.');
  }

  interview.feedback = body.feedback.trim();
  if (body.rating !== undefined && body.rating !== null) {
    interview.feedbackRating = Number(body.rating);
  }
  if (body.notes !== undefined) {
    interview.feedbackNotes = body.notes.trim();
  }
  if (body.interviewerName !== undefined) {
    interview.interviewerName = body.interviewerName?.trim() || null;
  }
  if (body.interviewerDesignation !== undefined) {
    interview.interviewerDesignation = body.interviewerDesignation?.trim() || null;
  }

  if (body.status) {
    const allowed = ALLOWED_INTERVIEW_STATUS_TRANSITIONS[interview.status] || [];
    if (allowed.includes(body.status) || interview.status === body.status) {
      interview.status = body.status;
    }
  } else if (interview.status === 'PENDING_FEEDBACK' || interview.status === 'SCHEDULED') {
    interview.status = 'COMPLETED';
  }

  interview.updatedBy = auth.userId;
  await interview.save();

  return interview;
}

/**
 * 10. Publish Interview / Assessment Result
 */
export async function publishResult({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'INTERVIEW_CANCELLED', 'Cannot publish results for a cancelled interview.');
  }

  interview.result = body.result;
  if (body.feedback) {
    interview.feedback = body.feedback.trim();
  }

  const shouldPublish = body.publish !== false;
  if (shouldPublish) {
    interview.isResultPublished = true;
    interview.resultPublishedAt = new Date();
  }

  interview.updatedBy = auth.userId;
  await interview.save();

  if (shouldPublish) {
    const [job, student] = await Promise.all([
      Job.findById(interview.jobId),
      Student.findById(interview.studentId)
    ]);

    if (interview.activityCategory === 'ASSESSMENT') {
      await dispatchAssessmentResultPublishedNotification({ interview, job, student });
    } else {
      await dispatchInterviewResultPublishedNotification({ interview, job, student });
    }
  }

  return interview;
}

/**
 * 11. Update Assessment Activity
 */
export async function updateAssessmentActivity({ auth, id, body }) {
  await resolveCompanyAuth(auth);
  const interview = await fetchInterviewWithAccess(id, auth);

  if (interview.status === 'CANCELLED') {
    throw new AppError(400, 'INTERVIEW_CANCELLED', 'Cannot update a cancelled assessment activity.');
  }

  if (body.assessmentTitle !== undefined) interview.assessmentTitle = body.assessmentTitle.trim();
  if (body.assessmentType !== undefined) interview.assessmentType = body.assessmentType;
  if (body.scheduledAt !== undefined) interview.scheduledAt = new Date(body.scheduledAt);
  if (body.instructions !== undefined) interview.instructions = body.instructions.trim();
  if (body.externalUrl !== undefined) interview.externalUrl = body.externalUrl?.trim() || null;
  if (body.venue !== undefined) interview.venue = body.venue?.trim() || null;
  if (body.maxMarks !== undefined) interview.maxMarks = body.maxMarks !== null ? Number(body.maxMarks) : null;
  if (body.obtainedMarks !== undefined) {
    interview.obtainedMarks = body.obtainedMarks !== null ? Number(body.obtainedMarks) : null;
  }
  if (body.result !== undefined) interview.result = body.result;
  if (body.feedback !== undefined) interview.feedback = body.feedback.trim();
  if (body.assessmentCompletionStatus !== undefined) {
    interview.assessmentCompletionStatus = body.assessmentCompletionStatus;
  }

  // Validate obtainedMarks <= maxMarks
  if (
    interview.maxMarks !== null &&
    interview.maxMarks !== undefined &&
    interview.obtainedMarks !== null &&
    interview.obtainedMarks !== undefined &&
    interview.obtainedMarks > interview.maxMarks
  ) {
    throw new AppError(400, 'INVALID_MARKS', 'Obtained marks cannot exceed maximum marks.');
  }

  const shouldPublish = body.publishResult === true;
  if (shouldPublish && interview.result) {
    interview.isResultPublished = true;
    interview.resultPublishedAt = new Date();
  }

  interview.updatedBy = auth.userId;
  await interview.save();

  if (shouldPublish && interview.result) {
    const [job, student] = await Promise.all([
      Job.findById(interview.jobId),
      Student.findById(interview.studentId)
    ]);
    await dispatchAssessmentResultPublishedNotification({ interview, job, student });
  }

  return interview;
}

/**
 * 12. Candidate Interview and Assessment History for Application Attempt
 */
export async function getCandidateInterviewHistory({ auth, applicationId }) {
  if (!applicationId || !mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new AppError(400, 'INVALID_INPUT', 'Valid applicationId is required.');
  }

  const application = await Application.findById(applicationId);
  if (!application) {
    throw new AppError(404, 'APPLICATION_NOT_FOUND', 'Application record not found.');
  }

  // RBAC Scoping
  if (auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT') {
    const student = await findStudentByUserId(auth.userId);
    if (String(application.studentId) !== String(student._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view interview history for your own applications.');
    }
  } else if (auth.roleId === ROLE_IDS.COMPANY || auth.userType === 'COMPANY') {
    const company = await findCompanyByUserId(auth.userId);
    if (String(application.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You can only view interview history for applications to your company jobs.');
    }
  } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
    const coordDept = await getCoordinatorDepartment(auth);
    const candidate = await Student.findById(application.studentId).lean();
    if (!candidate) {
      throw new AppError(404, 'STUDENT_NOT_FOUND', 'Candidate student profile was not found.');
    }
    const matchesDeptId = candidate.departmentId && String(candidate.departmentId) === String(coordDept.departmentId);
    const matchesDeptName = candidate.department && candidate.department.trim().toLowerCase() === coordDept.departmentName.trim().toLowerCase();
    if (!matchesDeptId && !matchesDeptName) {
      throw new AppError(403, 'FORBIDDEN', 'You are not authorized to view candidate history outside your assigned department.');
    }
  }

  const history = await Interview.find({ applicationId: application._id })
    .populate('jobId', 'title jobId')
    .sort({ roundNumber: 1, createdAt: 1 })
    .lean();

  const isStudentCaller = auth.roleId === ROLE_IDS.STUDENT || auth.userType === 'STUDENT';
  return isStudentCaller ? history.map(sanitizeInterviewForStudent) : history;
}
