import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { departmentService } from '../../services/department.service.js';
import { courseService } from '../../services/course.service.js';
import { companyService } from '../../services/company.service.js';
import {
  XIcon,
  PlusIcon,
  SearchIcon,
  CheckIcon,
  AlertCircleIcon,
  TrashIcon,
  RefreshCwIcon
} from '../../components/common/Icons.jsx';
import {
  getJobTypeLabel,
  getWorkModeLabel,
  formatDate
} from '../../utils/job-helpers.js';

export const DEFAULT_PIPELINE_STAGES = [
  {
    stageId: 'stage_screening',
    name: 'Resume Screening',
    mappedStatus: 'UNDER_REVIEW',
    order: 1,
    description: 'Initial profile and document screening.',
    isMandatory: true
  },
  {
    stageId: 'stage_assessment',
    name: 'Assessment / Evaluation',
    mappedStatus: 'ASSESSMENT',
    order: 2,
    description: 'Evaluation test, assignment, or aptitude round.',
    isMandatory: true
  },
  {
    stageId: 'stage_interview',
    name: 'Interview',
    mappedStatus: 'INTERVIEW',
    order: 3,
    description: 'Candidate interview and evaluation.',
    isMandatory: true
  }
];

const DEFAULT_FORM = {
  companyId: '',
  title: '',
  category: '',
  jobType: 'FULL_TIME',
  workMode: 'ON_SITE',
  location: 'Surat, Gujarat',
  vacancies: 1,
  description: '',
  responsibilities: [''],
  compensation: {
    salaryMin: '',
    salaryMax: '',
    currency: 'INR',
    salaryFormat: 'PER_ANNUM',
    additionalPerks: ''
  },
  requiredSkills: '',
  preferredSkills: '',
  pipelineControl: 'COMPANY',
  companyCanModifyPipeline: false,
  pipeline: {
    version: 1,
    stages: DEFAULT_PIPELINE_STAGES
  },
  selectionProcess: ['Resume Screening', 'Technical Assessment', 'HR Interview'],
  pipelineChangeReason: '',
  eligibilityMode: 'ALL_STUDENTS',
  eligibilityCriteria: {
    allowedDepartmentIds: [],
    allowedCourseIds: [],
    allowedPassingYears: [],
    minCgpa: 0,
    maxActiveBacklogs: null,
    requiredSkills: '',
    preferredSkills: '',
    requiresNaandiTraining: true
  },
  deadline: '',
  status: 'OPEN'
};

const STEPS = [
  { id: 'info', num: 1, title: 'Job Information' },
  { id: 'compensation', num: 2, title: 'Compensation' },
  { id: 'eligibility', num: 3, title: 'Student Eligibility' },
  { id: 'hiring', num: 4, title: 'Hiring & Review' }
];

export function JobFormModal({
  isOpen,
  onClose,
  job,
  user,
  role,
  onSave
}) {
  const isEdit = Boolean(job?._id);
  const isCompany =
    user?.userType === 'COMPANY' ||
    role?.id === 'ROLE_COMPANY' ||
    user?.roleId === 'ROLE_COMPANY';
  const isStaff = !isCompany;

  // Step state
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  // Form Data
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [departments, setDepartments] = useState([]);
  const [courses, setCourses] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(false);
  const [lookupError, setLookupError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [newSelectionStep, setNewSelectionStep] = useState('');

  // Eligibility specific state
  const [isAllDepartments, setIsAllDepartments] = useState(true);
  const [selectedDeptIds, setSelectedDeptIds] = useState([]);
  const [isAllCourses, setIsAllCourses] = useState(true);
  const [selectedCourseIds, setSelectedCourseIds] = useState([]);
  const [selectedDegreeLevel, setSelectedDegreeLevel] = useState('ALL'); // 'ALL' | 'UG' | 'PG'
  const [deptSearch, setDeptSearch] = useState('');
  const [courseSearch, setCourseSearch] = useState('');

  // Fetch departments, courses, and companies with retry support
  const loadLookups = useCallback(async () => {
    try {
      setLoadingLookups(true);
      setLookupError(null);
      const [deptRes, courseRes] = await Promise.all([
        departmentService.listDepartments({ limit: 100 }),
        courseService.listCourses({ limit: 100 })
      ]);

      const deptList = deptRes?.items || deptRes?.departments || (Array.isArray(deptRes) ? deptRes : []);
      const courseList = courseRes?.items || courseRes?.courses || (Array.isArray(courseRes) ? courseRes : []);
      setDepartments(Array.isArray(deptList) ? deptList : []);
      setCourses(Array.isArray(courseList) ? courseList : []);

      if (isStaff && !isEdit) {
        const compRes = await companyService.listCompanies({ limit: 100 });
        const compList = compRes?.companies || compRes?.items || (Array.isArray(compRes) ? compRes : []);
        setCompanies(Array.isArray(compList) ? compList : []);
      }
    } catch (err) {
      console.error('Failed to load lookup data:', err);
      setLookupError('Failed to load departments and courses. Please check connection and click Retry.');
    } finally {
      setLoadingLookups(false);
    }
  }, [isStaff, isEdit]);

  useEffect(() => {
    if (!isOpen) return;
    loadLookups();
  }, [isOpen, loadLookups]);

  // Reset or initialize on modal open
  useEffect(() => {
    if (!isOpen) return;

    setCurrentStepIndex(0);
    setErrors({});
    setDeptSearch('');
    setCourseSearch('');

    if (job) {
      let formattedDeadline = '';
      if (job.deadline) {
        const d = new Date(job.deadline);
        if (!isNaN(d.getTime())) {
          formattedDeadline = d.toISOString().slice(0, 16);
        }
      }

      const crit = job.eligibilityCriteria || {};
      const savedDeptIds = (crit.allowedDepartmentIds || []).map((d) => String(d._id || d));
      const savedCourseIds = (crit.allowedCourseIds || []).map((c) => String(c._id || c));

      const hasDeptRestrictions = savedDeptIds.length > 0;
      const hasCourseRestrictions = savedCourseIds.length > 0;

      setIsAllDepartments(!hasDeptRestrictions);
      setSelectedDeptIds(savedDeptIds);
      setIsAllCourses(!hasCourseRestrictions);
      setSelectedCourseIds(savedCourseIds);
      setSelectedDegreeLevel('ALL');

      const reqSkillsStr = Array.isArray(crit.requiredSkills)
        ? crit.requiredSkills.join(', ')
        : (typeof crit.requiredSkills === 'string' ? crit.requiredSkills : (job.requiredSkills || ''));
      const prefSkillsStr = Array.isArray(crit.preferredSkills)
        ? crit.preferredSkills.join(', ')
        : (typeof crit.preferredSkills === 'string' ? crit.preferredSkills : (job.preferredSkills || ''));

      // Normalize responsibilities to array of strings
      let initialResponsibilities = [''];
      if (Array.isArray(job.responsibilities) && job.responsibilities.length > 0) {
        initialResponsibilities = [...job.responsibilities];
      } else if (typeof job.responsibilities === 'string' && job.responsibilities.trim()) {
        initialResponsibilities = job.responsibilities
          .split('\n')
          .map((r) => r.trim().replace(/^[-*•]\s*/, ''))
          .filter(Boolean);
        if (initialResponsibilities.length === 0) initialResponsibilities = [''];
      }

      setFormData({
        companyId: job.companyId?._id || job.companyId || '',
        title: job.title || '',
        category: job.category || '',
        jobType: job.jobType || 'FULL_TIME',
        workMode: job.workMode || 'ON_SITE',
        location: job.location || '',
        vacancies: job.vacancies || 1,
        description: job.description || '',
        responsibilities: initialResponsibilities,
        requiredSkills: reqSkillsStr,
        preferredSkills: prefSkillsStr,
        compensation: {
          salaryMin: job.compensation?.salaryMin ?? '',
          salaryMax: job.compensation?.salaryMax ?? '',
          currency: job.compensation?.currency || 'INR',
          salaryFormat: job.compensation?.salaryFormat || 'PER_ANNUM',
          additionalPerks: job.compensation?.additionalPerks || ''
        },
        pipelineControl: job.pipelineControl || (isCompany ? 'COMPANY' : 'UNIVERSITY'),
        companyCanModifyPipeline: Boolean(job.companyCanModifyPipeline),
        pipeline: {
          version: job.pipeline?.version || 1,
          stages:
            job.pipeline && Array.isArray(job.pipeline.stages) && job.pipeline.stages.length > 0
              ? job.pipeline.stages
              : Array.isArray(job.selectionProcess) && job.selectionProcess.length > 0
              ? job.selectionProcess.map((stepName, idx) => ({
                  stageId: `stage_${idx + 1}`,
                  name: stepName,
                  mappedStatus:
                    idx === 0
                      ? 'UNDER_REVIEW'
                      : idx === job.selectionProcess.length - 1
                      ? 'INTERVIEW'
                      : 'ASSESSMENT',
                  order: idx + 1,
                  description: '',
                  isMandatory: true
                }))
              : DEFAULT_PIPELINE_STAGES
        },
        selectionProcess:
          job.pipeline && Array.isArray(job.pipeline.stages) && job.pipeline.stages.length > 0
            ? job.pipeline.stages.map((st) => st.name)
            : Array.isArray(job.selectionProcess) && job.selectionProcess.length > 0
            ? [...job.selectionProcess]
            : DEFAULT_PIPELINE_STAGES.map((st) => st.name),
        pipelineChangeReason: '',
        eligibilityMode: job.eligibilityMode || (hasDeptRestrictions || hasCourseRestrictions ? 'RESTRICTED' : 'ALL_STUDENTS'),
        eligibilityCriteria: {
          allowedDepartmentIds: savedDeptIds,
          allowedCourseIds: savedCourseIds,
          allowedPassingYears: [],
          minCgpa: 0,
          maxActiveBacklogs: null,
          requiredSkills: reqSkillsStr,
          preferredSkills: prefSkillsStr,
          requiresNaandiTraining: true
        },
        deadline: formattedDeadline,
        status: job.status || 'DRAFT'
      });
    } else {
      const future = new Date();
      future.setDate(future.getDate() + 14);
      future.setHours(23, 59, 0, 0);

      setIsAllDepartments(true);
      setSelectedDeptIds([]);
      setIsAllCourses(true);
      setSelectedCourseIds([]);
      setSelectedDegreeLevel('ALL');

      setFormData({
        ...DEFAULT_FORM,
        pipelineControl: isCompany ? 'COMPANY' : 'UNIVERSITY',
        pipeline: {
          version: 1,
          stages: DEFAULT_PIPELINE_STAGES
        },
        selectionProcess: [...DEFAULT_FORM.selectionProcess],
        responsibilities: [''],
        eligibilityMode: 'ALL_STUDENTS',
        deadline: future.toISOString().slice(0, 16)
      });
    }
  }, [isOpen, job]);

  // Form field changes
  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: null }));
    }
  };

  const handleCompensationChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      compensation: { ...prev.compensation, [field]: value }
    }));
    if (errors.compensation) {
      setErrors((prev) => ({ ...prev, compensation: null }));
    }
  };

  const handleCriteriaChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      eligibilityCriteria: { ...prev.eligibilityCriteria, [field]: value }
    }));
  };

  // Repeatable responsibility items handlers
  const handleResponsibilityChange = (index, value) => {
    setFormData((prev) => {
      const updated = [...prev.responsibilities];
      updated[index] = value;
      return { ...prev, responsibilities: updated };
    });
    if (errors.responsibilities) {
      setErrors((prev) => ({ ...prev, responsibilities: null }));
    }
  };

  const handleAddResponsibility = () => {
    setFormData((prev) => ({
      ...prev,
      responsibilities: [...prev.responsibilities, '']
    }));
  };

  const handleRemoveResponsibility = (index) => {
    setFormData((prev) => {
      const updated = prev.responsibilities.filter((_, i) => i !== index);
      return { ...prev, responsibilities: updated.length > 0 ? updated : [''] };
    });
  };

  // Selection process stage actions
  const handleAddSelectionStep = () => {
    if (!newSelectionStep.trim()) return;
    setFormData((prev) => ({
      ...prev,
      selectionProcess: [...prev.selectionProcess, newSelectionStep.trim()]
    }));
    setNewSelectionStep('');
  };

  const handleRemoveSelectionStep = (index) => {
    setFormData((prev) => ({
      ...prev,
      selectionProcess: prev.selectionProcess.filter((_, i) => i !== index)
    }));
  };

  // Department selection handlers
  const handleToggleAllDepartments = (checked) => {
    if (checked) {
      setIsAllDepartments(true);
      setSelectedDeptIds([]);
      setIsAllCourses(true);
      setSelectedCourseIds([]);
      setSelectedDegreeLevel('ALL');
    } else {
      setIsAllDepartments(false);
      setSelectedDeptIds([]);
      setIsAllCourses(false);
      setSelectedCourseIds([]);
    }
    if (errors.departments) {
      setErrors((prev) => ({ ...prev, departments: null }));
    }
  };

  const handleToggleDepartment = (deptId, checked) => {
    const idStr = String(deptId);
    let nextDepts = [];

    if (isAllDepartments) {
      if (!checked) {
        nextDepts = departments
          .filter((d) => String(d._id) !== idStr)
          .map((d) => String(d._id));
        setIsAllDepartments(false);
        setSelectedDeptIds(nextDepts);
      }
      return;
    }

    if (checked) {
      nextDepts = Array.from(new Set([...selectedDeptIds, idStr]));
      if (departments.length > 0 && nextDepts.length === departments.length) {
        setIsAllDepartments(true);
        setSelectedDeptIds([]);
      } else {
        setSelectedDeptIds(nextDepts);
      }
    } else {
      nextDepts = selectedDeptIds.filter((id) => id !== idStr);
      setSelectedDeptIds(nextDepts);

      // Clean up orphaned course selections
      if (!isAllCourses) {
        setSelectedCourseIds((prev) =>
          prev.filter((cId) => {
            const courseObj = courses.find((c) => String(c._id) === String(cId));
            const cDeptId = String(courseObj?.departmentId?._id || courseObj?.departmentId || '');
            return nextDepts.includes(cDeptId);
          })
        );
      }
    }

    if (errors.departments) {
      setErrors((prev) => ({ ...prev, departments: null }));
    }
  };

  // Filtered courses based on selected departments
  const availableCourses = useMemo(() => {
    if (isAllDepartments) return courses;
    return courses.filter((c) => {
      const dId = String(c.departmentId?._id || c.departmentId || '');
      return selectedDeptIds.includes(dId);
    });
  }, [courses, isAllDepartments, selectedDeptIds]);

  // Course degree level helpers
  const isUndergradCourse = (course) => {
    const lvl = String(course?.level || '').toUpperCase();
    return lvl === 'UNDERGRADUATE' || lvl === 'UG';
  };

  const isPostgradCourse = (course) => {
    const lvl = String(course?.level || '').toUpperCase();
    return lvl === 'POSTGRADUATE' || lvl === 'PG';
  };

  // Course selection handlers
  const handleToggleAllCourses = (checked) => {
    if (checked) {
      setIsAllCourses(true);
      setSelectedCourseIds([]);
      setSelectedDegreeLevel('ALL');
    } else {
      setIsAllCourses(false);
      setSelectedCourseIds([]);
    }
    if (errors.courses) {
      setErrors((prev) => ({ ...prev, courses: null }));
    }
  };

  const handleToggleCourse = (courseId, checked) => {
    const idStr = String(courseId);

    if (isAllCourses) {
      if (!checked) {
        const remaining = availableCourses
          .filter((c) => String(c._id) !== idStr)
          .map((c) => String(c._id));
        setIsAllCourses(false);
        setSelectedCourseIds(remaining);
      }
      return;
    }

    if (checked) {
      const updated = Array.from(new Set([...selectedCourseIds, idStr]));
      if (availableCourses.length > 0 && updated.length >= availableCourses.length) {
        setIsAllCourses(true);
        setSelectedCourseIds([]);
      } else {
        setSelectedCourseIds(updated);
      }
    } else {
      setSelectedCourseIds((prev) => prev.filter((id) => id !== idStr));
    }

    if (errors.courses) {
      setErrors((prev) => ({ ...prev, courses: null }));
    }
  };

  const handleSelectDegreeLevel = (level) => {
    setSelectedDegreeLevel(level);

    if (level === 'ALL') {
      setIsAllCourses(true);
      setSelectedCourseIds([]);
    } else if (level === 'UG') {
      setIsAllCourses(false);
      const ugIds = availableCourses.filter(isUndergradCourse).map((c) => String(c._id));
      setSelectedCourseIds(ugIds);
    } else if (level === 'PG') {
      setIsAllCourses(false);
      const pgIds = availableCourses.filter(isPostgradCourse).map((c) => String(c._id));
      setSelectedCourseIds(pgIds);
    }

    if (errors.courses) {
      setErrors((prev) => ({ ...prev, courses: null }));
    }
  };

  // Filtered lists for search
  const filteredDepartments = useMemo(() => {
    if (!deptSearch.trim()) return departments;
    const q = deptSearch.toLowerCase().trim();
    return departments.filter(
      (d) =>
        (d.name || '').toLowerCase().includes(q) ||
        (d.code || '').toLowerCase().includes(q)
    );
  }, [departments, deptSearch]);

  const filteredCourses = useMemo(() => {
    let list = availableCourses;

    if (selectedDegreeLevel === 'UG') {
      list = list.filter(isUndergradCourse);
    } else if (selectedDegreeLevel === 'PG') {
      list = list.filter(isPostgradCourse);
    }

    if (!courseSearch.trim()) return list;
    const q = courseSearch.toLowerCase().trim();
    return list.filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (c.code || '').toLowerCase().includes(q) ||
        (c.level || '').toLowerCase().includes(q)
    );
  }, [availableCourses, selectedDegreeLevel, courseSearch]);

  // Step-by-Step Validation
  const validateStep = (stepIdx, targetStatus = formData.status) => {
    const newErrors = {};

    if (stepIdx === 0) {
      if (!formData.title?.trim()) {
        newErrors.title = 'Job title is required (minimum 2 characters).';
      } else if (formData.title.trim().length < 2) {
        newErrors.title = 'Job title must be at least 2 characters.';
      }

      if (!formData.category?.trim()) {
        newErrors.category = 'Job Category / Domain is required.';
      }

      if (!formData.description?.trim()) {
        newErrors.description = 'Job description is required (minimum 10 characters).';
      } else if (formData.description.trim().length < 10) {
        newErrors.description = 'Job description must be at least 10 characters.';
      }

      // Validate repeatable responsibilities
      const cleanedResp = (formData.responsibilities || [])
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter(Boolean);
      if (cleanedResp.length === 0) {
        newErrors.responsibilities = 'At least one job responsibility is required.';
      }

      if (!formData.vacancies || Number(formData.vacancies) < 1) {
        newErrors.vacancies = 'At least 1 vacancy is required.';
      }

      if (
        (formData.workMode === 'ON_SITE' || formData.workMode === 'HYBRID') &&
        !formData.location?.trim()
      ) {
        newErrors.location = 'Location is required for On-Site or Hybrid jobs.';
      }

      if (isStaff && !isEdit && !formData.companyId) {
        newErrors.companyId = 'Please select a recruiting company profile.';
      }
    } else if (stepIdx === 1) {
      const minSal = formData.compensation.salaryMin !== '' && formData.compensation.salaryMin !== null ? Number(formData.compensation.salaryMin) : null;
      const maxSal = formData.compensation.salaryMax !== '' && formData.compensation.salaryMax !== null ? Number(formData.compensation.salaryMax) : null;

      if (minSal !== null && minSal < 0) {
        newErrors.compensation = 'Minimum salary must be nonnegative.';
      } else if (maxSal !== null && maxSal < 0) {
        newErrors.compensation = 'Maximum salary must be nonnegative.';
      } else if (minSal !== null && maxSal !== null && maxSal < minSal) {
        newErrors.compensation = 'Maximum salary cannot be less than minimum salary.';
      }
    } else if (stepIdx === 2) {
      if (formData.eligibilityMode === 'RESTRICTED') {
        if (!isAllDepartments && selectedDeptIds.length === 0) {
          newErrors.departments = 'Select at least one department or choose "Select All Departments".';
        }
        if (!isAllCourses && selectedCourseIds.length === 0) {
          newErrors.courses = 'Select at least one course or choose "Select All Courses".';
        }
      }
    } else if (stepIdx === 3) {
      if (!formData.deadline) {
        newErrors.deadline = 'Application deadline is required.';
      } else {
        const d = new Date(formData.deadline);
        if (isNaN(d.getTime())) {
          newErrors.deadline = 'Please enter a valid deadline.';
        } else if (targetStatus === 'OPEN' && d <= new Date()) {
          newErrors.deadline = 'Deadline must be in the future for an active job.';
        }
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextStep = () => {
    if (!validateStep(currentStepIndex)) return;
    if (currentStepIndex < STEPS.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  const handleStepClick = (idx) => {
    if (idx < currentStepIndex || validateStep(currentStepIndex)) {
      setCurrentStepIndex(idx);
    }
  };

  // Full validation before save
  const validateAll = (targetStatus = formData.status) => {
    for (let i = 0; i < STEPS.length; i++) {
      if (!validateStep(i, targetStatus)) {
        setCurrentStepIndex(i);
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (e, overrideStatus) => {
    if (e && e.preventDefault) e.preventDefault();
    const finalStatus = overrideStatus || (isEdit ? formData.status : 'OPEN');

    if (!validateAll(finalStatus)) return;

    try {
      setSaving(true);
      const crit = formData.eligibilityCriteria;
      const parseSkills = (str) =>
        str ? str.split(',').map((s) => s.trim()).filter(Boolean) : [];

      const payloadAllowedDeptIds =
        formData.eligibilityMode === 'ALL_STUDENTS' || isAllDepartments
          ? []
          : selectedDeptIds;

      const payloadAllowedCourseIds =
        formData.eligibilityMode === 'ALL_STUDENTS' || isAllCourses
          ? []
          : selectedCourseIds;

      const cleanedResponsibilities = (formData.responsibilities || [])
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter(Boolean);

      const parsedRequiredSkills = parseSkills(formData.requiredSkills || crit.requiredSkills);
      const parsedPreferredSkills = parseSkills(formData.preferredSkills || crit.preferredSkills);

      const cleanedSelectionProcess = (formData.selectionProcess || [])
        .map((s) => String(s || '').trim())
        .filter(Boolean);

      const existingStages = Array.isArray(formData.pipeline?.stages) ? formData.pipeline.stages : [];
      const inferMappedStatus = (stageName, idx, total) => {
        const lower = stageName.toLowerCase();
        if (lower.includes('interview')) return 'INTERVIEW';
        if (
          lower.includes('assessment') ||
          lower.includes('test') ||
          lower.includes('eval') ||
          lower.includes('coding') ||
          lower.includes('aptitude')
        ) {
          return 'ASSESSMENT';
        }
        if (lower.includes('shortlist')) return 'SHORTLISTED';
        if (lower.includes('select') || lower.includes('offer') || lower.includes('hire')) return 'SELECTED';
        if (idx === 0) return 'UNDER_REVIEW';
        if (idx === total - 1 && total >= 3) return 'INTERVIEW';
        return 'UNDER_REVIEW';
      };

      const builtPipelineStages = cleanedSelectionProcess.map((stageName, idx) => {
        const matched = existingStages.find(
          (st) => String(st.name || '').trim().toLowerCase() === stageName.toLowerCase()
        );
        const allowedMappedStatuses = ['UNDER_REVIEW', 'SHORTLISTED', 'ASSESSMENT', 'INTERVIEW', 'SELECTED'];
        return {
          stageId:
            matched?.stageId ||
            `stage_${idx + 1}_${stageName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'step'}`,
          name: stageName,
          mappedStatus:
            matched?.mappedStatus && allowedMappedStatuses.includes(matched.mappedStatus)
              ? matched.mappedStatus
              : inferMappedStatus(stageName, idx, cleanedSelectionProcess.length),
          order: idx + 1,
          description: matched?.description || '',
          isMandatory: matched?.isMandatory !== false
        };
      });

      const payload = {
        title: formData.title.trim(),
        category: formData.category?.trim() || undefined,
        jobType: formData.jobType,
        workMode: formData.workMode,
        location: formData.location?.trim() || undefined,
        vacancies: Number(formData.vacancies),
        description: formData.description.trim(),
        responsibilities: cleanedResponsibilities,
        compensation: {
          salaryMin: formData.compensation.salaryMin !== '' && formData.compensation.salaryMin !== null ? Number(formData.compensation.salaryMin) : undefined,
          salaryMax: formData.compensation.salaryMax !== '' && formData.compensation.salaryMax !== null ? Number(formData.compensation.salaryMax) : undefined,
          currency: formData.compensation.currency || 'INR',
          salaryFormat: formData.compensation.salaryFormat || 'PER_ANNUM',
          additionalPerks: formData.compensation.additionalPerks?.trim() || undefined
        },
        pipelineControl: formData.pipelineControl,
        companyCanModifyPipeline: Boolean(formData.companyCanModifyPipeline),
        ...(builtPipelineStages.length > 0
          ? {
              pipeline: {
                version: formData.pipeline?.version || 1,
                stages: builtPipelineStages
              }
            }
          : {}),
        pipelineChangeReason: formData.pipelineChangeReason?.trim() || undefined,
        selectionProcess: cleanedSelectionProcess,
        eligibilityMode: formData.eligibilityMode,
        eligibilityCriteria: {
          allowedDepartmentIds: payloadAllowedDeptIds,
          allowedCourseIds: payloadAllowedCourseIds,
          allowedPassingYears: [], // Open to all batches (recruiter filters on Applications)
          minCgpa: 0, // Open to all CGPAs (recruiter filters on Applications)
          maxActiveBacklogs: null,
          requiredSkills: parsedRequiredSkills,
          preferredSkills: parsedPreferredSkills,
          requiresNaandiTraining: true // University mandatory policy - fail-closed authoritative
        },
        deadline: new Date(formData.deadline).toISOString(),
        status: isEdit ? (formData.status || 'DRAFT') : finalStatus
      };

      if (isStaff && !isEdit && formData.companyId) {
        payload.companyId = formData.companyId;
      }

      await onSave(payload, isEdit ? job._id : null);
      onClose();
    } catch (err) {
      setErrors((prev) => ({
        ...prev,
        submit: err.message || 'Failed to save job posting. Please check all fields.'
      }));
    } finally {
      setSaving(false);
    }
  };

  // Safe Close confirmation if dirty
  const handleSafeClose = () => {
    const isDirty =
      Boolean(formData.title.trim()) ||
      Boolean(formData.description.trim()) ||
      formData.responsibilities.some((r) => r && r.trim());

    if (isDirty && !window.confirm('You have unsaved changes in this form. Are you sure you want to discard them and close?')) {
      return;
    }
    onClose();
  };

  if (!isOpen) return null;

  const cleanedRespCount = (formData.responsibilities || [])
    .map((r) => (typeof r === 'string' ? r.trim() : ''))
    .filter(Boolean).length;

  return (
    <Modal isOpen={isOpen} onClose={handleSafeClose} maxWidth="860px">
      <div className="job-modal-header" style={{ marginBottom: '14px' }}>
        <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--ink)' }}>
          {isEdit ? `Edit Job Posting: ${job?.jobId || ''}` : 'Create New Job Posting'}
        </h2>
      </div>

      {errors.submit && (
        <div className="notice error" style={{ marginBottom: '16px' }}>
          <AlertCircleIcon size={16} /> {errors.submit}
        </div>
      )}

      {/* 4-Step Wizard Stepper Bar */}
      <div className="job-wizard-stepper">
        {STEPS.map((step, idx) => {
          const isActive = currentStepIndex === idx;
          const isCompleted = currentStepIndex > idx;
          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                className={`job-wizard-step ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                onClick={() => handleStepClick(idx)}
              >
                <span className="job-wizard-step-num">
                  {isCompleted ? '✓' : step.num}
                </span>
                <span>{step.title}</span>
              </button>
              {idx < STEPS.length - 1 && <div className="job-wizard-step-divider" />}
            </React.Fragment>
          );
        })}
      </div>

      <form onSubmit={(e) => handleSubmit(e)}>
        {/* ========================================================
            STEP 1: JOB INFORMATION
            ======================================================== */}
        {currentStepIndex === 0 && (
          <div className="job-form-tab-pane">
            <div className="form-grid">
              {isStaff && !isEdit && (
                <div className="field">
                  <label>
                    Recruiting Company <span style={{ color: 'var(--red)' }}>*</span>
                  </label>
                  <select
                    value={formData.companyId}
                    onChange={(e) => handleChange('companyId', e.target.value)}
                  >
                    <option value="">Select Company Profile...</option>
                    {companies.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.companyName} ({c.companyId || 'ID Pending'})
                      </option>
                    ))}
                  </select>
                  {errors.companyId && <span className="field-error">{errors.companyId}</span>}
                </div>
              )}

              {/* Title & Category */}
              <div className="job-form-grid-2">
                <div className="field">
                  <label>
                    Job Title <span style={{ color: 'var(--red)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Graduate Software Engineer, Business Analyst"
                    value={formData.title}
                    onChange={(e) => handleChange('title', e.target.value)}
                  />
                  {errors.title && <span className="field-error">{errors.title}</span>}
                </div>

                <div className="field">
                  <label>
                    Job Category / Domain <span style={{ color: 'var(--red)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Software Engineering, Data & Analytics, Finance"
                    value={formData.category}
                    onChange={(e) => handleChange('category', e.target.value)}
                  />
                  {errors.category && <span className="field-error">{errors.category}</span>}
                </div>
              </div>

              {/* Job Type, Work Mode, Location & Vacancies */}
              <div className="job-form-grid-4">
                <div className="field">
                  <label>Job Type</label>
                  <select
                    value={formData.jobType}
                    onChange={(e) => handleChange('jobType', e.target.value)}
                  >
                    <option value="FULL_TIME">Full-Time</option>
                    <option value="INTERNSHIP">Internship</option>
                    <option value="PART_TIME">Part-Time</option>
                    <option value="CONTRACT">Contract</option>
                  </select>
                </div>

                <div className="field">
                  <label>Work Mode</label>
                  <select
                    value={formData.workMode}
                    onChange={(e) => handleChange('workMode', e.target.value)}
                  >
                    <option value="ON_SITE">On-Site</option>
                    <option value="HYBRID">Hybrid</option>
                    <option value="REMOTE">Remote</option>
                  </select>
                </div>

                <div className="field">
                  <label>
                    Location {formData.workMode !== 'REMOTE' && <span style={{ color: 'var(--red)' }}>*</span>}
                  </label>
                  <input
                    type="text"
                    placeholder={formData.workMode === 'REMOTE' ? 'Remote / Anywhere' : 'e.g. Surat, Mumbai'}
                    value={formData.location}
                    onChange={(e) => handleChange('location', e.target.value)}
                  />
                  {errors.location && <span className="field-error">{errors.location}</span>}
                </div>

                <div className="field">
                  <label>
                    Vacancies <span style={{ color: 'var(--red)' }}>*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formData.vacancies}
                    onChange={(e) => handleChange('vacancies', e.target.value)}
                  />
                  {errors.vacancies && <span className="field-error">{errors.vacancies}</span>}
                </div>
              </div>

              {/* Separate Job Description */}
              <div className="field">
                <label>
                  Job Description & Role Overview <span style={{ color: 'var(--red)' }}>*</span>
                </label>
                <textarea
                  rows="4"
                  placeholder="Provide an overview of the role, team context, and candidate expectations..."
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                />
                {errors.description && <span className="field-error">{errors.description}</span>}
              </div>

              {/* Separate Job Responsibilities - Repeatable List */}
              <div className="field">
                <label>
                  Job Responsibilities & Deliverables <span style={{ color: 'var(--red)' }}>*</span>
                </label>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: '8px' }}>
                  Specify individual day-to-day duties, project deliverables, and team expectations.
                </div>

                <div className="job-resp-builder">
                  {formData.responsibilities.map((resp, index) => (
                    <div key={index} className="job-resp-row">
                      <span className="job-resp-index">
                        {index + 1}.
                      </span>
                      <input
                        type="text"
                        placeholder={`e.g. ${index === 0 ? 'Develop full-stack web applications using Node.js & React' : index === 1 ? 'Collaborate with cross-functional teams to deliver scalable features' : 'Write comprehensive unit tests and automated regression suites'}`}
                        value={resp}
                        onChange={(e) => handleResponsibilityChange(index, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddResponsibility();
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="job-resp-remove-btn"
                        onClick={() => handleRemoveResponsibility(index)}
                        disabled={formData.responsibilities.length <= 1}
                        title="Remove responsibility"
                        aria-label="Remove responsibility"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))}

                  {/* Add Responsibility Button Below - To-Do List Style */}
                  <button
                    type="button"
                    className="job-resp-add-row-btn"
                    onClick={handleAddResponsibility}
                  >
                    <span className="job-resp-add-icon-circle">
                      <PlusIcon size={13} />
                    </span>
                    <span>Add responsibility</span>
                  </button>
                </div>
                {errors.responsibilities && (
                  <span className="field-error" style={{ marginTop: '6px', display: 'block' }}>
                    {errors.responsibilities}
                  </span>
                )}
              </div>

              {/* Candidate Skills & Competencies */}
              <div className="job-form-grid-2">
                <div className="field">
                  <label>Required Skills</label>
                  <input
                    type="text"
                    placeholder="e.g. JavaScript, React, SQL (comma-separated)"
                    value={formData.requiredSkills || ''}
                    onChange={(e) => handleChange('requiredSkills', e.target.value)}
                  />
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: '4px' }}>
                    Core competencies and tools required for this position.
                  </div>
                </div>

                <div className="field">
                  <label>Preferred Skills</label>
                  <input
                    type="text"
                    placeholder="e.g. TypeScript, Docker, Cloud (comma-separated)"
                    value={formData.preferredSkills || ''}
                    onChange={(e) => handleChange('preferredSkills', e.target.value)}
                  />
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: '4px' }}>
                    Secondary qualifications or tools that provide an advantage.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            STEP 2: COMPENSATION & BENEFITS
            ======================================================== */}
        {currentStepIndex === 1 && (
          <div className="job-form-tab-pane">
            <div className="form-grid">
              <div className="job-form-grid-4">
                <div className="field">
                  <label>Minimum Pay / Salary</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 500000"
                    value={formData.compensation.salaryMin}
                    onChange={(e) => handleCompensationChange('salaryMin', e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>Maximum Pay / Salary</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 800000"
                    value={formData.compensation.salaryMax}
                    onChange={(e) => handleCompensationChange('salaryMax', e.target.value)}
                  />
                </div>

                <div className="field">
                  <label>Pay Period</label>
                  <select
                    value={formData.compensation.salaryFormat}
                    onChange={(e) => handleCompensationChange('salaryFormat', e.target.value)}
                  >
                    <option value="PER_ANNUM">Per Annum (LPA)</option>
                    <option value="PER_MONTH">Per Month</option>
                    <option value="STIPEND">Stipend</option>
                  </select>
                </div>

                <div className="field">
                  <label>Currency</label>
                  <input
                    type="text"
                    value={formData.compensation.currency}
                    onChange={(e) => handleCompensationChange('currency', e.target.value)}
                  />
                </div>
              </div>

              {errors.compensation && (
                <span className="field-error" style={{ display: 'block' }}>
                  {errors.compensation}
                </span>
              )}

              <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: '-6px', marginBottom: '8px' }}>
                Note: Leave salary fields blank if compensation is undisclosed or will be determined upon interview.
              </div>

              <div className="field">
                <label>Additional Perks & Benefits</label>
                <textarea
                  rows="3"
                  placeholder="e.g. Health insurance, performance bonus, PF, free meals, transport assistance..."
                  value={formData.compensation.additionalPerks}
                  onChange={(e) => handleCompensationChange('additionalPerks', e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            STEP 3: STUDENT ELIGIBILITY
            ======================================================== */}
        {currentStepIndex === 2 && (
          <div className="job-form-tab-pane">
            {lookupError && (
              <div className="notice error" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                <span>{lookupError}</span>
                <button
                  type="button"
                  className="secondary"
                  onClick={loadLookups}
                  style={{ height: '28px', padding: '0 10px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <RefreshCwIcon size={12} /> Retry
                </button>
              </div>
            )}

            {/* 1. Student Eligibility Scope — 50/50 Equal-Width Segmented Selector */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, color: 'var(--navy)', marginBottom: '8px' }}>
                Student Eligibility Scope <span style={{ color: 'var(--red)' }}>*</span>
              </label>

              <div className="eligibility-scope-segmented" role="tablist" aria-label="Student Eligibility Scope">
                <button
                  type="button"
                  role="tab"
                  id="tab-eligibility-all"
                  aria-selected={formData.eligibilityMode === 'ALL_STUDENTS'}
                  className={`eligibility-scope-tab ${formData.eligibilityMode === 'ALL_STUDENTS' ? 'active' : ''}`}
                  onClick={() => handleChange('eligibilityMode', 'ALL_STUDENTS')}
                >
                  {formData.eligibilityMode === 'ALL_STUDENTS' && <CheckIcon size={16} color="var(--teal)" />}
                  <span>Open to All Students</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  id="tab-eligibility-restricted"
                  aria-selected={formData.eligibilityMode === 'RESTRICTED'}
                  className={`eligibility-scope-tab ${formData.eligibilityMode === 'RESTRICTED' ? 'active' : ''}`}
                  onClick={() => handleChange('eligibilityMode', 'RESTRICTED')}
                >
                  {formData.eligibilityMode === 'RESTRICTED' && <CheckIcon size={16} color="var(--teal)" />}
                  <span>Restricted Criteria</span>
                </button>
              </div>

              {/* Short Explanation Banner */}
              <div className={`eligibility-scope-banner ${formData.eligibilityMode === 'ALL_STUDENTS' ? 'all-students' : 'restricted'}`}>
                {formData.eligibilityMode === 'ALL_STUDENTS' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckIcon size={16} color="var(--teal)" />
                    <span>
                      <strong>Institution-Wide Drive:</strong> All registered students across all academic departments and courses are eligible to apply without discipline restrictions.
                    </span>
                  </div>
                ) : (
                  <div>
                    <strong>Restricted Discipline Drive:</strong> Candidates must belong to the explicitly selected academic departments and courses configured below.
                  </div>
                )}
              </div>
            </div>

            {/* Display department, course, and passing-year restrictions ONLY when "Restricted Criteria" is selected */}
            {formData.eligibilityMode === 'RESTRICTED' && (
              <>
                {/* Department Checklist Card */}
                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    marginBottom: '16px',
                    background: '#ffffff'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem', color: 'var(--navy)', margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={isAllDepartments}
                        onChange={(e) => handleToggleAllDepartments(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: 'var(--teal)', cursor: 'pointer' }}
                      />
                      <span>Select All Departments</span>
                    </label>

                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)', fontWeight: 600 }}>
                      {isAllDepartments ? 'All departments eligible' : `${selectedDeptIds.length} of ${departments.length} departments selected`}
                    </span>
                  </div>

                  {/* Search Departments */}
                  <div className="dept-search-bar" style={{ marginBottom: '10px' }}>
                    <SearchIcon size={14} className="search-icon" />
                    <input
                      type="text"
                      placeholder="Search departments..."
                      value={deptSearch}
                      onChange={(e) => setDeptSearch(e.target.value)}
                    />
                    {deptSearch && (
                      <button
                        type="button"
                        onClick={() => setDeptSearch('')}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--muted)'
                        }}
                      >
                        <XIcon size={12} />
                      </button>
                    )}
                  </div>

                  {errors.departments && <div className="field-error" style={{ marginBottom: '8px' }}>{errors.departments}</div>}

                  {/* Departments Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                      gap: '8px',
                      maxHeight: '180px',
                      overflowY: 'auto',
                      paddingRight: '4px'
                    }}
                  >
                    {loadingLookups ? (
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>Loading departments...</span>
                    ) : filteredDepartments.length === 0 ? (
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)', fontStyle: 'italic' }}>
                        No departments found.
                      </span>
                    ) : (
                      filteredDepartments.map((dept) => {
                        const isChecked = isAllDepartments || selectedDeptIds.includes(String(dept._id));
                        return (
                          <label
                            key={dept._id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              fontSize: '0.84rem',
                              color: 'var(--ink)',
                              padding: '6px 8px',
                              borderRadius: '6px',
                              background: isChecked ? '#f1f5f9' : 'transparent',
                              margin: 0
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleToggleDepartment(dept._id, e.target.checked)}
                              style={{ width: '15px', height: '15px', accentColor: 'var(--teal)', cursor: 'pointer' }}
                            />
                            <span style={{ fontWeight: 600 }}>{dept.code}</span>
                            <span style={{ fontSize: '0.78rem', color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {dept.name}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Course Checklist Card (Filtered by selected departments) */}
                <div
                  style={{
                    border: '1px solid var(--line)',
                    borderRadius: '10px',
                    padding: '14px 16px',
                    marginBottom: '16px',
                    background: '#ffffff'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem', color: 'var(--navy)', margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={isAllCourses}
                        onChange={(e) => handleToggleAllCourses(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: 'var(--teal)', cursor: 'pointer' }}
                      />
                      <span>Select All Courses</span>
                    </label>

                    {/* Degree Level Filter Chips */}
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className={`level-pill ${selectedDegreeLevel === 'ALL' ? 'active' : ''}`}
                        onClick={() => handleSelectDegreeLevel('ALL')}
                      >
                        All
                      </button>
                      <button
                        type="button"
                        className={`level-pill ${selectedDegreeLevel === 'UG' ? 'active' : ''}`}
                        onClick={() => handleSelectDegreeLevel('UG')}
                      >
                        UG
                      </button>
                      <button
                        type="button"
                        className={`level-pill ${selectedDegreeLevel === 'PG' ? 'active' : ''}`}
                        onClick={() => handleSelectDegreeLevel('PG')}
                      >
                        PG
                      </button>
                    </div>
                  </div>

                  {/* Course Search Bar */}
                  <div className="dept-search-bar" style={{ marginBottom: '10px' }}>
                    <SearchIcon size={14} className="search-icon" />
                    <input
                      type="text"
                      placeholder="Search courses in selected departments..."
                      value={courseSearch}
                      onChange={(e) => setCourseSearch(e.target.value)}
                    />
                    {courseSearch && (
                      <button
                        type="button"
                        onClick={() => setCourseSearch('')}
                        style={{
                          position: 'absolute',
                          right: '10px',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          color: 'var(--muted)'
                        }}
                      >
                        <XIcon size={12} />
                      </button>
                    )}
                  </div>

                  {errors.courses && <div className="field-error" style={{ marginBottom: '8px' }}>{errors.courses}</div>}

                  {/* Courses Grid */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                      gap: '8px',
                      maxHeight: '190px',
                      overflowY: 'auto',
                      paddingRight: '4px'
                    }}
                  >
                    {availableCourses.length === 0 ? (
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)', fontStyle: 'italic', gridColumn: '1 / -1' }}>
                        No courses available. Please select one or more departments above.
                      </span>
                    ) : filteredCourses.length === 0 ? (
                      <span style={{ fontSize: '0.84rem', color: 'var(--muted)', fontStyle: 'italic', gridColumn: '1 / -1' }}>
                        No courses found matching "{courseSearch}".
                      </span>
                    ) : (
                      filteredCourses.map((c) => {
                        const isChecked = isAllCourses || selectedCourseIds.includes(String(c._id));
                        const isUG = isUndergradCourse(c);
                        const isPG = isPostgradCourse(c);

                        return (
                          <label
                            key={c._id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              fontSize: '0.82rem',
                              color: 'var(--ink)',
                              padding: '5px 8px',
                              borderRadius: '6px',
                              background: isChecked ? '#f1f5f9' : 'transparent',
                              margin: 0
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => handleToggleCourse(c._id, e.target.checked)}
                              style={{ width: '15px', height: '15px', accentColor: 'var(--teal)', cursor: 'pointer', flexShrink: 0 }}
                            />
                            <span style={{ fontWeight: 600 }}>{c.code}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {c.name}
                            </span>
                            {isUG && <span className="course-level-badge ug">UG</span>}
                            {isPG && <span className="course-level-badge pg">PG</span>}
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ========================================================
            STEP 4: HIRING PROCESS & PUBLISHING + REVIEW
            ======================================================== */}
        {currentStepIndex === 3 && (
          <div className="job-form-tab-pane">
            <div className="form-grid">
              {/* Selection Stages Builder */}
              <div className="field" style={{ marginBottom: '14px' }}>
                <label>Recruitment Selection Stages</label>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                  <input
                    type="text"
                    placeholder="e.g. Online Assessment, Technical Interview, HR Round"
                    value={newSelectionStep}
                    onChange={(e) => setNewSelectionStep(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSelectionStep();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="secondary"
                    onClick={handleAddSelectionStep}
                    style={{ flexShrink: 0 }}
                  >
                    <PlusIcon size={14} /> Add Stage
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {formData.selectionProcess.map((step, idx) => (
                    <span
                      key={idx}
                      className="badge neutral"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 10px',
                        fontSize: '0.82rem'
                      }}
                    >
                      <b>{idx + 1}.</b> {step}
                      <button
                        type="button"
                        onClick={() => handleRemoveSelectionStep(idx)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: 'var(--red)',
                          display: 'grid',
                          placeItems: 'center'
                        }}
                        title="Remove stage"
                      >
                        <XIcon size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Deadline */}
              <div className="field">
                <label>
                  Application Deadline <span style={{ color: 'var(--red)' }}>*</span>
                </label>
                <input
                  type="datetime-local"
                  value={formData.deadline}
                  onChange={(e) => handleChange('deadline', e.target.value)}
                />
                {errors.deadline && <span className="field-error">{errors.deadline}</span>}
              </div>

              {/* Step 4 Review & Confirmation Card */}
              <div className="job-review-card">
                <h4>
                  <CheckIcon size={16} color="var(--teal)" /> Review Summary
                </h4>
                <div className="job-review-grid">
                  <div className="job-review-item">
                    <label>Job Title & Category</label>
                    <span>
                      {formData.title || 'Untitled'} &bull; {formData.category} ({getJobTypeLabel(formData.jobType)})
                    </span>
                  </div>

                  <div className="job-review-item">
                    <label>Work Mode & Location</label>
                    <span>
                      {getWorkModeLabel(formData.workMode)} {formData.location ? `(${formData.location})` : ''}
                    </span>
                  </div>

                  <div className="job-review-item">
                    <label>Vacancies & Compensation</label>
                    <span>
                      {formData.vacancies} open &bull;{' '}
                      {formData.compensation.salaryMin || formData.compensation.salaryMax
                        ? `${formData.compensation.currency} ${formData.compensation.salaryMin || 0} - ${formData.compensation.salaryMax || 0} (${formData.compensation.salaryFormat})`
                        : 'Undisclosed / Negotiable'}
                    </span>
                  </div>

                  <div className="job-review-item">
                    <label>Responsibilities Defined</label>
                    <span>
                      {cleanedRespCount} responsibility item{cleanedRespCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="job-review-item">
                    <label>Target Eligibility</label>
                    <span>
                      {formData.eligibilityMode === 'ALL_STUDENTS'
                        ? 'Open to All Students (Institution-Wide)'
                        : `${isAllDepartments ? 'All Departments' : `${selectedDeptIds.length} Depts`} • ${isAllCourses ? 'All Courses' : `${selectedCourseIds.length} Courses`}`}
                    </span>
                  </div>

                  <div className="job-review-item">
                    <label>Selection Process</label>
                    <span>{formData.selectionProcess.length} stage(s) defined</span>
                  </div>

                  <div className="job-review-item">
                    <label>Application Deadline</label>
                    <span>{formData.deadline ? formatDate(formData.deadline) : 'Not specified'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal Actions Footer with Wizard Navigation */}
        <div
          className="modal-actions"
          style={{
            marginTop: '22px',
            paddingTop: '16px',
            borderTop: '1px solid var(--line)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div>
            {currentStepIndex > 0 && (
              <button
                type="button"
                className="secondary"
                onClick={handlePrevStep}
              >
                ← Back
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="button" className="ghost" onClick={handleSafeClose} disabled={saving}>
              Cancel
            </button>

            {currentStepIndex < STEPS.length - 1 ? (
              <button
                type="button"
                className="primary"
                onClick={handleNextStep}
              >
                Next Step →
              </button>
            ) : isEdit ? (
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving Job Posting…' : 'Save Changes'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="secondary"
                  onClick={(e) => handleSubmit(e, 'DRAFT')}
                  disabled={saving}
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={(e) => handleSubmit(e, 'OPEN')}
                  disabled={saving}
                >
                  {saving ? 'Publishing…' : 'Publish Job Posting'}
                </button>
              </>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
