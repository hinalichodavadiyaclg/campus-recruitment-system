# Campus Recruitment System — Database Collections Documentation

This document provides a comprehensive data dictionary for all MongoDB database collections in the **VVWU Campus Recruitment System**. Each collection is detailed using the standard database documentation schema format with columns: **Field Name**, **Data Type**, **Key Type**, **Constraint**, and **Description**.

---

## Table of Contents
1. [Users Collection (`users`)](#1-users-collection-users)
2. [User Sessions Collection (`user_sessions`)](#2-user-sessions-collection-user_sessions)
3. [Roles Collection (`roles`)](#3-roles-collection-roles)
4. [Permissions Collection (`permissions`)](#4-permissions-collection-permissions)
5. [Departments Collection (`departments`)](#5-departments-collection-departments)
6. [Courses Collection (`courses`)](#6-courses-collection-courses)
7. [Students Collection (`students`)](#7-students-collection-students)
8. [Companies Collection (`companies`)](#8-companies-collection-companies)
9. [Placement Officers Collection (`placement_officers`)](#9-placement-officers-collection-placement_officers)
10. [Jobs Collection (`jobs`)](#10-jobs-collection-jobs)
11. [Applications Collection (`applications`)](#11-applications-collection-applications)
12. [Student Resumes Collection (`student_resumes`)](#12-student-resumes-collection-student_resumes)
13. [Resume Analyses Collection (`resume_analyses`)](#13-resume-analyses-collection-resume_analyses)
14. [Resume Improvements Collection (`resume_improvements`)](#14-resume-improvements-collection-resume_improvements)
15. [Workshops Collection (`workshops`)](#15-workshops-collection-workshops)
16. [Workshop Registrations Collection (`workshop_registrations`)](#16-workshop-registrations-collection-workshop_registrations)
17. [Workshop Attendances Collection (`workshop_attendance`)](#17-workshop-attendances-collection-workshop_attendance)
18. [Workshop Certificate Templates Collection (`workshop_certificate_templates`)](#18-workshop-certificate-templates-collection-workshop_certificate_templates)
19. [Workshop Certificates Collection (`workshop_certificates`)](#19-workshop-certificates-collection-workshop_certificates)
20. [Workshop Audit Logs Collection (`workshop_audit_logs`)](#20-workshop-audit-logs-collection-workshop_audit_logs)
21. [Notifications Collection (`notifications`)](#21-notifications-collection-notifications)
22. [System Sequences Collection (`system_sequences`)](#22-system-sequences-collection-system_sequences)

---

## 1. Users Collection (`users`)
**Purpose:** Stores user authentication credentials, account security state, and RBAC assignment.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the user account |
| `universityId` | String | Unique | Null (Sparse) | Unique university identifier; required if userType is STUDENT |
| `employeeId` | String | Unique | Null (Sparse) | Unique employee identifier; required if userType is PLACEMENT |
| `companyId` | ObjectId | Reference | Null (Sparse) | References the Company collection; required if userType is COMPANY |
| `email` | String | Unique | Not Null | Unique login email address (case-insensitive) |
| `passwordHash` | String | — | Not Null | Salted bcrypt password hash (hidden by default) |
| `userType` | String | — | Not Null | User domain category: STUDENT, COMPANY, or PLACEMENT |
| `roleId` | String | Reference | Not Null | References the Role collection (e.g., ROLE_STUDENT, ROLE_COMPANY_RECRUITER) |
| `accountStatus` | String | — | Not Null | Account status: ACTIVE, INACTIVE, or LOCKED (Default: ACTIVE) |
| `lastLoginAt` | Date | — | Null | Timestamp of the most recent successful login |
| `failedLoginAttempts` | Number | — | Not Null | Number of consecutive failed login attempts (Default: 0) |
| `lockedUntil` | Date | — | Null | Lockout expiration timestamp if account is temporarily locked |
| `createdAt` | Date | — | Not Null | Timestamp when user record was created |
| `updatedAt` | Date | — | Not Null | Timestamp when user record was last updated |

---

## 2. User Sessions Collection (`user_sessions`)
**Purpose:** Tracks active authenticated client sessions and token digests for stateful session validation and revocation.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the session |
| `userId` | ObjectId | Reference | Not Null | References the authenticated User |
| `sessionTokenHash` | String | Unique | Not Null | SHA-256 digest of the server-issued session token (64 hex chars) |
| `loginAt` | Date | — | Not Null | Timestamp when the user logged in |
| `lastActivityAt` | Date | — | Not Null | Timestamp of the last verified client request |
| `expiresAt` | Date | Index | Not Null | Session expiration timestamp (TTL index enables auto-deletion) |
| `logoutAt` | Date | — | Null | Timestamp when session was terminated |
| `ipAddress` | String | — | Null | Client IP address recorded at login |
| `userAgent` | String | — | Null | Client browser/device user-agent string |
| `isActive` | Boolean | — | Not Null | Indicates whether the session is currently valid (Default: true) |

---

## 3. Roles Collection (`roles`)
**Purpose:** Defines Role-Based Access Control (RBAC) roles and links them to granted permissions.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | String | Primary Key | Not Null | Unique role identifier (e.g., ROLE_SUPER_ADMIN, ROLE_STUDENT) |
| `name` | String | Unique | Not Null | Human-readable role title (e.g., Super Administrator) |
| `description` | String | — | Not Null | Description of the role and its organizational scope |
| `permissionIds` | Array [String] | Reference | Not Null | Array of permission IDs granted to this role |
| `isActive` | Boolean | — | Not Null | Operational status of the role (Default: true) |
| `createdAt` | Date | — | Not Null | Timestamp when role was created |
| `updatedAt` | Date | — | Not Null | Timestamp when role was last modified |

---

## 4. Permissions Collection (`permissions`)
**Purpose:** Stores atomic system permissions categorized by functional modules and actions.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | String | Primary Key | Not Null | Unique permission identifier (e.g., USER_CREATE, JOB_MANAGE) |
| `name` | String | Unique | Not Null | Descriptive title of the permission |
| `module` | String | Index | Not Null | Module group: User Management, Job Management, Workshops, etc. |
| `action` | String | — | Not Null | Action type: CREATE, READ, UPDATE, DELETE, or MANAGE |
| `description` | String | — | Not Null | Explanation of the access privileges granted |
| `isActive` | Boolean | — | Not Null | Operational status of the permission (Default: true) |
| `createdAt` | Date | — | Not Null | Timestamp when permission was registered |
| `updatedAt` | Date | — | Not Null | Timestamp when permission was last updated |

---

## 5. Departments Collection (`departments`)
**Purpose:** Manages university academic departments and faculties.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the department |
| `name` | String | Index | Not Null | Full academic department name (e.g., Computer Science) |
| `code` | String | Unique | Not Null | Department short code in uppercase (e.g., DCS, DBM) |
| `description` | String | — | Null (Default: '') | Overview of the department and faculty |
| `isActive` | Boolean | Index | Not Null | Indicates whether the department is active (Default: true) |
| `createdAt` | Date | — | Not Null | Timestamp when department was created |
| `updatedAt` | Date | — | Not Null | Timestamp when department was last updated |

---

## 6. Courses Collection (`courses`)
**Purpose:** Manages degree programs and academic courses associated with departments.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the course |
| `name` | String | — | Not Null | Full name of the degree course (e.g., Master of Computer Applications) |
| `code` | String | Unique | Not Null | Unique course code in uppercase (e.g., MCA, BCA) |
| `departmentId` | ObjectId | Reference | Not Null | References the parent Department |
| `level` | String | Index | Not Null | Degree level: UNDERGRADUATE, POSTGRADUATE, DIPLOMA, CERTIFICATE, DOCTORAL |
| `durationYears` | Number | — | Null | Standard course duration in years (Min: 0.5, Max: 10) |
| `description` | String | — | Null (Default: '') | Course syllabus overview and academic description |
| `isActive` | Boolean | — | Not Null | Indicates whether the course is currently active (Default: true) |
| `createdAt` | Date | — | Not Null | Timestamp when course was created |
| `updatedAt` | Date | — | Not Null | Timestamp when course was last updated |

---

## 7. Students Collection (`students`)
**Purpose:** Contains comprehensive student profile data, academic metrics, portfolio items, and skills.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the student |
| `universityId` | String | Unique | Not Null | Unique university enrollment or roll number (e.g., U2023CS001) |
| `firstName` | String | — | Not Null | Student's first name |
| `lastName` | String | — | Not Null | Student's last name |
| `email` | String | Unique | Not Null | Student institutional email address |
| `mobileNumber` | String | — | Not Null | Contact phone number |
| `address` | String | — | Null | Residential or mailing address |
| `branch` | String | Index | Not Null | Branch/specialization name |
| `department` | String | — | Not Null | Department name string |
| `departmentId` | ObjectId | Reference | Null | References the Department collection |
| `courseId` | ObjectId | Reference | Null | References the Course collection |
| `semester` | Number | — | Not Null | Current semester number (Range: 1–12) |
| `cgpa` | Number | — | Not Null | Cumulative Grade Point Average (Range: 0–10) |
| `backlogs` | Number | — | Not Null | Number of currently active backlogs (Default: 0) |
| `passingYear` | Number | Index | Null | Projected or graduated passing year (Range: 1990–2100) |
| `userId` | ObjectId | Reference | Null | References the linked User authentication record |
| `profilePhoto` | String | — | Null | Relative URL to uploaded profile photo |
| `headline` | String | — | Null | Professional headline or tagline |
| `bio` | String | — | Null | Brief professional summary or introduction |
| `careerObjective` | String | — | Null | Career aspirations and objectives |
| `skills` | Array [String] | — | Null | Array of student technical and soft skills |
| `githubUrl` | String | — | Null | URL to GitHub profile |
| `linkedinUrl` | String | — | Null | URL to LinkedIn profile |
| `portfolioUrl` | String | — | Null | URL to personal portfolio website |
| `isPublicProfile` | Boolean | Index | Not Null | Determines whether public shareable profile is enabled (Default: true) |
| `resume` | Object | — | Null | Active resume snapshot (url, fileName, fileSize, uploadedAt) |
| `certificates` | Array [Object] | — | Null | Earned certificates (name, issuingOrganization, issueDate, fileUrl, isNaandiTraining) |
| `projects` | Array [Object] | — | Null | Academic/personal projects (title, description, technologies, projectUrl, githubUrl) |
| `internships` | Array [Object] | — | Null | Practical internship experiences (organization, role, description, dates, documentUrl) |
| `achievements` | Array [Object] | — | Null | Extracurricular honors and achievements (title, description, date, documentUrl) |
| `createdAt` | Date | — | Not Null | Timestamp when student profile was created |
| `updatedAt` | Date | — | Not Null | Timestamp when student profile was last updated |

---

## 8. Companies Collection (`companies`)
**Purpose:** Stores corporate profiles, industry sectors, recruiter contacts, and organization details.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the company |
| `companyId` | String | Unique | Null (Sparse) | Human-readable company identifier (e.g., COMP-2026-001) |
| `companyName` | String | Unique | Not Null | Official registered company name |
| `industryType` | String | Index | Not Null | Industry sector (e.g., Information Technology, Finance) |
| `description` | String | — | Null | Corporate profile and domain overview |
| `website` | String | — | Null | Company website URL |
| `yearEstablished` | Number | — | Not Null | Founding year (Range: 1800–2100) |
| `hrRecruiterName` | String | — | Not Null | Name of the primary HR / campus recruitment contact |
| `designation` | String | — | Null | Designation of the HR contact (e.g., HR Lead) |
| `email` | String | Unique | Not Null | Official company contact email address |
| `mobileNumber` | String | — | Null | Contact telephone or mobile number |
| `officeAddress` | String | — | Null | Corporate headquarters or branch address |
| `primaryRecruiterId` | ObjectId | Reference | Null (Sparse) | References the primary recruiter User account |
| `userId` | ObjectId | Reference | Null | References the linked User authentication record |
| `createdAt` | Date | — | Not Null | Timestamp when company profile was created |
| `updatedAt` | Date | — | Not Null | Timestamp when company profile was last updated |

---

## 9. Placement Officers Collection (`placement_officers`)
**Purpose:** Manages Placement Cell staff members, designated roles (Head or Coordinator), and departmental assignments.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the placement officer |
| `employeeId` | String | Unique | Not Null | Official university employee ID (e.g., EMP001) |
| `firstName` | String | — | Not Null | Officer's first name |
| `lastName` | String | — | Not Null | Officer's last name |
| `email` | String | Unique | Not Null | Institutional email address |
| `mobileNumber` | String | — | Null | Contact mobile number |
| `designation` | String | — | Not Null | Academic designation (e.g., Assistant Professor) |
| `departmentId` | ObjectId | Reference | Null | References the assigned Department (for coordinators) |
| `department` | String | — | Null | Department name string |
| `role` | String | — | Null | Assigned role: ROLE_PLACEMENT_HEAD or ROLE_PLACEMENT_COORDINATOR |
| `userId` | ObjectId | Reference | Null | References the linked User authentication record |
| `createdAt` | Date | — | Not Null | Timestamp when officer record was created |
| `updatedAt` | Date | — | Not Null | Timestamp when officer record was last updated |

---

## 10. Jobs Collection (`jobs`)
**Purpose:** Stores job postings published by recruiting companies, compensation structures, and eligibility criteria.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique internal database identifier |
| `jobId` | String | Unique | Not Null | Business job code in uppercase (e.g., JOB-2026-001) |
| `companyId` | ObjectId | Reference | Not Null | References the posting Company |
| `title` | String | Index (Text) | Not Null | Job designation title (Length: 2–150 chars) |
| `description` | String | Index (Text) | Not Null | Full job overview and specifications |
| `responsibilities` | Mixed | — | Null (Default: []) | Key duties and day-to-day responsibilities |
| `jobType` | String | — | Not Null | Job type: FULL_TIME, PART_TIME, INTERNSHIP, or CONTRACT |
| `category` | String | Index (Text) | Null | Job category/functional domain (e.g., Software Engineering) |
| `workMode` | String | — | Not Null | Work mode: ON_SITE, REMOTE, or HYBRID |
| `location` | String | — | Null | Job city or office location |
| `vacancies` | Number | — | Not Null | Number of open positions (Min: 1) |
| `compensation` | Object | — | Null | Salary details (salaryMin, salaryMax, currency, salaryFormat, additionalPerks) |
| `selectionProcess` | Array [String] | — | Null | Interview rounds (e.g., Aptitude Test, Technical Round, HR Interview) |
| `eligibilityMode` | String | — | Not Null | Targeting rule: ALL_STUDENTS or RESTRICTED (Default: RESTRICTED) |
| `eligibilityCriteria` | Object | — | Not Null | Eligibility requirements (allowedDepartmentIds, allowedCourseIds, allowedPassingYears, minCgpa, maxActiveBacklogs, requiredSkills, requiresNaandiTraining) |
| `status` | String | Index | Not Null | Lifecycle status: DRAFT, OPEN, PAUSED, or CLOSED (Default: DRAFT) |
| `deadline` | Date | Index | Not Null | Application submission deadline date and time |
| `publishedAt` | Date | — | Null | Timestamp when the job posting was opened |
| `closedAt` | Date | — | Null | Timestamp when the job posting was closed |
| `isSuspended` | Boolean | Index | Not Null | Suspension flag by Placement Cell (Default: false) |
| `suspensionReason` | String | — | Null | Reason entered when posting was suspended |
| `suspendedBy` | ObjectId | Reference | Null | References the Placement Officer User who suspended the job |
| `suspendedAt` | Date | — | Null | Timestamp when the job was suspended |
| `recruitmentRound` | Number | — | Not Null | Current active recruitment round number (Default: 1) |
| `createdBy` | ObjectId | Reference | Not Null | References the Recruiter User who authored the posting |
| `history` | Array [Object] | — | Null | Audit history array of job modifications and status transitions |
| `createdAt` | Date | — | Not Null | Timestamp when job record was created |
| `updatedAt` | Date | — | Not Null | Timestamp when job record was last updated |

---

## 11. Applications Collection (`applications`)
**Purpose:** Tracks student job applications, selection workflows, attempt counts, and immutable snapshots.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the application |
| `applicationId` | String | Unique | Not Null | Business application identifier (e.g., APP-2026-0001) |
| `jobId` | ObjectId | Reference | Not Null | References the target Job |
| `studentId` | ObjectId | Reference | Not Null | References the applying Student |
| `companyId` | ObjectId | Reference | Not Null | References the hiring Company |
| `recruitmentRound` | Number | — | Not Null | Recruitment round under which application was made (Default: 1) |
| `attemptNumber` | Number | — | Not Null | Sequential attempt number for the job (Min: 1, Max: 3) |
| `status` | String | Index | Not Null | Status: APPLIED, UNDER_REVIEW, SHORTLISTED, ASSESSMENT, INTERVIEW, SELECTED, REJECTED, WITHDRAWN |
| `jobSnapshot` | Object | — | Not Null | Immutable snapshot of job attributes at time of application |
| `resumeSnapshot` | Object | — | Not Null | Immutable snapshot of student's resume submitted with application |
| `eligibilitySnapshot`| Object | — | Not Null | Automated evaluation result snapshot showing rule verification |
| `statusHistory` | Array [Object] | — | Null | Chronological list of status changes with timestamps and notes |
| `createdAt` | Date | Index | Not Null | Timestamp when application was submitted |
| `updatedAt` | Date | — | Not Null | Timestamp when application was last modified |

---

## 12. Student Resumes Collection (`student_resumes`)
**Purpose:** Manages student resume documents, version history, active status, and extracted text/skills.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the resume record |
| `studentId` | ObjectId | Reference | Not Null | References the Student owner |
| `userId` | ObjectId | Reference | Not Null | References the User owner |
| `fileName` | String | — | Not Null | Uploaded filename (e.g., Resume_Pooja.pdf) |
| `fileUrl` | String | — | Not Null | Relative storage path of uploaded PDF/DOCX |
| `fileType` | String | — | Not Null | Document MIME or extension type (e.g., PDF, DOCX) |
| `fileSize` | Number | — | Not Null | File size in bytes |
| `versionNumber` | Number | Index | Not Null | Incremental version number (Default: 1) |
| `isActive` | Boolean | Index | Not Null | Indicates if this version is the currently active resume (Default: true) |
| `isAiImproved` | Boolean | — | Not Null | True if resume was generated through AI Resume Improvement (Default: false) |
| `improvementId` | ObjectId | Reference | Null | References the generating ResumeImprovement record |
| `docxUrl` | String | — | Null | Relative path to companion DOCX file if generated |
| `extractedText` | String | — | Null (Default: '') | Raw text extracted via pdf-parse or mammoth |
| `extractedData` | Object | — | Null | Structured sections extracted (contact, skills, education, projects, experience, certifications) |
| `extractionStatus` | String | — | Not Null | Parsing status: PENDING, SUCCESS, or FAILED (Default: PENDING) |
| `extractionError` | String | — | Null (Default: '') | Error details if extraction failed |
| `createdAt` | Date | — | Not Null | Timestamp when resume was uploaded |
| `updatedAt` | Date | — | Not Null | Timestamp when resume record was updated |

---

## 13. Resume Analyses Collection (`resume_analyses`)
**Purpose:** Stores AI resume analysis reports, ATS score breakdowns, detected strengths/weaknesses, and job matching evaluations.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the analysis report |
| `resumeId` | ObjectId | Reference | Not Null | References the analyzed StudentResume |
| `studentId` | ObjectId | Reference | Not Null | References the Student |
| `userId` | ObjectId | Reference | Not Null | References the User |
| `resumeVersion` | Number | — | Not Null | Version number of the resume analyzed (Default: 1) |
| `analysisType` | String | Index | Not Null | Evaluation scope: GENERAL or JOB_MATCH (Default: GENERAL) |
| `jobId` | ObjectId | Reference | Null | References the Job (if analysisType is JOB_MATCH) |
| `isResume` | Boolean | — | Not Null | True if document is verified as a resume; false for certificates (Default: true) |
| `documentType` | String | — | Not Null | Classified document type: RESUME, CERTIFICATE, MARKSHEET, INSUFFICIENT_CONTENT, UNKNOWN |
| `overallScore` | Number | — | Not Null | Overall ATS compatibility score (Range: 0–100) |
| `categoryScores` | Object | — | Not Null | Category scores: atsCompatibility, skills, education, projects, experience, resumeStructure |
| `summary` | String | — | Not Null | Executive summary and assessment of the resume |
| `strengths` | Array [String] | — | Null | Key candidate strengths identified |
| `areasForImprovement`| Array [String]| — | Null | Identified gaps and areas needing improvement |
| `extractedSkills` | Object | — | Null | Categorized skills (technical, soft, industry, missingOrWeak) |
| `missingSections` | Array [String] | — | Null | Essential resume sections not detected |
| `recommendations` | Array [Object] | — | Null | Actionable recommendations (problem, whyItMatters, howToImprove, example, priority) |
| `jobMatchResult` | Object | — | Null | Match analysis for target job (jobMatchScore, matchedSkills, missingSkills, jobRecommendations) |
| `aiModel` | String | — | Not Null | Name/version of analysis engine (Default: vvwu-ai-analyzer-v1) |
| `analysisStatus` | String | — | Not Null | Processing status: PENDING, PROCESSING, COMPLETED, FAILED |
| `errorMessage` | String | — | Null (Default: '') | Error details if analysis failed |
| `createdAt` | Date | Index | Not Null | Timestamp when analysis was generated |
| `updatedAt` | Date | — | Not Null | Timestamp when analysis was updated |

---

## 14. Resume Improvements Collection (`resume_improvements`)
**Purpose:** Manages interactive AI resume refinement, proposed section changes, student accept/reject decisions, and regenerated documents.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the improvement record |
| `studentId` | ObjectId | Reference | Not Null | References the Student owner |
| `userId` | ObjectId | Reference | Not Null | References the User owner |
| `resumeId` | ObjectId | Reference | Not Null | References the original StudentResume |
| `originalVersion` | Number | — | Not Null | Version number of the original baseline resume |
| `status` | String | Index | Not Null | Improvement workflow status: IN_PROGRESS, READY_FOR_REVIEW, APPROVED, GENERATED |
| `aiProvider` | String | — | Not Null | Engine used for suggestion generation (Default: local-deterministic) |
| `sections` | Array [Object] | — | Not Null | Subdocuments with originalContent, improvedContent, explanation, sourceEvidence, studentDecision, studentEditedContent |
| `missingInformationQuestions` | Array [Object] | — | Null | Clarification prompts to strengthen resume (question, reason, studentAnswer, isAnswered) |
| `validationStatus` | String | — | Not Null | Fact validation status: STRICTLY_PRESERVED, CONTAINS_FLAGGED_ITEMS, MANUALLY_VERIFIED |
| `generatedVersion` | Object | — | Null | Details of newly compiled resume (versionNumber, newResumeId, pdfUrl, docxUrl, generatedAt) |
| `createdAt` | Date | Index | Not Null | Timestamp when improvement session was initiated |
| `updatedAt` | Date | — | Not Null | Timestamp when improvement session was modified |

---

## 15. Workshops Collection (`workshops`)
**Purpose:** Core training module collection storing workshops, schedules, trainers, eligibility rules, and sessions.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique internal database identifier |
| `workshopId` | String | Unique | Not Null | Business workshop identifier (e.g., WS-2026-0001) |
| `title` | String | — | Not Null | Workshop title |
| `description` | String | — | Not Null | Comprehensive program agenda and description |
| `category` | String | — | Not Null | Category: TECHNICAL, APTITUDE, SOFT_SKILLS, CAREER_PREP, or OTHER |
| `mode` | String | — | Not Null | Delivery mode: OFFLINE, ONLINE, or HYBRID |
| `bannerUrl` | String | — | Null | Relative URL to workshop promotional banner image |
| `ownershipType` | String | — | Not Null | Scope: DEPARTMENT or CENTRAL_PLACEMENT_CELL (Default: DEPARTMENT) |
| `departmentId` | ObjectId | Reference | Null | References Department (required when ownershipType is DEPARTMENT) |
| `companyId` | ObjectId | Reference | Null (Sparse) | References Company if hosted in corporate partnership |
| `createdBy` | ObjectId | Reference | Not Null | References User who authored the workshop |
| `coordinatorId` | ObjectId | Reference | Null | References designated faculty coordinator User |
| `approvalStatus` | String | Index | Not Null | Approval status: DRAFT, PENDING_APPROVAL, APPROVED, or REJECTED |
| `isPublished` | Boolean | Index | Not Null | Determines student discovery availability (Default: false) |
| `publishVersion` | Number | — | Not Null | Incremental version counter for published changes (Default: 1) |
| `lifecycleStatus` | String | Index | Not Null | Operational status: SCHEDULED, ACTIVE, COMPLETED, or CANCELLED |
| `trainers` | Array [Object] | — | Null | Embedded trainers (trainerType, userId, companyId, name, designation, organization) |
| `targetAudience` | Object | — | Not Null | Targeting rules (isAllDepartments, departmentRules with courses/semesters) |
| `startAt` | Date | Index | Not Null | Overall workshop start date and time |
| `endAt` | Date | Index | Not Null | Overall workshop conclusion date and time |
| `registrationOpensAt`| Date | — | Null | Registration start date and time |
| `registrationDeadline`| Date | — | Not Null | Final registration cutoff deadline |
| `venue` | String | — | Null | Campus classroom, auditorium, or lab venue |
| `meetingLink` | String | — | Null | Virtual meeting link (Zoom, Meet, Teams) for online/hybrid sessions |
| `maxParticipants` | Number | — | Not Null | Maximum allowed attendee capacity (Min: 1) |
| `sessions` | Array [Object] | — | Not Null | Array of workshop sessions (sessionId, sessionNumber, title, startAt, endAt, trainerIds, isAttendanceRequired) |
| `certificateTemplateId`| ObjectId | Reference | Null | References assigned WorkshopCertificateTemplate |
| `cancellationReason` | String | — | Null | Reason entered if workshop was cancelled |
| `pendingEdit` | Object | — | Null | Staged proposed modifications awaiting re-approval |
| `createdAt` | Date | — | Not Null | Timestamp when workshop was created |
| `updatedAt` | Date | — | Not Null | Timestamp when workshop was last updated |

---

## 16. Workshop Registrations Collection (`workshop_registrations`)
**Purpose:** Records student enrollments in workshops, registration sources, and overall completion percentages.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique internal database identifier |
| `registrationId` | String | Unique | Not Null | Business registration identifier (e.g., REG-2026-0001) |
| `workshopId` | ObjectId | Reference | Not Null | References the target Workshop |
| `studentId` | ObjectId | Reference | Not Null | References the registered Student |
| `status` | String | Index | Not Null | Status: REGISTERED, CANCELLED, ATTENDED, COMPLETED, NO_SHOW |
| `registeredAt` | Date | — | Not Null | Registration timestamp (Default: Date.now) |
| `cancelledAt` | Date | — | Null | Timestamp when registration was cancelled |
| `cancelledBy` | ObjectId | Reference | Null | References the User who cancelled the registration |
| `cancellationReason`| String | — | Null | Explanation for cancellation |
| `registrationSource`| String | — | Not Null | Origin: STUDENT (self-registered) or COORDINATOR (bulk/manual enrolled) |
| `registeredBy` | ObjectId | Reference | Not Null | References the User who executed the enrollment |
| `attendancePercentage` | Number | — | Not Null | Calculated cumulative attendance percentage (Range: 0–100) |
| `completionStatus` | String | — | Not Null | Overall completion: PENDING, COMPLETED, or NOT_COMPLETED |
| `activeRegistrationKey` | String | Index | Null | Value 'ACTIVE' when registration is active; unset on cancel to enforce partial uniqueness |
| `createdAt` | Date | — | Not Null | Timestamp when registration record was created |
| `updatedAt` | Date | — | Not Null | Timestamp when registration record was last modified |

---

## 17. Workshop Attendances Collection (`workshop_attendance`)
**Purpose:** Tracks per-session student attendance records marked by trainers or coordinators.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the attendance record |
| `workshopId` | ObjectId | Reference | Not Null | References the parent Workshop |
| `sessionId` | String | Index | Not Null | Session identifier within the workshop |
| `registrationId` | ObjectId | Reference | Not Null | References the student's WorkshopRegistration |
| `studentId` | ObjectId | Reference | Not Null | References the Student attendee |
| `attendanceStatus`| String | — | Not Null | Attendance outcome: PRESENT or ABSENT |
| `markedBy` | ObjectId | Reference | Not Null | References the User who recorded the attendance |
| `markedAt` | Date | — | Not Null | Timestamp when attendance was submitted |
| `remarks` | String | — | Null | Optional notes or justification |
| `updatedBy` | ObjectId | Reference | Null | References the User who last updated the attendance entry |
| `createdAt` | Date | — | Not Null | Timestamp when record was created |
| `updatedAt` | Date | — | Not Null | Timestamp when record was last updated |

---

## 18. Workshop Certificate Templates Collection (`workshop_certificate_templates`)
**Purpose:** Stores reusable graphic certificate templates, orientations, signatories, and approval statuses.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the certificate template |
| `companyId` | ObjectId | Reference | Null (Sparse) | References Company if template is corporate-branded |
| `departmentId` | ObjectId | Reference | Null (Sparse) | References Department if template is department-specific |
| `templateScope` | String | — | Not Null | Scope: INSTITUTION, DEPARTMENT, or COMPANY (Default: COMPANY) |
| `name` | String | Index | Not Null | Human-readable template name (Max: 120 chars) |
| `backgroundUrl` | String | — | Not Null | Relative path to SVG or high-res background image |
| `orientation` | String | — | Not Null | Page orientation: LANDSCAPE or PORTRAIT (Default: LANDSCAPE) |
| `status` | String | — | Not Null | Review status: PENDING_APPROVAL, APPROVED, REJECTED (Default: APPROVED) |
| `version` | Number | — | Not Null | Template iteration version number (Default: 1) |
| `signatoryName` | String | — | Null (Default: '') | Name of the primary authority endorsing the certificate |
| `signatoryTitle` | String | — | Null (Default: '') | Official title or designation of the signatory |
| `isDefault` | Boolean | — | Not Null | Indicates default institutional template (Default: false) |
| `isActive` | Boolean | — | Not Null | Operational availability flag (Default: true) |
| `createdBy` | ObjectId | Reference | Not Null | References the User who created the template |
| `createdAt` | Date | — | Not Null | Timestamp when template was uploaded |
| `updatedAt` | Date | — | Not Null | Timestamp when template was last updated |

---

## 19. Workshop Certificates Collection (`workshop_certificates`)
**Purpose:** Manages issued digital credentials, verification tokens, QR code URLs, and revocations.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique internal database identifier |
| `workshopId` | ObjectId | Reference | Not Null | References the completed Workshop |
| `registrationId` | ObjectId | Unique Reference| Not Null | References the student's WorkshopRegistration |
| `studentId` | ObjectId | Reference | Not Null | References the Student recipient |
| `recipientName` | String | — | Null (Default: '') | Full name of the recipient as printed on the certificate |
| `certificateNumber` | String | Unique | Not Null | Unique public certificate credential code (e.g., VVWU-CERT-2026-0001) |
| `verificationCode` | String | Unique | Not Null | High-entropy verification security code for anti-tamper validation |
| `eligibilityStatus`| String | — | Not Null | Outcome: PENDING, ELIGIBLE, or NOT_ELIGIBLE |
| `certificateStatus`| String | Index | Not Null | Status: PENDING_ISSUANCE, ISSUED, REVOKED, or FAILED |
| `attendancePercentage` | Number | — | Not Null | Verified percentage of attendance achieved |
| `templateSnapshot` | Mixed | — | Null | Snapshot of template styling and signatory data at issuance time |
| `approvedBy` | ObjectId | Reference | Null | References the Placement Head / Admin User who approved issuance |
| `approvedAt` | Date | — | Null | Timestamp when certificate issuance was authorized |
| `issuedAt` | Date | — | Null | Timestamp when digital certificate was generated |
| `fileUrl` | String | — | Null | Relative path to the generated PDF certificate document |
| `certificateTemplateId`| ObjectId | Reference | Null | References the WorkshopCertificateTemplate used |
| `templateVersion` | Number | — | Not Null | Version of the template applied (Default: 1) |
| `qrCodeUrl` | String | — | Null | Relative URL to generated QR code graphic for public verification |
| `idempotencyKey` | String | Unique | Null (Sparse) | Idempotent token preventing accidental duplicate issuance |
| `failureReason` | String | — | Null | Diagnostic description if PDF compilation failed |
| `revokedAt` | Date | — | Null | Timestamp when certificate was revoked |
| `revokedBy` | ObjectId | Reference | Null | References the User who executed revocation |
| `revocationReason` | String | — | Null | Official explanation entered for revoking the certificate |
| `createdAt` | Date | — | Not Null | Timestamp when certificate record was initialized |
| `updatedAt` | Date | — | Not Null | Timestamp when certificate record was last updated |

---

## 20. Workshop Audit Logs Collection (`workshop_audit_logs`)
**Purpose:** Provides an immutable audit trail for security-critical actions, status transitions, and data modifications across the workshop module.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the audit entry |
| `workshopId` | ObjectId | Reference | Null | References the related Workshop (if applicable) |
| `registrationId` | ObjectId | Reference | Null | References the related WorkshopRegistration (if applicable) |
| `attendanceId` | ObjectId | Reference | Null | References the related WorkshopAttendance (if applicable) |
| `certificateId` | ObjectId | Reference | Null | References the related WorkshopCertificate (if applicable) |
| `action` | String | Index | Not Null | Specific action name (e.g., WORKSHOP_APPROVED, CERTIFICATE_REVOKED) |
| `entityType` | String | Index | Not Null | Entity category: WORKSHOP, REGISTRATION, ATTENDANCE, or CERTIFICATE |
| `entityId` | String | Index | Not Null | String representation of the target entity's ObjectId |
| `changedBy` | ObjectId | Reference | Not Null | References the User who executed the action |
| `changedAt` | Date | Index | Not Null | Exact timestamp when the action occurred (Default: Date.now) |
| `oldValue` | Mixed | — | Null | Pre-modification state snapshot |
| `newValue` | Mixed | — | Null | Post-modification state snapshot |
| `reason` | String | — | Null | Operational reason or comments provided by the actor |
| `createdAt` | Date | — | Not Null | Timestamp when audit log entry was stored |
| `updatedAt` | Date | — | Not Null | Timestamp when audit log entry was last modified |

---

## 21. Notifications Collection (`notifications`)
**Purpose:** Dispatches in-app notifications and alerts to users regarding job postings, applications, workshops, and system events.

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the notification |
| `recipientId` | ObjectId | Reference | Not Null | References the recipient User |
| `type` | String | — | Not Null | Event type: JOB_PUBLISHED, APPLICATION_STATUS_CHANGED, WORKSHOP_CERTIFICATE_ISSUED, SYSTEM, etc. |
| `title` | String | — | Not Null | Notification headline (Max: 200 chars) |
| `message` | String | — | Not Null | Body content and alert description (Max: 1000 chars) |
| `relatedResourceType` | String | — | Not Null | Resource domain: JOB, APPLICATION, WORKSHOP, or SYSTEM |
| `relatedResourceId` | ObjectId | — | Null | Identifier of the referenced resource |
| `actionUrl` | String | — | Null | Deep link URL to navigate user directly to the relevant view |
| `isRead` | Boolean | Index | Not Null | Read/unread flag (Default: false) |
| `readAt` | Date | — | Null | Timestamp when the recipient viewed the notification |
| `dedupKey` | String | Unique | Null (Sparse) | Deduplication key preventing redundant repetitive alerts |
| `metadata` | Mixed | — | Null (Default: {}) | Additional structured contextual payload |
| `createdAt` | Date | Index | Not Null | Timestamp when notification was issued |
| `updatedAt` | Date | — | Not Null | Timestamp when notification was last updated |

---

## 22. System Sequences Collection (`system_sequences`)
**Purpose:** Provides atomic auto-incrementing counters for generating sequential business identifiers (e.g., Job IDs, Application IDs, Certificate Numbers).

| Field Name | Data Type | Key Type | Constraint | Description |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Not Null | Unique identifier for the sequence document |
| `key` | String | Unique | Not Null | Unique identifier key for the sequence counter (e.g., JOB_ID_2026) |
| `prefix` | String | — | Not Null | Business code prefix (e.g., JOB, APP, WS, CERT) |
| `year` | Number | — | Not Null | Associated fiscal or calendar year integer |
| `lastValue` | Number | — | Not Null | Highest atomic numerical counter issued so far (Min: 0, Default: 0) |
| `createdAt` | Date | — | Not Null | Timestamp when sequence was initialized |
| `updatedAt` | Date | — | Not Null | Timestamp when sequence counter was last incremented |
