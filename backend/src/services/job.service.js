import { Job, DEFAULT_PIPELINE_STAGES } from '../models/job.model.js';
import { Company } from '../models/company.model.js';
import { Application } from '../models/application.model.js';
import { Student } from '../models/student.model.js';
import { PlacementOfficer } from '../models/placement_officer.model.js';
import { ROLE_IDS } from '../utils/access-constants.js';
import { AppError } from '../utils/app-error.js';
import { executeWithJobIdRetry, getNextCandidateJobId } from '../utils/job-id.js';
import { getCoordinatorDepartment, getStudentDepartment } from '../utils/department-scope.js';
import { findCompanyByUserId } from './company.service.js';
import {
  dispatchJobPublishedNotifications,
  dispatchJobReopenedNotifications,
  dispatchJobStatusChangedNotifications
} from './notification.service.js';

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function createJob({ auth, body }) {
  let companyId;
  let pipelineControl = 'COMPANY';

  if (auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY) {
    const company = await findCompanyByUserId(auth.userId);
    companyId = company._id;
    pipelineControl = 'COMPANY';
  } else {
    // Dynamic RBAC: Route middleware verifies PERMISSION_IDS.JOB_CREATE.
    // Non-company authorized users (Admin, Head, Coordinator, etc.) create jobs on behalf of companies.
    if (!body.companyId) {
      throw new AppError(400, 'COMPANY_ID_REQUIRED', 'companyId is required when creating a job posting on behalf of a company.');
    }
    const company = await Company.findById(body.companyId);
    if (!company) {
      throw new AppError(404, 'COMPANY_NOT_FOUND', 'Company profile not found.');
    }
    companyId = company._id;
    pipelineControl = 'UNIVERSITY';

    // Coordinator scope check
    if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
      const officer = await PlacementOfficer.findOne({ userId: auth.userId }).lean();
      if (officer) {
        const coordDept = await getCoordinatorDepartment(auth);
        if (coordDept?.departmentId) {
          const allowedDeptIds = body.eligibilityCriteria?.allowedDepartmentIds || [];
          if (allowedDeptIds.length > 0 && !allowedDeptIds.map(String).includes(String(coordDept.departmentId))) {
            throw new AppError(403, 'FORBIDDEN', 'Placement Coordinators can only create university jobs within their assigned department scope.');
          }
        }
      }
    }
  }

  const deadline = new Date(body.deadline);
  if (body.status === 'OPEN' && deadline <= new Date()) {
    throw new AppError(400, 'INVALID_DEADLINE', 'Job deadline must be in the future when publishing.');
  }

  // Configure recruitment pipeline stages (generic defaults: Resume Screening, Assessment / Evaluation, Interview)
  let pipelineStages = [];
  if (body.pipeline && Array.isArray(body.pipeline.stages) && body.pipeline.stages.length > 0) {
    pipelineStages = body.pipeline.stages.map((st, idx) => ({
      stageId: st.stageId || `stage_${idx + 1}_${Date.now().toString(36)}`,
      name: st.name.trim(),
      mappedStatus: st.mappedStatus || 'UNDER_REVIEW',
      order: idx + 1,
      description: st.description || '',
      isMandatory: st.isMandatory !== false
    }));
  } else {
    pipelineStages = DEFAULT_PIPELINE_STAGES.map((st, idx) => ({
      ...st,
      order: idx + 1
    }));
  }

  const jobData = {
    ...body,
    companyId,
    createdBy: auth.userId,
    pipelineControl: body.pipelineControl || pipelineControl,
    companyCanModifyPipeline: Boolean(body.companyCanModifyPipeline),
    pipeline: {
      version: 1,
      stages: pipelineStages,
      lastModifiedBy: auth.userId,
      lastModifiedAt: new Date()
    },
    pipelineHistory: [],
    selectionProcess: pipelineStages.map((s) => s.name),
    recruitmentRound: 1,
    publishedAt: body.status === 'OPEN' ? new Date() : undefined,
    history: [
      {
        action: 'CREATED',
        changedBy: auth.userId,
        note: `Job posting created with ${pipelineControl.toLowerCase()}-defined recruitment pipeline (${pipelineStages.length} stages)`,
        changedAt: new Date()
      }
    ]
  };

  const createdJob = await executeWithJobIdRetry(async () => {
    const candidateJobId = await getNextCandidateJobId();
    const job = new Job({
      ...jobData,
      jobId: candidateJobId
    });
    return await job.save();
  });

  if (createdJob.status === 'OPEN') {
    dispatchJobPublishedNotifications(createdJob).catch(err => {
      console.error('Failed to dispatch job published notifications:', err.message);
    });
  }

  return await Job.findById(createdJob._id)
    .populate('companyId', 'companyName companyId officeAddress website industryType')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level');
}

export async function listJobs({ auth, query = {} }) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const mongoQuery = {};

  if (auth.userType === 'STUDENT' || auth.roleId === ROLE_IDS.STUDENT) {
    // Students can only see published, non-suspended, non-expired jobs
    mongoQuery.status = 'OPEN';
    mongoQuery.isSuspended = false;
    mongoQuery.deadline = { $gte: new Date() };

    // Scoped to jobs relevant to student's department or unrestricted jobs
    try {
      const studentScope = await getStudentDepartment(auth);
      mongoQuery.$and = mongoQuery.$and || [];

      // 1. Department restriction
      if (studentScope?.departmentId) {
        mongoQuery.$and.push({
          $or: [
            { eligibilityMode: 'ALL_STUDENTS' },
            { 'eligibilityCriteria.allowedDepartmentIds': { $size: 0 } },
            { 'eligibilityCriteria.allowedDepartmentIds': { $exists: false } },
            { 'eligibilityCriteria.allowedDepartmentIds': null },
            { 'eligibilityCriteria.allowedDepartmentIds': studentScope.departmentId }
          ]
        });
      } else {
        mongoQuery.$and.push({
          $or: [
            { eligibilityMode: 'ALL_STUDENTS' },
            { 'eligibilityCriteria.allowedDepartmentIds': { $size: 0 } },
            { 'eligibilityCriteria.allowedDepartmentIds': { $exists: false } },
            { 'eligibilityCriteria.allowedDepartmentIds': null }
          ]
        });
      }
    } catch {
      // Gracefully handle unprofiled student account
    }
  } else if (auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY) {
    // Companies see all their own jobs across all statuses, but cannot see other companies' jobs
    const company = await findCompanyByUserId(auth.userId);
    mongoQuery.companyId = company._id;
    if (query.status) {
      mongoQuery.status = query.status;
    }
  } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
    // Placement coordinator is scoped to jobs relevant to their assigned department
    try {
      const coordDept = await getCoordinatorDepartment(auth);
      if (coordDept?.departmentId) {
        mongoQuery.$and = mongoQuery.$and || [];
        mongoQuery.$and.push({
          $or: [
            { eligibilityMode: 'ALL_STUDENTS' },
            { 'eligibilityCriteria.allowedDepartmentIds': { $size: 0 } },
            { 'eligibilityCriteria.allowedDepartmentIds': coordDept.departmentId }
          ]
        });
      }
    } catch {
      // Gracefully handle coordinator without department assignment
    }
    if (query.companyId) mongoQuery.companyId = query.companyId;
    if (query.status) mongoQuery.status = query.status;
  } else {
    // Fallback for any other user holding dynamic JOB_READ permission
    if (query.companyId) mongoQuery.companyId = query.companyId;
    if (query.status) mongoQuery.status = query.status;
  }

  if (query.jobType) {
    mongoQuery.jobType = query.jobType;
  }
  if (query.workMode) {
    mongoQuery.workMode = query.workMode;
  }
  if (query.departmentId) {
    mongoQuery.$and = mongoQuery.$and || [];
    mongoQuery.$and.push({
      $or: [
        { eligibilityMode: 'ALL_STUDENTS' },
        { 'eligibilityCriteria.allowedDepartmentIds': { $size: 0 } },
        { 'eligibilityCriteria.allowedDepartmentIds': query.departmentId }
      ]
    });
  }
  if (query.courseId) {
    mongoQuery.$and = mongoQuery.$and || [];
    mongoQuery.$and.push({
      $or: [
        { eligibilityMode: 'ALL_STUDENTS' },
        { 'eligibilityCriteria.allowedCourseIds': { $size: 0 } },
        { 'eligibilityCriteria.allowedCourseIds': query.courseId }
      ]
    });
  }
  if (query.search && query.search.trim()) {
    const cleanSearch = escapeRegex(query.search.trim());
    const regex = new RegExp(cleanSearch, 'i');
    const matchingCompanyIds = await Company.find({
      $or: [{ companyName: regex }, { industryType: regex }]
    }).distinct('_id');

    mongoQuery.$and = mongoQuery.$and || [];
    mongoQuery.$and.push({
      $or: [
        { title: regex },
        { jobId: regex },
        { category: regex },
        { description: regex },
        { location: regex },
        { 'eligibilityCriteria.requiredSkills': regex },
        { companyId: { $in: matchingCompanyIds } }
      ]
    });
  }

  if (query.category && query.category.trim()) {
    mongoQuery.category = new RegExp(`^${escapeRegex(query.category.trim())}$`, 'i');
  }

  if (query.location && query.location.trim()) {
    mongoQuery.location = new RegExp(escapeRegex(query.location.trim()), 'i');
  }

  if (query.datePosted) {
    const now = new Date();
    let cutoff = null;
    if (query.datePosted === '24h') {
      cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    } else if (query.datePosted === '7d') {
      cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    } else if (query.datePosted === '30d') {
      cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    if (cutoff) {
      mongoQuery.createdAt = { $gte: cutoff };
    }
  }

  if (query.closingSoon === true || query.closingSoon === 'true') {
    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    mongoQuery.deadline = { $gte: now, $lte: sevenDaysLater };
  }

  if (query.minSalary !== undefined && query.minSalary !== null && !isNaN(Number(query.minSalary))) {
    const minVal = Number(query.minSalary);
    if (minVal > 0) {
      mongoQuery.$and = mongoQuery.$and || [];
      mongoQuery.$and.push({
        $or: [
          {
            'compensation.salaryFormat': 'PER_ANNUM',
            $or: [
              { 'compensation.salaryMax': { $gte: minVal } },
              { 'compensation.salaryMin': { $gte: minVal } }
            ]
          },
          {
            'compensation.salaryFormat': { $in: ['PER_MONTH', 'STIPEND'] },
            $or: [
              { 'compensation.salaryMax': { $gte: minVal / 12 } },
              { 'compensation.salaryMin': { $gte: minVal / 12 } }
            ]
          }
        ]
      });
    }
  }

  let sortObj = { createdAt: -1 };
  if (query.sortBy === 'deadline') {
    sortObj = { deadline: 1 };
  } else if (query.sortBy === 'vacancies') {
    sortObj = { vacancies: -1 };
  } else if (query.sortBy === 'salary') {
    sortObj = { 'compensation.salaryMax': -1, 'compensation.salaryMin': -1 };
  }

  const [rawItems, total] = await Promise.all([
    Job.find(mongoQuery)
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .populate('companyId', 'companyName companyId officeAddress website industryType logoUrl')
      .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
      .populate('eligibilityCriteria.allowedCourseIds', 'name code level'),
    Job.countDocuments(mongoQuery)
  ]);

  // Authoritatively compute application counts for each returned job within permitted scope
  const jobIds = rawItems.map((j) => j._id);
  let countMap = new Map();

  if (jobIds.length > 0 && auth.roleId !== ROLE_IDS.STUDENT && auth.userType !== 'STUDENT') {
    const appMatch = { jobId: { $in: jobIds } };

    if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
      // Coordinator sees count of applications only from students within their department scope
      try {
        const coordDept = await getCoordinatorDepartment(auth);
        if (coordDept?.departmentId) {
          const scopedStudentIds = await Student.find({
            $or: [
              { departmentId: coordDept.departmentId },
              { department: new RegExp(`^${coordDept.departmentName.trim()}$`, 'i') }
            ]
          }).distinct('_id');
          appMatch.studentId = { $in: scopedStudentIds };
        }
      } catch {
        // Coordinator without profile
      }
    }

    const appCounts = await Application.aggregate([
      { $match: appMatch },
      { $sort: { createdAt: -1, attemptNumber: -1 } },
      {
        $group: {
          _id: { jobId: '$jobId', studentId: '$studentId' },
          latestStatus: { $first: '$status' }
        }
      },
      {
        $match: {
          latestStatus: { $ne: 'WITHDRAWN' }
        }
      },
      {
        $group: {
          _id: '$_id.jobId',
          count: { $sum: 1 }
        }
      }
    ]);
    countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));
  }

  const items = rawItems.map((doc) => {
    const item = doc.toObject ? doc.toObject() : { ...doc };
    item.applicationsCount = countMap.get(String(doc._id)) || 0;
    return item;
  });

  const totalPages = Math.ceil(total / limit) || 1;

  return {
    items,
    jobs: items,
    page,
    limit,
    total,
    totalPages,
    pagination: {
      page,
      limit,
      total,
      totalPages
    }
  };
}

export async function getJobById({ auth, id }) {
  const job = await Job.findById(id)
    .populate('companyId', 'companyName companyId officeAddress website industryType hrRecruiterName email')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level')
    .populate('suspendedBy', 'email userType');

  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
  }

  if (auth.userType === 'STUDENT' || auth.roleId === ROLE_IDS.STUDENT) {
    const isAvailable =
      job.status === 'OPEN' && !job.isSuspended && new Date(job.deadline) >= new Date();
    if (!isAvailable) {
      throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
    }

    if (job.eligibilityMode === 'RESTRICTED') {
      const studentScope = await getStudentDepartment(auth);

      // Department restriction check
      if (
        Array.isArray(job.eligibilityCriteria?.allowedDepartmentIds) &&
        job.eligibilityCriteria.allowedDepartmentIds.length > 0
      ) {
        const studentDeptIdStr = studentScope?.departmentId ? String(studentScope.departmentId) : null;
        const allowedDeptIdStrs = job.eligibilityCriteria.allowedDepartmentIds.map((d) =>
          String(d?._id || d)
        );

        if (!studentDeptIdStr || !allowedDeptIdStrs.includes(studentDeptIdStr)) {
          throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
        }
      }
    }
  } else if (auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY) {
    const company = await findCompanyByUserId(auth.userId);
    const jobCompanyId = job.companyId?._id ? job.companyId._id : job.companyId;
    if (String(jobCompanyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access another company\'s job posting.');
    }
  }

  return job;
}

export async function updateJob({ auth, id, body }) {
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
  }

  const isCompany = auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY;
  let company = null;
  if (isCompany) {
    company = await findCompanyByUserId(auth.userId);
    if (String(job.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to update another company\'s job posting.');
    }
    if (job.isSuspended) {
      throw new AppError(
        403,
        'JOB_SUSPENDED',
        'This job posting has been suspended by the Placement Cell and cannot be edited. Please contact the Placement Cell.'
      );
    }
  }

  // 1. Check pipeline modification authorization
  if (body.pipeline && Array.isArray(body.pipeline.stages)) {
    if (job.pipelineControl === 'UNIVERSITY') {
      if (isCompany) {
        if (!job.companyCanModifyPipeline) {
          throw new AppError(
            403,
            'FORBIDDEN',
            'University-defined recruitment pipelines cannot be modified by the hiring company unless authorized by the Placement Team.'
          );
        }
      } else if (auth.roleId === ROLE_IDS.PLACEMENT_COORDINATOR) {
        const officer = await PlacementOfficer.findOne({ userId: auth.userId }).lean();
        if (officer) {
          const coordDept = await getCoordinatorDepartment(auth);
          if (coordDept?.departmentId) {
            const allowedDeptIds = (job.eligibilityCriteria?.allowedDepartmentIds || []).map((d) => String(d?._id || d));
            if (allowedDeptIds.length > 0 && !allowedDeptIds.includes(String(coordDept.departmentId))) {
              throw new AppError(403, 'FORBIDDEN', 'Placement Coordinators can only manage university pipelines for jobs within their assigned department.');
            }
          }
        }
      }
    } else if (job.pipelineControl === 'COMPANY') {
      if (isCompany && String(job.companyId) !== String(company._id)) {
        throw new AppError(403, 'FORBIDDEN', 'You do not have permission to modify another company\'s recruitment pipeline.');
      }
    }
  }

  // 2. Allow Placement Head / Coordinator / Admin to update authorization flag
  if (body.companyCanModifyPipeline !== undefined && !isCompany) {
    job.companyCanModifyPipeline = Boolean(body.companyCanModifyPipeline);
  }

  if (body.deadline) {
    const deadline = new Date(body.deadline);
    if (job.status === 'OPEN' && deadline <= new Date()) {
      throw new AppError(400, 'INVALID_DEADLINE', 'Job deadline must be in the future for an active job.');
    }
  }

  // 3. Process pipeline changes with versioning
  let pipelineChanged = false;
  if (body.pipeline && Array.isArray(body.pipeline.stages) && body.pipeline.stages.length > 0) {
    const existingStages = job.pipeline?.stages || [];
    const existingStageMap = new Map(existingStages.map((s) => [s.stageId, s]));

    const newStages = body.pipeline.stages.map((st, idx) => ({
      stageId: st.stageId && existingStageMap.has(st.stageId) ? st.stageId : (st.stageId || `stage_${idx + 1}_${Date.now().toString(36)}`),
      name: st.name.trim(),
      mappedStatus: st.mappedStatus || 'UNDER_REVIEW',
      order: idx + 1,
      description: st.description || '',
      isMandatory: st.isMandatory !== false
    }));

    // Detect if stages actually changed
    const isDifferent =
      newStages.length !== existingStages.length ||
      newStages.some((st, i) => {
        const ex = existingStages[i];
        return !ex || ex.stageId !== st.stageId || ex.name !== st.name || ex.mappedStatus !== st.mappedStatus || ex.order !== st.order;
      });

    if (isDifferent) {
      pipelineChanged = true;
      const existingAppsCount = await Application.countDocuments({ jobId: job._id });

      if (existingAppsCount > 0) {
        // Pipeline Versioning (Section 5): Archive current version and increment
        const currentVersion = job.pipeline?.version || 1;
        job.pipelineHistory.push({
          version: currentVersion,
          stages: existingStages,
          archivedAt: new Date(),
          archivedBy: auth.userId,
          reason: body.pipelineChangeReason || 'Recruitment pipeline modified after applications opened'
        });

        const nextVersion = currentVersion + 1;
        job.pipeline = {
          version: nextVersion,
          stages: newStages,
          lastModifiedBy: auth.userId,
          lastModifiedAt: new Date()
        };

        job.history.push({
          action: 'PIPELINE_VERSIONED',
          changedBy: auth.userId,
          note: `Recruitment pipeline updated to Version ${nextVersion} (${newStages.length} stages)`,
          details: { previousVersion: currentVersion, newVersion: nextVersion },
          changedAt: new Date()
        });
      } else {
        // No applications exist yet, update in-place at current version
        job.pipeline = {
          version: job.pipeline?.version || 1,
          stages: newStages,
          lastModifiedBy: auth.userId,
          lastModifiedAt: new Date()
        };
      }

      job.selectionProcess = newStages.map((s) => s.name);
    }
  }

  const allowedFields = [
    'title',
    'description',
    'responsibilities',
    'jobType',
    'category',
    'workMode',
    'location',
    'vacancies',
    'compensation',
    'eligibilityMode',
    'eligibilityCriteria',
    'deadline'
  ];

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      job[field] = body[field];
    }
  }

  if (!pipelineChanged) {
    job.history.push({
      action: 'UPDATED',
      changedBy: auth.userId,
      note: 'Job details updated',
      changedAt: new Date()
    });
  }

  await job.save();

  return await Job.findById(job._id)
    .populate('companyId', 'companyName companyId officeAddress website industryType')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level');
}

export async function updateJobStatus({ auth, id, status, note }) {
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
  }

  if (auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY) {
    const company = await findCompanyByUserId(auth.userId);
    if (String(job.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to update another company\'s job posting.');
    }
    if (job.isSuspended) {
      throw new AppError(
        403,
        'JOB_SUSPENDED',
        'This job posting has been suspended by the Placement Cell and cannot be modified.'
      );
    }
  }

  if (status === job.status) {
    return job;
  }

  if (status === 'OPEN') {
    if (job.status === 'CLOSED') {
      throw new AppError(
        400,
        'INVALID_STATUS_TRANSITION',
        'Closed jobs cannot be reopened directly via status update. Please use the Reopen endpoint with a new deadline and recruitment round.'
      );
    }
    const deadline = new Date(job.deadline);
    if (deadline <= new Date()) {
      throw new AppError(
        400,
        'INVALID_DEADLINE',
        'Cannot publish job with an expired deadline. Please update the deadline first.'
      );
    }
    if (!job.publishedAt) {
      job.publishedAt = new Date();
    }
  } else if (status === 'CLOSED') {
    job.closedAt = new Date();
  }

  const previousStatus = job.status;
  job.status = status;
  job.history.push({
    action: 'STATUS_CHANGED',
    changedBy: auth.userId,
    note: note || `Status changed to ${status}`,
    changedAt: new Date()
  });

  await job.save();

  if (status === 'OPEN' && previousStatus !== 'OPEN') {
    dispatchJobPublishedNotifications(job).catch(err => {
      console.error('Failed to dispatch job published notifications:', err.message);
    });
  } else {
    dispatchJobStatusChangedNotifications({ job, previousStatus, newStatus: status }).catch(err => {
      console.error('Failed to dispatch job status changed notifications:', err.message);
    });
  }

  return await Job.findById(job._id)
    .populate('companyId', 'companyName companyId officeAddress website industryType')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level');
}

export async function reopenJob({ auth, id, newDeadline, vacancies, note }) {
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
  }

  if (auth.userType === 'COMPANY' || auth.roleId === ROLE_IDS.COMPANY) {
    const company = await findCompanyByUserId(auth.userId);
    if (String(job.companyId) !== String(company._id)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to reopen another company\'s job posting.');
    }
    if (job.isSuspended) {
      throw new AppError(
        403,
        'JOB_SUSPENDED',
        'This job posting has been suspended by the Placement Cell and cannot be reopened.'
      );
    }
  }

  const parsedDeadline = new Date(newDeadline);
  if (isNaN(parsedDeadline.getTime()) || parsedDeadline <= new Date()) {
    throw new AppError(400, 'INVALID_DEADLINE', 'New deadline must be a valid future date.');
  }

  job.deadline = parsedDeadline;
  job.status = 'OPEN';
  job.closedAt = null;
  job.publishedAt = new Date();
  job.recruitmentRound = (job.recruitmentRound || 1) + 1;
  if (vacancies) {
    job.vacancies = vacancies;
  }

  job.history.push({
    action: 'REOPENED',
    changedBy: auth.userId,
    note: note || `Job reopened for recruitment round ${job.recruitmentRound}`,
    changedAt: new Date()
  });

  await job.save();

  dispatchJobReopenedNotifications(job).catch(err => {
    console.error('Failed to dispatch job reopened notifications:', err.message);
  });

  return await Job.findById(job._id)
    .populate('companyId', 'companyName companyId officeAddress website industryType')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level');
}

export async function suspendJob({ auth, id, isSuspended, suspensionReason }) {
  const job = await Job.findById(id);
  if (!job) {
    throw new AppError(404, 'JOB_NOT_FOUND', 'Job posting not found.');
  }



  if (isSuspended) {
    job.isSuspended = true;
    job.suspensionReason = suspensionReason;
    job.suspendedBy = auth.userId;
    job.suspendedAt = new Date();
    job.history.push({
      action: 'SUSPENDED',
      changedBy: auth.userId,
      note: suspensionReason,
      changedAt: new Date()
    });
  } else {
    job.isSuspended = false;
    job.suspensionReason = null;
    job.suspendedBy = null;
    job.suspendedAt = null;
    job.history.push({
      action: 'RESTORED',
      changedBy: auth.userId,
      note: suspensionReason || 'Job posting restored by Placement Cell',
      changedAt: new Date()
    });
  }

  await job.save();

  dispatchJobStatusChangedNotifications({ job, isSuspended, suspensionReason }).catch(err => {
    console.error('Failed to dispatch job suspend/restore notifications:', err.message);
  });

  return await Job.findById(job._id)
    .populate('companyId', 'companyName companyId officeAddress website industryType')
    .populate('eligibilityCriteria.allowedDepartmentIds', 'name code')
    .populate('eligibilityCriteria.allowedCourseIds', 'name code level')
    .populate('suspendedBy', 'email userType');
}
