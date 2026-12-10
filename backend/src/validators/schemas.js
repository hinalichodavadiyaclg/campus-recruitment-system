import { z } from 'zod';

const strongPassword = z
  .string()
  .min(12)
  .max(256)
  .regex(/[a-z]/, 'Must include a lowercase letter.')
  .regex(/[A-Z]/, 'Must include an uppercase letter.')
  .regex(/\d/, 'Must include a number.')
  .regex(/[^A-Za-z0-9]/, 'Must include a symbol.');

const optionalPassword = z
  .string()
  .max(256)
  .optional()
  .transform((val) => (val && val.trim() ? val.trim() : undefined))
  .refine(
    (val) =>
      !val ||
      (val.length >= 12 && /[a-z]/.test(val) && /[A-Z]/.test(val) && /\d/.test(val) && /[^A-Za-z0-9]/.test(val)),
    { message: 'Password must be at least 12 characters with symbol, uppercase, lowercase, and number.' }
  );

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const accessId = z.string().trim().regex(/^[A-Z][A-Z0-9_]{2,63}$/);
const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/);
export const isValid10DigitMobile = (value) => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  let clean = trimmed;
  if (clean.startsWith('+91')) {
    clean = clean.slice(3).trim();
  } else if (clean.startsWith('91') && clean.replace(/\D/g, '').length === 12) {
    clean = clean.slice(2).trim();
  } else if (clean.startsWith('0') && clean.replace(/\D/g, '').length === 11) {
    clean = clean.slice(1).trim();
  }
  const digits = clean.replace(/[\s\-()]/g, '');
  return /^\d{10}$/.test(digits);
};

const mobileNumber = z
  .string()
  .trim()
  .refine(isValid10DigitMobile, {
    message: 'Mobile number must be exactly 10 digits (e.g. 9876543210 or +91 9876543210).'
  });

const optionalMobileNumber = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => {
      if (!val || val === '') return true;
      return isValid10DigitMobile(val);
    },
    { message: 'Mobile number must be exactly 10 digits (e.g. 9876543210 or +91 9876543210).' }
  );

const emptyParams = z.object({}).default({});
const emptyQuery = z.object({}).default({});
const emptyBody = z.object({}).default({});

const pagination = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().min(1).max(254),
    password: z.string().min(1).max(256)
  }),
  params: emptyParams,
  query: emptyQuery
});

export const changePasswordSchema = z.object({
  body: z.object({ currentPassword: z.string().min(1).max(256), newPassword: strongPassword }),
  params: emptyParams,
  query: emptyQuery
});

export const forgotPasswordSchema = z.object({ body: z.object({ email }), params: emptyParams, query: emptyQuery });
export const resetPasswordSchema = z.object({
  body: z.object({ token: z.string().min(20).max(4096), newPassword: strongPassword }),
  params: emptyParams,
  query: emptyQuery
});

export const roleCreateSchema = z.object({
  body: z.object({
    id: accessId,
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().min(5).max(500),
    permissionIds: z.array(accessId).max(200).default([])
  }),
  params: emptyParams,
  query: emptyQuery
});

export const roleUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().min(5).max(500).optional(),
      permissionIds: z.array(accessId).max(200).optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: accessId }),
  query: emptyQuery
});

export const rolePermissionsSchema = z.object({
  body: z.object({
    permissionIds: z.array(accessId).max(200).default([])
  }),
  params: z.object({ id: accessId }),
  query: emptyQuery
});

export const roleStatusSchema = z.object({
  body: z.object({ isActive: z.boolean() }),
  params: z.object({ id: accessId }),
  query: emptyQuery
});

export const permissionCreateSchema = z.object({
  body: z.object({
    id: accessId,
    name: z.string().trim().min(2).max(100),
    module: z.string().trim().min(2).max(100),
    action: z.enum(['CREATE', 'READ', 'UPDATE', 'DELETE', 'MANAGE']),
    description: z.string().trim().min(5).max(500)
  }),
  params: emptyParams,
  query: emptyQuery
});

export const permissionUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      module: z.string().trim().min(2).max(100).optional(),
      action: z.enum(['CREATE', 'READ', 'UPDATE', 'DELETE', 'MANAGE']).optional(),
      description: z.string().trim().min(5).max(500).optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: accessId }),
  query: emptyQuery
});

export const permissionStatusSchema = z.object({
  body: z.object({ isActive: z.boolean() }),
  params: z.object({ id: accessId }),
  query: emptyQuery
});

export const resourceIdParamsSchema = z.object({ body: emptyBody, params: z.object({ id: accessId }), query: emptyQuery });
export const userIdParamsSchema = z.object({ body: emptyBody, params: z.object({ id: objectId }), query: emptyQuery });

export const userCreateSchema = z.object({
  body: z.object({
    email,
    password: optionalPassword,
    userType: z.enum(['STUDENT', 'COMPANY', 'PLACEMENT']),
    roleId: accessId,
    universityId: z.string().trim().min(1).max(50).optional(),
    employeeId: z.string().trim().min(1).max(50).optional(),
    companyId: objectId.optional(),
    accountStatus: z.enum(['ACTIVE', 'INACTIVE', 'LOCKED']).default('ACTIVE')
  }),
  params: emptyParams,
  query: emptyQuery
});

export const userUpdateSchema = z.object({
  body: z
    .object({
      email: email.optional(),
      password: optionalPassword,
      userType: z.enum(['STUDENT', 'COMPANY', 'PLACEMENT']).optional(),
      roleId: accessId.optional(),
      universityId: z.string().trim().min(1).max(50).optional(),
      employeeId: z.string().trim().min(1).max(50).optional(),
      companyId: objectId.optional(),
      accountStatus: z.enum(['ACTIVE', 'INACTIVE', 'LOCKED']).optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const usersListSchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    userType: z.enum(['STUDENT', 'COMPANY', 'PLACEMENT']).optional(),
    accountStatus: z.enum(['ACTIVE', 'INACTIVE', 'LOCKED']).optional(),
    roleId: accessId.optional()
  })
});

const dateInput = z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Must be a valid date.');
export const sessionsListSchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    userId: objectId.optional(),
    userType: z.enum(['STUDENT', 'COMPANY', 'PLACEMENT']).optional(),
    status: z.enum(['ACTIVE', 'EXPIRED', 'LOGGED_OUT']).optional(),
    dateFrom: dateInput.optional(),
    dateTo: dateInput.optional()
  })
});

export const userStatusSchema = z.object({
  body: z.object({ accountStatus: z.enum(['ACTIVE', 'INACTIVE']) }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const userLockSchema = z.object({
  body: z.object({ lockMinutes: z.coerce.number().int().min(1).max(525_600).optional() }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const userRoleSchema = z.object({
  body: z.object({ roleId: accessId }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const importParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ type: z.enum(['student', 'company', 'placement']) }),
  query: emptyQuery
});

export const importValidateSchema = z.object({
  body: z.object({
    rows: z.array(z.record(z.any())).min(1).max(10_000)
  }),
  params: z.object({ type: z.enum(['student', 'company', 'placement']) }),
  query: emptyQuery
});

export const importConfirmSchema = z.object({
  body: z.object({
    rows: z.array(z.record(z.any())).min(1).max(10_000)
  }),
  params: z.object({ type: z.enum(['student', 'company', 'placement']) }),
  query: emptyQuery
});

export const studentCreateSchema = z.object({
  body: z.object({
    universityId: z.string().trim().min(1).max(100),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    email,
    mobileNumber,
    address: z.string().trim().max(500).optional().default(''),
    branch: z.string().trim().min(1).max(100),
    department: z.string().trim().min(1).max(100),
    departmentId: objectId.optional(),
    courseId: objectId.optional(),
    headline: z.string().trim().max(200).optional(),
    semester: z.coerce.number().int().min(1).max(12),
    cgpa: z.coerce.number().min(0).max(10),
    backlogs: z.coerce.number().int().min(0).optional().default(0),
    passingYear: z.coerce.number().int().min(1990).max(2100).optional(),
    password: optionalPassword
  }),
  params: emptyParams,
  query: emptyQuery
});

export const studentUpdateSchema = z.object({
  body: z.object({
    universityId: z.string().trim().min(1).max(100).optional(),
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    email: email.optional(),
    mobileNumber: optionalMobileNumber,
    address: z.string().trim().max(500).optional(),
    branch: z.string().trim().min(1).max(100).optional(),
    department: z.string().trim().min(1).max(100).optional(),
    departmentId: objectId.optional(),
    courseId: objectId.optional(),
    headline: z.string().trim().max(200).optional(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
    cgpa: z.coerce.number().min(0).max(10).optional(),
    backlogs: z.coerce.number().int().min(0).optional(),
    passingYear: z.coerce.number().int().min(1990).max(2100).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const companyCreateSchema = z.object({
  body: z.object({
    companyName: z.string().trim().min(1).max(200),
    industryType: z.string().trim().min(1).max(100),
    hrRecruiterName: z.string().trim().min(1).max(100),
    email,
    yearEstablished: z.coerce.number().int().min(1800).max(2100),
    description: z.string().trim().max(1000).optional().default(''),
    website: z.string().trim().max(300).optional().default(''),
    designation: z.string().trim().max(100).optional().default(''),
    mobileNumber: optionalMobileNumber.default(''),
    officeAddress: z.string().trim().max(500).optional().default(''),
    password: optionalPassword
  }),
  params: emptyParams,
  query: emptyQuery
});

export const companyUpdateSchema = z.object({
  body: z.object({
    companyName: z.string().trim().min(1).max(200).optional(),
    industryType: z.string().trim().min(1).max(100).optional(),
    hrRecruiterName: z.string().trim().min(1).max(100).optional(),
    email: email.optional(),
    description: z.string().trim().max(1000).optional(),
    website: z.string().trim().max(300).optional(),
    yearEstablished: z.coerce.number().int().min(1800).max(2100).optional(),
    designation: z.string().trim().max(100).optional(),
    mobileNumber: optionalMobileNumber,
    officeAddress: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const companyRecruiterParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const companyRecruiterDetailParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: objectId, recruiterId: objectId }),
  query: emptyQuery
});

export const companyRecruiterCreateSchema = z.object({
  body: z.object({
    hrRecruiterName: z.string().trim().min(1).max(100).optional(),
    designation: z.string().trim().min(1).max(100).optional(),
    email,
    mobileNumber: z.string().trim().max(50).optional(),
    password: optionalPassword,
    roleId: z.string().optional(),
    accountStatus: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'LOCKED']).default('ACTIVE')
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const companyRecruiterUpdateSchema = z.object({
  body: z
    .object({
      hrRecruiterName: z.string().trim().min(1).max(100).optional(),
      designation: z.string().trim().min(1).max(100).optional(),
      email: email.optional(),
      mobileNumber: z.string().trim().max(50).optional(),
      password: optionalPassword,
      roleId: z.string().optional(),
      accountStatus: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED', 'LOCKED']).optional(),
      isPrimary: z.boolean().optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: objectId, recruiterId: objectId }),
  query: emptyQuery
});

export const placementOfficerCreateSchema = z.object({
  body: z.object({
    employeeId: z.string().trim().min(1).max(100),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    email,
    mobileNumber: z.string().trim().max(50).optional(),
    designation: z.string().trim().min(1).max(100),
    departmentId: objectId.optional().nullable(),
    department: z.string().trim().max(100).optional(),
    role: z.enum(['ROLE_PLACEMENT_HEAD', 'ROLE_PLACEMENT_COORDINATOR']).optional().default('ROLE_PLACEMENT_COORDINATOR'),
    password: optionalPassword
  }),
  params: emptyParams,
  query: emptyQuery
});

export const placementOfficerUpdateSchema = z.object({
  body: z.object({
    employeeId: z.string().trim().min(1).max(100).optional(),
    firstName: z.string().trim().min(1).max(100).optional(),
    lastName: z.string().trim().min(1).max(100).optional(),
    email: email.optional(),
    mobileNumber: z.string().trim().max(50).optional(),
    designation: z.string().trim().min(1).max(100).optional(),
    departmentId: objectId.optional().nullable(),
    department: z.string().trim().max(100).optional(),
    role: z.enum(['ROLE_PLACEMENT_HEAD', 'ROLE_PLACEMENT_COORDINATOR']).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const departmentCreateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(100),
    code: z.string().trim().min(1).max(20),
    description: z.string().trim().max(500).optional().default('')
  }),
  params: emptyParams,
  query: emptyQuery
});

export const departmentUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      code: z.string().trim().min(1).max(20).optional(),
      description: z.string().trim().max(500).optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const departmentStatusSchema = z.object({
  body: z.object({
    isActive: z.boolean()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const departmentsListSchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    search: z.string().trim().optional(),
    isActive: z
      .string()
      .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined))
      .optional()
  })
});

const courseLevelEnum = z.enum(['UNDERGRADUATE', 'POSTGRADUATE', 'DIPLOMA', 'CERTIFICATE', 'DOCTORAL']);

export const courseCreateSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(100),
    code: z.string().trim().min(1).max(20),
    departmentId: objectId,
    level: courseLevelEnum,
    durationYears: z.coerce.number().min(0.5).max(10).optional(),
    description: z.string().trim().max(500).optional().default('')
  }),
  params: emptyParams,
  query: emptyQuery
});

export const courseUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      code: z.string().trim().min(1).max(20).optional(),
      departmentId: objectId.optional(),
      level: courseLevelEnum.optional(),
      durationYears: z.coerce.number().min(0.5).max(10).optional(),
      description: z.string().trim().max(500).optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required.'),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const courseStatusSchema = z.object({
  body: z.object({
    isActive: z.boolean()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const coursesListSchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    search: z.string().trim().optional(),
    departmentId: objectId.optional(),
    level: courseLevelEnum.optional(),
    isActive: z
      .string()
      .transform((val) => (val === 'true' ? true : val === 'false' ? false : undefined))
      .optional()
  })
});

// ==========================================
// Job & Application Management Validation Schemas
// ==========================================

export const jobTypeEnum = z.enum(['FULL_TIME', 'PART_TIME', 'INTERNSHIP', 'CONTRACT']);
export const workModeEnum = z.enum(['ON_SITE', 'REMOTE', 'HYBRID']);
export const salaryFormatEnum = z.enum(['PER_ANNUM', 'PER_MONTH', 'STIPEND']);
export const eligibilityModeEnum = z.enum(['ALL_STUDENTS', 'RESTRICTED']);
export const jobStatusEnum = z.enum(['DRAFT', 'OPEN', 'PAUSED', 'CLOSED']);
export const applicationStatusEnum = z.enum([
  'APPLIED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'ASSESSMENT',
  'INTERVIEW',
  'SELECTED',
  'REJECTED',
  'WITHDRAWN'
]);

export const jobBusinessId = z
  .string()
  .trim()
  .regex(/^JOB-\d{4,}$/i, 'Invalid Job Business ID format (e.g. JOB-0001).');

export const applicationBusinessId = z
  .string()
  .trim()
  .regex(/^APP-\d{4,}$/i, 'Invalid Application Business ID format (e.g. APP-0001).');

export const compensationSchema = z
  .object({
    salaryMin: z.coerce.number().min(0, 'Minimum salary must be nonnegative.').optional(),
    salaryMax: z.coerce.number().min(0, 'Maximum salary must be nonnegative.').optional(),
    currency: z.string().trim().max(10).default('INR'),
    salaryFormat: salaryFormatEnum.default('PER_ANNUM'),
    additionalPerks: z.string().trim().max(500).optional()
  })
  .refine(
    (val) => {
      if (val.salaryMin !== undefined && val.salaryMax !== undefined) {
        return val.salaryMax >= val.salaryMin;
      }
      return true;
    },
    {
      message: 'Maximum salary cannot be less than minimum salary.',
      path: ['salaryMax']
    }
  );

export const eligibilityCriteriaSchema = z.object({
  allowedDepartmentIds: z.array(objectId).optional().default([]),
  allowedCourseIds: z.array(objectId).optional().default([]),
  allowedPassingYears: z.array(z.coerce.number().int().min(1990).max(2100)).optional().default([]),
  minCgpa: z.coerce.number().min(0).max(10).default(0),
  maxActiveBacklogs: z.coerce.number().int().min(0).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(50)).optional().default([]),
  preferredSkills: z.array(z.string().trim().min(1).max(50)).optional().default([]),
  requiresNaandiTraining: z.boolean().default(true)
});

export const recruitmentStageSchema = z.object({
  stageId: z
    .string()
    .trim()
    .min(1)
    .default(() => `stage_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`),
  name: z.string().trim().min(2, 'Stage name must be at least 2 characters.').max(100),
  mappedStatus: z
    .enum(['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'SELECTED'])
    .default('UNDER_REVIEW'),
  order: z.coerce.number().int().min(1),
  description: z.string().trim().max(500).optional().default(''),
  isMandatory: z.boolean().default(true)
});

export const pipelineInputSchema = z.object({
  version: z.coerce.number().int().min(1).optional(),
  stages: z.array(recruitmentStageSchema).min(1, 'At least one recruitment stage is required.')
});

export const jobCreateSchema = z.object({
  body: z
    .object({
      companyId: objectId.optional(),
      title: z.string().trim().min(2, 'Job title must be at least 2 characters.').max(150, 'Job title cannot exceed 150 characters.'),
      description: z.string().trim().min(10, 'Job description must be at least 10 characters.'),
      responsibilities: z
        .union([
          z.array(z.string().trim().min(1, 'Responsibility cannot be empty.')),
          z.string().trim()
        ])
        .optional(),
      jobType: jobTypeEnum,
      category: z.string().trim().max(100).optional(),
      workMode: workModeEnum,
      location: z.string().trim().max(150).optional(),
      vacancies: z.coerce.number().int('Vacancies must be an integer.').min(1, 'At least 1 vacancy is required.'),
      compensation: compensationSchema.optional(),
      selectionProcess: z.array(z.string().trim().min(1).max(100)).optional().default([]),
      pipelineControl: z.enum(['COMPANY', 'UNIVERSITY']).optional(),
      companyCanModifyPipeline: z.boolean().optional(),
      pipeline: pipelineInputSchema.optional(),
      eligibilityMode: eligibilityModeEnum.default('RESTRICTED'),
      eligibilityCriteria: eligibilityCriteriaSchema.optional(),
      deadline: z
        .string()
        .trim()
        .refine((val) => !isNaN(Date.parse(val)), { message: 'Valid deadline date is required.' }),
      status: z.enum(['DRAFT', 'OPEN']).optional().default('DRAFT')
    })
    .refine(
      (data) => {
        if ((data.workMode === 'ON_SITE' || data.workMode === 'HYBRID') && (!data.location || !data.location.trim())) {
          return false;
        }
        return true;
      },
      {
        message: 'Location is required for On-Site or Hybrid jobs.',
        path: ['location']
      }
    ),
  params: emptyParams,
  query: emptyQuery
});

export const jobIdParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const jobUpdateSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(2).max(150).optional(),
      description: z.string().trim().min(10).optional(),
      responsibilities: z
        .union([
          z.array(z.string().trim().min(1, 'Responsibility cannot be empty.')),
          z.string().trim()
        ])
        .optional(),
      jobType: jobTypeEnum.optional(),
      category: z.string().trim().max(100).optional(),
      workMode: workModeEnum.optional(),
      location: z.string().trim().max(150).optional(),
      vacancies: z.coerce.number().int().min(1).optional(),
      compensation: compensationSchema.optional(),
      selectionProcess: z.array(z.string().trim().min(1).max(100)).optional(),
      pipelineControl: z.enum(['COMPANY', 'UNIVERSITY']).optional(),
      companyCanModifyPipeline: z.boolean().optional(),
      pipeline: pipelineInputSchema.optional(),
      pipelineChangeReason: z.string().trim().max(300).optional(),
      eligibilityMode: eligibilityModeEnum.optional(),
      eligibilityCriteria: eligibilityCriteriaSchema.optional(),
      deadline: z
        .string()
        .trim()
        .refine((val) => !isNaN(Date.parse(val)), { message: 'Valid deadline date is required.' })
        .optional(),
      status: jobStatusEnum.optional()
    })
    .refine((body) => Object.keys(body).length > 0, 'At least one field is required for update.'),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const jobStatusUpdateSchema = z.object({
  body: z.object({
    status: z.enum(['OPEN', 'PAUSED', 'CLOSED']),
    note: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const jobReopenSchema = z.object({
  body: z.object({
    newDeadline: z
      .string()
      .trim()
      .refine((val) => !isNaN(Date.parse(val)), { message: 'Valid new deadline date is required.' }),
    vacancies: z.coerce.number().int().min(1).optional(),
    note: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const jobSuspendSchema = z.object({
  body: z.object({
    isSuspended: z.boolean(),
    suspensionReason: z.string().trim().min(3, 'Suspension reason must be at least 3 characters.').max(500)
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const jobListQuerySchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    search: z.string().trim().optional(),
    companyId: objectId.optional(),
    jobType: jobTypeEnum.optional(),
    workMode: workModeEnum.optional(),
    status: jobStatusEnum.optional(),
    departmentId: objectId.optional(),
    courseId: objectId.optional(),
    eligibleOnly: z
      .union([z.boolean(), z.string().transform((val) => val === 'true')])
      .optional(),
    category: z.string().trim().optional(),
    location: z.string().trim().optional(),
    minSalary: z.coerce.number().min(0).optional(),
    datePosted: z.enum(['24h', '7d', '30d']).optional(),
    closingSoon: z
      .union([z.boolean(), z.string().transform((val) => val === 'true')])
      .optional(),
    sortBy: z.enum(['recent', 'deadline', 'vacancies', 'salary']).optional()
  })
});

export const applicationCreateSchema = z.object({
  body: z
    .object({
      jobId: objectId,
      customResume: z
        .object({
          url: z.string().trim().min(1, 'Resume URL is required.'),
          fileName: z.string().trim().min(1, 'Resume filename is required.').max(255),
          fileSize: z.coerce.number().int().min(1).optional(),
          source: z.enum(['PROFILE', 'JOB_SPECIFIC']).optional().default('JOB_SPECIFIC')
        })
        .nullable()
        .optional()
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery
});

export const applicationStatusUpdateSchema = z.object({
  body: z.object({
    status: z.enum(['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'SELECTED', 'REJECTED']),
    note: z.string().trim().max(500).optional(),
    reviewerNotes: z.string().trim().max(1000).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const applicationWithdrawSchema = z.object({
  body: z.object({
    reason: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const applicationListQuerySchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    jobId: objectId.optional(),
    studentId: objectId.optional(),
    companyId: objectId.optional(),
    status: applicationStatusEnum.optional(),
    recruitmentRound: z.coerce.number().int().min(1).optional(),
    passingYear: z.coerce.number().int().min(1990).max(2100).optional(),
    minCgpa: z.coerce.number().min(0).max(10).optional(),
    search: z.string().trim().max(100).optional()
  })
});

export const applicationIdParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: objectId }),
  query: emptyQuery
});

export const applicationBulkStatusUpdateSchema = z.object({
  body: z.object({
    applicationIds: z.array(objectId).min(1, 'At least one application ID must be provided.').max(100),
    status: z.enum(['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'SELECTED', 'REJECTED']),
    note: z.string().trim().max(500).optional(),
    reviewerNotes: z.string().trim().max(1000).optional()
  }),
  params: emptyParams,
  query: emptyQuery
});

/* ==========================================================================
   INTERVIEW & ASSESSMENT MANAGEMENT SCHEMAS
   ========================================================================== */

export const interviewBusinessId = z
  .string()
  .trim()
  .regex(/^INT-\d{4,}$/i, 'Invalid Interview Business ID format (e.g. INT-0001).');

export const interviewStatusEnum = z.enum([
  'SCHEDULED',
  'COMPLETED',
  'CANCELLED',
  'RESCHEDULED',
  'CANDIDATE_ABSENT',
  'PENDING_FEEDBACK'
]);

export const interviewTypeEnum = z.enum(['ONLINE', 'OFFLINE']);

export const interviewResultEnum = z.enum([
  'PENDING',
  'QUALIFIED',
  'DISQUALIFIED',
  'PASSED',
  'FAILED',
  'ON_HOLD'
]);

export const assessmentTypeEnum = z.enum([
  'APTITUDE',
  'WRITTEN',
  'PRACTICAL',
  'CODING',
  'BUSINESS_CASE',
  'SUBJECT_KNOWLEDGE'
]);

export const assessmentCompletionStatusEnum = z.enum([
  'PENDING',
  'SUBMITTED',
  'EVALUATED',
  'MISSED'
]);

export const interviewCreateSchema = z.object({
  body: z
    .object({
      applicationId: objectId,
      roundNumber: z.coerce.number().int().min(1).optional(),
      roundName: z.string().trim().min(2, 'Round name must be at least 2 characters.').max(150),
      interviewType: interviewTypeEnum.default('ONLINE'),
      scheduledAt: z
        .string()
        .refine((d) => !isNaN(new Date(d).getTime()), 'Valid scheduledAt date is required.'),
      durationMinutes: z.coerce.number().int().min(1).max(1440).default(30),
      meetingLink: z.string().trim().url('Invalid meeting link URL.').or(z.literal('')).optional().nullable(),
      venue: z.string().trim().max(300).optional().nullable(),
      instructions: z.string().trim().max(2000).optional().default(''),
      interviewerName: z.string().trim().max(100).optional().nullable(),
      interviewerDesignation: z.string().trim().max(100).optional().nullable(),
      pipelineStageId: z.string().trim().optional()
    })
    .refine(
      (data) => {
        if (data.interviewType === 'OFFLINE' && data.venue !== undefined && data.venue !== null) {
          return data.venue.trim().length > 0;
        }
        return true;
      },
      { message: 'Venue cannot be empty for offline interviews.', path: ['venue'] }
    ),
  params: emptyParams,
  query: emptyQuery
});

export const interviewRescheduleSchema = z.object({
  body: z
    .object({
      scheduledAt: z
        .string()
        .refine((d) => !isNaN(new Date(d).getTime()), 'Valid scheduledAt date is required.'),
      durationMinutes: z.coerce.number().int().min(1).max(1440).optional(),
      meetingLink: z.string().trim().url('Invalid meeting link URL.').or(z.literal('')).optional().nullable(),
      venue: z.string().trim().max(300).optional().nullable(),
      instructions: z.string().trim().max(2000).optional(),
      rescheduleReason: z.string().trim().max(500).optional().nullable()
    }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewCancelSchema = z.object({
  body: z.object({
    cancellationReason: z.string().trim().max(500).optional().nullable()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewStatusUpdateSchema = z.object({
  body: z.object({
    status: interviewStatusEnum,
    note: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewAttendanceSchema = z.object({
  body: z.object({
    attendance: z.enum(['PRESENT', 'ABSENT']),
    notes: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewFeedbackSchema = z.object({
  body: z.object({
    feedback: z.string().trim().min(1, 'Feedback is required.').max(5000),
    rating: z.coerce.number().int().min(1).max(5).optional().nullable(),
    notes: z.string().trim().max(2000).optional(),
    interviewerName: z.string().trim().max(100).optional().nullable(),
    interviewerDesignation: z.string().trim().max(100).optional().nullable(),
    status: z.enum(['COMPLETED', 'PENDING_FEEDBACK']).optional()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewPublishResultSchema = z.object({
  body: z.object({
    result: interviewResultEnum,
    feedback: z.string().trim().max(5000).optional(),
    publish: z.boolean().default(true)
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const assessmentCreateSchema = z.object({
  body: z
    .object({
      applicationId: objectId,
      roundNumber: z.coerce.number().int().min(1).optional(),
      roundName: z.string().trim().min(2).max(150).optional(),
      assessmentTitle: z.string().trim().min(2, 'Assessment title must be at least 2 characters.').max(150),
      assessmentType: assessmentTypeEnum,
      scheduledAt: z
        .string()
        .refine((d) => !isNaN(new Date(d).getTime()), 'Valid scheduledAt date is required.'),
      durationMinutes: z.coerce.number().int().min(1).max(1440).optional().default(60),
      instructions: z.string().trim().max(2000).optional().default(''),
      externalUrl: z.string().trim().url('Invalid external assessment URL.').or(z.literal('')).optional().nullable(),
      venue: z.string().trim().max(300).optional().nullable(),
      maxMarks: z.coerce.number().min(0).max(1000).optional().nullable(),
      pipelineStageId: z.string().trim().optional()
    }),
  params: emptyParams,
  query: emptyQuery
});

export const assessmentUpdateSchema = z.object({
  body: z
    .object({
      assessmentTitle: z.string().trim().min(2).max(150).optional(),
      assessmentType: assessmentTypeEnum.optional(),
      scheduledAt: z
        .string()
        .refine((d) => !isNaN(new Date(d).getTime()), 'Valid scheduledAt date is required.')
        .optional(),
      instructions: z.string().trim().max(2000).optional(),
      externalUrl: z.string().trim().url('Invalid external assessment URL.').or(z.literal('')).optional().nullable(),
      venue: z.string().trim().max(300).optional().nullable(),
      maxMarks: z.coerce.number().min(0).max(1000).optional().nullable(),
      obtainedMarks: z.coerce.number().min(0).max(1000).optional().nullable(),
      result: interviewResultEnum.optional(),
      feedback: z.string().trim().max(5000).optional(),
      assessmentCompletionStatus: assessmentCompletionStatusEnum.optional(),
      publishResult: z.boolean().optional()
    })
    .refine(
      (data) => {
        if (data.maxMarks !== undefined && data.maxMarks !== null && data.obtainedMarks !== undefined && data.obtainedMarks !== null) {
          return data.obtainedMarks <= data.maxMarks;
        }
        return true;
      },
      { message: 'Obtained marks cannot exceed maximum marks.', path: ['obtainedMarks'] }
    ),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const interviewListQuerySchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    jobId: objectId.optional(),
    studentId: objectId.optional(),
    candidateId: objectId.optional(),
    applicationId: objectId.optional(),
    roundNumber: z.coerce.number().int().min(1).optional(),
    status: interviewStatusEnum.optional(),
    interviewType: interviewTypeEnum.optional(),
    activityCategory: z.enum(['INTERVIEW', 'ASSESSMENT']).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    search: z.string().trim().max(100).optional()
  })
});

export const interviewIdParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const applicationIdHistoryParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ applicationId: objectId }),
  query: emptyQuery
});

/* ==========================================================================
   PLACEMENT MANAGEMENT SCHEMAS
   ========================================================================== */

export const placementBusinessId = z
  .string()
  .trim()
  .regex(/^PLAC-\d{4,}$/i, 'Invalid Placement Business ID format (e.g. PLAC-0001).');

export const placementStatusEnum = z.enum([
  'SELECTED',
  'OFFERED',
  'ACCEPTED',
  'OFFER_DECLINED',
  'JOINED',
  'OFFER_REVOKED'
]);

export const placementIssueOfferSchema = z.object({
  body: z.object({
    offeredDesignation: z.string().trim().min(2, 'Offered designation must be at least 2 characters.').max(150),
    salary: z.coerce.number().min(0, 'Salary must be a non-negative number.'),
    compensationDetails: z.record(z.any()).optional().nullable(),
    offerLetterUrl: z
      .string()
      .trim()
      .refine(
        (val) => !val || val.startsWith('/') || /^https?:\/\//i.test(val),
        'Offer letter must be a valid uploaded file path or web URL.'
      )
      .or(z.literal(''))
      .optional()
      .nullable(),
    offerLetterFileName: z.string().trim().max(255).optional().nullable(),
    offerLetterFileSize: z.coerce.number().optional().nullable(),
    offerDeadline: z
      .string()
      .refine((d) => !isNaN(new Date(d).getTime()), 'Valid offer deadline date is required.')
      .optional()
      .nullable(),
    offerTerms: z.string().trim().max(3000).optional().nullable(),
    note: z.string().trim().max(500).optional()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const placementStudentResponseSchema = z.object({
  body: z.object({
    response: z.enum(['ACCEPTED', 'DECLINED']),
    note: z.string().trim().max(1000).optional().nullable()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const placementJoiningUpdateSchema = z.object({
  body: z.object({
    joiningDate: z
      .string()
      .refine((d) => !isNaN(new Date(d).getTime()), 'Valid joining date is required.'),
    joiningLocation: z.string().trim().max(255).optional().nullable(),
    joiningDesignation: z.string().trim().max(150).optional().nullable(),
    joiningNotes: z.string().trim().max(2000).optional().nullable()
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const placementRevokeOfferSchema = z.object({
  body: z.object({
    revocationReason: z.string().trim().min(3, 'Revocation reason is required (min 3 characters).').max(1000)
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const placementAdminCorrectionSchema = z.object({
  body: z.object({
    status: placementStatusEnum.optional(),
    salary: z.coerce.number().min(0).optional(),
    offeredDesignation: z.string().trim().min(2).max(150).optional(),
    joiningDate: z
      .string()
      .refine((d) => !isNaN(new Date(d).getTime()), 'Valid joining date is required.')
      .optional()
      .nullable(),
    correctionReason: z.string().trim().min(3, 'Correction reason is required.').max(1000)
  }),
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});

export const placementListQuerySchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: pagination.extend({
    departmentId: objectId.optional(),
    department: z.string().trim().optional(),
    courseId: objectId.optional(),
    course: z.string().trim().optional(),
    companyId: objectId.optional(),
    company: z.string().trim().optional(),
    jobId: objectId.optional(),
    passingYear: z.coerce.number().int().min(1990).max(2100).optional(),
    status: placementStatusEnum.optional(),
    selectedFrom: z.string().optional(),
    selectedTo: z.string().optional(),
    selectionDateFrom: z.string().optional(),
    selectionDateTo: z.string().optional(),
    joiningFrom: z.string().optional(),
    joiningTo: z.string().optional(),
    isJoined: z
      .union([z.boolean(), z.string().transform((v) => v === 'true')])
      .optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(['selectionDate', 'joiningDate', 'salary', 'createdAt', 'status']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional()
  })
});

export const placementExportQuerySchema = z.object({
  body: emptyBody,
  params: emptyParams,
  query: z.object({
    departmentId: objectId.optional(),
    department: z.string().trim().optional(),
    courseId: objectId.optional(),
    course: z.string().trim().optional(),
    companyId: objectId.optional(),
    company: z.string().trim().optional(),
    jobId: objectId.optional(),
    passingYear: z.coerce.number().int().min(1990).max(2100).optional(),
    status: placementStatusEnum.optional(),
    selectedFrom: z.string().optional(),
    selectedTo: z.string().optional(),
    selectionDateFrom: z.string().optional(),
    selectionDateTo: z.string().optional(),
    joiningFrom: z.string().optional(),
    joiningTo: z.string().optional(),
    isJoined: z
      .union([z.boolean(), z.string().transform((v) => v === 'true')])
      .optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(['selectionDate', 'joiningDate', 'salary', 'createdAt', 'status']).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional()
  })
});

export const placementIdParamsSchema = z.object({
  body: emptyBody,
  params: z.object({ id: z.string().trim().min(1) }),
  query: emptyQuery
});





