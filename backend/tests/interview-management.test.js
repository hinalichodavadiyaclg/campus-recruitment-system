import assert from 'node:assert/strict';
import test, { after, before, beforeEach } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
process.env.BCRYPT_ROUNDS = '10';
process.env.SESSION_TOKEN_PEPPER = 'test-session-token-pepper-that-is-long-enough';
process.env.PASSWORD_RESET_SECRET = 'test-password-reset-secret-that-is-long-enough';

const [
  { createApp },
  { connectDatabase, disconnectDatabase },
  { seedInitialData },
  { User },
  { UserSession },
  { Company },
  { Student },
  { Department },
  { Course },
  { Job },
  { Application },
  { Interview },
  { Notification },
  { PlacementOfficer },
  { hashPassword },
  { createRawSessionToken, hashSessionToken },
  { ROLE_IDS }
] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/database.js'),
  import('../src/seeders/seed.js'),
  import('../src/models/user.model.js'),
  import('../src/models/user-session.model.js'),
  import('../src/models/company.model.js'),
  import('../src/models/student.model.js'),
  import('../src/models/department.model.js'),
  import('../src/models/course.model.js'),
  import('../src/models/job.model.js'),
  import('../src/models/application.model.js'),
  import('../src/models/interview.model.js'),
  import('../src/models/notification.model.js'),
  import('../src/models/placement_officer.model.js'),
  import('../src/utils/password.js'),
  import('../src/utils/session-token.js'),
  import('../src/utils/access-constants.js')
]);

let mongo;
let app;

async function createAuthenticatedSession(roleId, userType, { linkedCompanyId = null, universityId = null, employeeId = null } = {}) {
  const ts = Date.now() + Math.floor(Math.random() * 1000000);
  const email = `test-${roleId.toLowerCase()}-${ts}@example.edu`;
  const passwordHash = await hashPassword('Password!123456');

  const user = await User.create({
    email,
    passwordHash,
    userType,
    roleId,
    employeeId: employeeId || (userType === 'PLACEMENT' ? `EMP-${ts}` : undefined),
    universityId: universityId || (userType === 'STUDENT' ? `UNI-${ts}` : undefined),
    companyId: linkedCompanyId || undefined,
    accountStatus: 'ACTIVE'
  });

  const rawToken = createRawSessionToken();
  const sessionTokenHash = hashSessionToken(rawToken);
  const now = new Date();
  await UserSession.create({
    userId: user._id,
    sessionTokenHash,
    loginAt: now,
    lastActivityAt: now,
    expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
    isActive: true
  });

  return { token: rawToken, user };
}

before(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDatabase(mongo.getUri());
  await seedInitialData();
  app = createApp();
});

after(async () => {
  await disconnectDatabase();
  if (mongo) await mongo.stop();
});

test('Interview Management Backend Comprehensive Suite', async (t) => {
  // Shared test setup
  let dept1, dept2;
  let course1;
  let company1, company2;
  let company1Session, company2Session;
  let student1, student2;
  let student1Session, student2Session;
  let coordinator1Session, placementHeadSession, superAdminSession;
  let job1, job2;
  let app1Attempt1, app1Attempt2;

  // Set up departments, courses, companies, students, placement officers
  dept1 = await Department.create({
    name: 'Computer Science and Engineering',
    code: 'CSE',
    isActive: true
  });
  dept2 = await Department.create({
    name: 'Mechanical Engineering',
    code: 'MECH',
    isActive: true
  });

  course1 = await Course.create({
    name: 'B.Tech CSE',
    code: 'BTCSE',
    departmentId: dept1._id,
    level: 'UNDERGRADUATE',
    isActive: true
  });

  // Create Company 1
  company1 = await Company.create({
    companyId: 'COMP-0001',
    companyName: 'Acme Technologies',
    industryType: 'Software',
    hrRecruiterName: 'Alice Recruiter',
    email: 'alice@acme.com',
    yearEstablished: 2015
  });
  company1Session = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', { linkedCompanyId: company1._id });
  company1.userId = company1Session.user._id;
  company1.primaryRecruiterId = company1Session.user._id;
  await company1.save();

  // Create Company 2
  company2 = await Company.create({
    companyId: 'COMP-0002',
    companyName: 'Globex Corp',
    industryType: 'Manufacturing',
    hrRecruiterName: 'Bob Recruiter',
    email: 'bob@globex.com',
    yearEstablished: 2018
  });
  company2Session = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', { linkedCompanyId: company2._id });
  company2.userId = company2Session.user._id;
  company2.primaryRecruiterId = company2Session.user._id;
  await company2.save();

  // Create Student 1 (Dept 1 - CSE)
  student1Session = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT', { universityId: 'UNI-CSE-001' });
  student1 = await Student.create({
    userId: student1Session.user._id,
    universityId: 'UNI-CSE-001',
    firstName: 'Sarah',
    lastName: 'Connor',
    email: student1Session.user.email,
    mobileNumber: '+91 9876543211',
    branch: 'Computer Science and Engineering',
    departmentId: dept1._id,
    department: dept1.name,
    courseId: course1._id,
    semester: 8,
    passingYear: 2026,
    cgpa: 8.5,
    backlogs: 0,
    hasCompletedNaandi: true,
    skills: ['JavaScript', 'Python'],
    resume: { url: '/uploads/resumes/sarah.pdf', fileName: 'sarah.pdf' },
    certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
  });

  // Create Student 2 (Dept 2 - MECH)
  student2Session = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT', { universityId: 'UNI-MECH-002' });
  student2 = await Student.create({
    userId: student2Session.user._id,
    universityId: 'UNI-MECH-002',
    firstName: 'John',
    lastName: 'Doe',
    email: student2Session.user.email,
    mobileNumber: '+91 9876543212',
    branch: 'Mechanical Engineering',
    departmentId: dept2._id,
    department: dept2.name,
    semester: 8,
    passingYear: 2026,
    cgpa: 7.8,
    backlogs: 0,
    hasCompletedNaandi: true,
    skills: ['AutoCAD'],
    resume: { url: '/uploads/resumes/john.pdf', fileName: 'john.pdf' },
    certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
  });

  // Create Placement Coordinator 1 assigned to Dept 1
  coordinator1Session = await createAuthenticatedSession(ROLE_IDS.PLACEMENT_COORDINATOR, 'PLACEMENT');
  await PlacementOfficer.create({
    userId: coordinator1Session.user._id,
    employeeId: coordinator1Session.user.employeeId,
    firstName: 'Coordinator',
    lastName: 'CSE',
    designation: 'Assistant Professor & Placement Coordinator',
    email: coordinator1Session.user.email,
    departmentId: dept1._id,
    department: dept1.name,
    role: ROLE_IDS.PLACEMENT_COORDINATOR
  });

  // Create Placement Head
  placementHeadSession = await createAuthenticatedSession(ROLE_IDS.PLACEMENT_HEAD, 'PLACEMENT');
  await PlacementOfficer.create({
    userId: placementHeadSession.user._id,
    employeeId: placementHeadSession.user.employeeId,
    firstName: 'Head',
    lastName: 'Placement',
    designation: 'Director of Training & Placement',
    email: placementHeadSession.user.email,
    role: ROLE_IDS.PLACEMENT_HEAD
  });

  // Super Admin
  superAdminSession = await createAuthenticatedSession(ROLE_IDS.SUPER_ADMIN, 'PLACEMENT');

  // Create Job 1 under Company 1
  const futureDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  job1 = await Job.create({
    jobId: 'JOB-0001',
    companyId: company1._id,
    title: 'Senior Software Engineer',
    description: 'Design and build high scale web systems.',
    jobType: 'FULL_TIME',
    workMode: 'ON_SITE',
    vacancies: 5,
    deadline: futureDeadline,
    status: 'OPEN',
    createdBy: company1Session.user._id,
    eligibilityMode: 'ALL_STUDENTS',
    pipeline: {
      version: 1,
      stages: [
        { stageId: 'stage_screening', name: 'Resume Screening', mappedStatus: 'UNDER_REVIEW', order: 1, isMandatory: true },
        { stageId: 'stage_assessment', name: 'Online Coding Assessment', mappedStatus: 'ASSESSMENT', order: 2, isMandatory: true },
        { stageId: 'stage_interview', name: 'Technical Interview', mappedStatus: 'INTERVIEW', order: 3, isMandatory: true }
      ]
    }
  });

  // Create Job 2 under Company 2
  job2 = await Job.create({
    jobId: 'JOB-0002',
    companyId: company2._id,
    title: 'Mechanical Design Lead',
    description: 'Design high precision components.',
    jobType: 'FULL_TIME',
    workMode: 'ON_SITE',
    vacancies: 2,
    deadline: futureDeadline,
    status: 'OPEN',
    createdBy: company2Session.user._id,
    eligibilityMode: 'ALL_STUDENTS',
    pipeline: {
      version: 1,
      stages: [
        { stageId: 'stage_screening', name: 'Screening', mappedStatus: 'UNDER_REVIEW', order: 1, isMandatory: true },
        { stageId: 'stage_interview', name: 'Interview', mappedStatus: 'INTERVIEW', order: 2, isMandatory: true }
      ]
    }
  });

  // Submit Application 1 for Student 1 on Job 1
  const appSubmitRes = await request(app)
    .post('/api/applications')
    .set('Authorization', `Bearer ${student1Session.token}`)
    .send({ jobId: job1._id });
  assert.equal(appSubmitRes.status, 201);
  app1Attempt1 = await Application.findById(appSubmitRes.body.data._id);
  assert.ok(app1Attempt1);
  assert.equal(app1Attempt1.attemptNumber, 1);

  // Advance application to SHORTLISTED so it can be scheduled
  app1Attempt1.status = 'SHORTLISTED';
  await app1Attempt1.save();

  let interviewRound1;
  let interviewRound2;

  await t.test('1. Interview creation: sequential ID, status SCHEDULED, attempt linking, application advancement', async () => {
    const scheduledDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        applicationId: app1Attempt1._id,
        roundNumber: 1,
        roundName: 'Technical Interview — Round 1',
        interviewType: 'ONLINE',
        scheduledAt: scheduledDate,
        durationMinutes: 45,
        meetingLink: 'https://meet.google.com/abc-defg-hij',
        instructions: 'Please be ready with your code editor.',
        interviewerName: 'Dr. Jane Smith',
        interviewerDesignation: 'Lead Architect',
        pipelineStageId: 'stage_interview'
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    interviewRound1 = res.body.data;
    assert.match(interviewRound1.interviewId, /^INT-\d{4,}$/);
    assert.equal(interviewRound1.roundNumber, 1);
    assert.equal(interviewRound1.roundName, 'Technical Interview — Round 1');
    assert.equal(interviewRound1.status, 'SCHEDULED');
    assert.equal(interviewRound1.interviewType, 'ONLINE');
    assert.equal(interviewRound1.meetingLink, 'https://meet.google.com/abc-defg-hij');
    assert.equal(interviewRound1.activityCategory, 'INTERVIEW');

    // Verify application status advanced to INTERVIEW without round-specific status suffixes
    const updatedApp = await Application.findById(app1Attempt1._id);
    assert.equal(updatedApp.status, 'INTERVIEW');
  });

  await t.test('2. Multiple interview rounds: independent rounds for one attempt without overwriting', async () => {
    const scheduledDate2 = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();

    // Create Round 2 (HR Interview)
    const res2 = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        applicationId: app1Attempt1._id,
        roundNumber: 2,
        roundName: 'HR Interview — Round 2',
        interviewType: 'OFFLINE',
        venue: 'Conference Room 402, Admin Building',
        scheduledAt: scheduledDate2,
        durationMinutes: 30,
        interviewerName: 'Sarah HR',
        interviewerDesignation: 'HR Manager'
      });

    assert.equal(res2.status, 201);
    interviewRound2 = res2.body.data;
    assert.equal(interviewRound2.roundNumber, 2);
    assert.equal(interviewRound2.interviewType, 'OFFLINE');
    assert.equal(interviewRound2.venue, 'Conference Room 402, Admin Building');

    // Verify Round 1 still exists untouched
    const checkRound1 = await Interview.findById(interviewRound1._id);
    assert.equal(checkRound1.roundNumber, 1);
    assert.equal(checkRound1.roundName, 'Technical Interview — Round 1');

    // Verify duplicate round number for the same application attempt is rejected
    const dupRes = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        applicationId: app1Attempt1._id,
        roundNumber: 2,
        roundName: 'Duplicate HR Interview',
        interviewType: 'ONLINE',
        scheduledAt: scheduledDate2
      });

    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error.code, 'DUPLICATE_ROUND');
  });

  await t.test('3. Exact application-attempt linking', async () => {
    const intDoc = await Interview.findById(interviewRound1._id);
    assert.equal(String(intDoc.applicationId), String(app1Attempt1._id));
    assert.equal(intDoc.attemptNumber, app1Attempt1.attemptNumber);
    assert.equal(String(intDoc.jobId), String(app1Attempt1.jobId));
    assert.equal(String(intDoc.studentId), String(app1Attempt1.studentId));
    assert.equal(String(intDoc.companyId), String(app1Attempt1.companyId));
    assert.equal(intDoc.pipelineVersion, app1Attempt1.pipelineVersion);
  });

  await t.test('4. Isolation between different application attempts', async () => {
    // Student 1 withdraws Attempt 1
    const withdrawRes = await request(app)
      .post(`/api/applications/${app1Attempt1._id}/withdraw`)
      .set('Authorization', `Bearer ${student1Session.token}`)
      .send({ reason: 'Preparing for next recruitment cycle.' });
    assert.equal(withdrawRes.status, 200);

    // Student 1 reapplies -> Attempt 2
    const reapplyRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${student1Session.token}`)
      .send({ jobId: job1._id });
    assert.equal(reapplyRes.status, 201);
    app1Attempt2 = reapplyRes.body.data;
    assert.equal(app1Attempt2.attemptNumber, 2);

    // Shortlist Attempt 2
    await Application.updateOne({ _id: app1Attempt2._id }, { status: 'SHORTLISTED' });

    // Company schedules Round 1 for Attempt 2
    const schedAttempt2Res = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        applicationId: app1Attempt2._id,
        roundNumber: 1,
        roundName: 'Attempt 2 - Screening Interview',
        interviewType: 'ONLINE',
        scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      });
    assert.equal(schedAttempt2Res.status, 201);
    const attempt2Interview = schedAttempt2Res.body.data;
    assert.equal(attempt2Interview.attemptNumber, 2);
    assert.equal(String(attempt2Interview.applicationId), String(app1Attempt2._id));

    // Verify history for Attempt 1 has 2 rounds (from attempt 1)
    const histAttempt1Res = await request(app)
      .get(`/api/interviews/history/${app1Attempt1._id}`)
      .set('Authorization', `Bearer ${company1Session.token}`);
    assert.equal(histAttempt1Res.status, 200);
    assert.equal(histAttempt1Res.body.data.length, 2);
    assert.ok(histAttempt1Res.body.data.every((i) => i.attemptNumber === 1));

    // Verify history for Attempt 2 has 1 round (from attempt 2)
    const histAttempt2Res = await request(app)
      .get(`/api/interviews/history/${app1Attempt2._id}`)
      .set('Authorization', `Bearer ${company1Session.token}`);
    assert.equal(histAttempt2Res.status, 200);
    assert.equal(histAttempt2Res.body.data.length, 1);
    assert.equal(histAttempt2Res.body.data[0].attemptNumber, 2);
  });

  await t.test('5. Company ownership: Company 2 cannot access or schedule for Company 1 applications', async () => {
    // Company 2 attempts to schedule interview on Company 1 application
    const res = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company2Session.token}`)
      .send({
        applicationId: app1Attempt1._id,
        roundName: 'Unauthorized Round',
        interviewType: 'ONLINE',
        scheduledAt: new Date().toISOString()
      });

    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'FORBIDDEN');
  });

  await t.test('6. Student access restrictions: read-only, only own interviews, unpublished redactions', async () => {
    // Student 1 reads own interview
    const ownRes = await request(app)
      .get(`/api/interviews/${interviewRound1._id}`)
      .set('Authorization', `Bearer ${student1Session.token}`);
    assert.equal(ownRes.status, 200);
    // When unpublished, result is redacted to PENDING
    assert.equal(ownRes.body.data.result, 'PENDING');
    assert.equal(ownRes.body.data.feedback, '');

    // Student 1 attempts to create interview -> 403
    const createRes = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${student1Session.token}`)
      .send({
        applicationId: app1Attempt1._id,
        roundName: 'Student Created Interview',
        interviewType: 'ONLINE',
        scheduledAt: new Date().toISOString()
      });
    assert.equal(createRes.status, 403);

    // Student 2 attempts to read Student 1's interview -> 403
    const otherRes = await request(app)
      .get(`/api/interviews/${interviewRound1._id}`)
      .set('Authorization', `Bearer ${student2Session.token}`);
    assert.equal(otherRes.status, 403);
    assert.equal(otherRes.body.error.code, 'FORBIDDEN');
  });

  await t.test('7. Coordinator department scope: only assigned department, read-only', async () => {
    // Coordinator 1 (assigned to Dept 1 CSE) can read Student 1's interview
    const readOwnDeptRes = await request(app)
      .get(`/api/interviews/${interviewRound1._id}`)
      .set('Authorization', `Bearer ${coordinator1Session.token}`);
    assert.equal(readOwnDeptRes.status, 200);

    // Coordinator 1 cannot modify company interview evaluations
    const modifyRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/feedback`)
      .set('Authorization', `Bearer ${coordinator1Session.token}`)
      .send({ feedback: 'Coordinator feedback' });
    assert.equal(modifyRes.status, 403);

    // Create an interview for Student 2 (Dept 2 - MECH) under Company 2
    const app2Res = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${student2Session.token}`)
      .send({ jobId: job2._id });
    assert.equal(app2Res.status, 201);
    const app2 = await Application.findById(app2Res.body.data._id);
    app2.status = 'SHORTLISTED';
    await app2.save();

    const schedApp2Res = await request(app)
      .post('/api/interviews')
      .set('Authorization', `Bearer ${company2Session.token}`)
      .send({
        applicationId: app2._id,
        roundNumber: 1,
        roundName: 'MECH Technical Round',
        interviewType: 'ONLINE',
        scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString()
      });
    assert.equal(schedApp2Res.status, 201);
    const student2Interview = schedApp2Res.body.data;

    // Coordinator 1 (Dept 1) attempts to read Student 2's interview (Dept 2) -> 403
    const crossDeptRes = await request(app)
      .get(`/api/interviews/${student2Interview._id}`)
      .set('Authorization', `Bearer ${coordinator1Session.token}`);
    assert.equal(crossDeptRes.status, 403);
    assert.equal(crossDeptRes.body.error.code, 'FORBIDDEN');
  });

  await t.test('8. Placement Head institutional access: institution-wide monitoring, read-only', async () => {
    // Placement Head can monitor Student 1 (Dept 1) interview
    const headRes1 = await request(app)
      .get(`/api/interviews/${interviewRound1._id}`)
      .set('Authorization', `Bearer ${placementHeadSession.token}`);
    assert.equal(headRes1.status, 200);

    // Placement Head cannot modify evaluations or schedules -> 403
    const headModifyRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/reschedule`)
      .set('Authorization', `Bearer ${placementHeadSession.token}`)
      .send({ scheduledAt: new Date().toISOString() });
    assert.equal(headModifyRes.status, 403);
  });

  await t.test('9. Scheduling and rescheduling: update schedule, reason, and track previous timestamp', async () => {
    const originalSchedule = interviewRound1.scheduledAt;
    const newSchedule = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/reschedule`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        scheduledAt: newSchedule,
        rescheduleReason: 'Interviewer requested alternate slot due to conflict.'
      });

    assert.equal(res.status, 200);
    const updated = res.body.data;
    assert.equal(updated.status, 'RESCHEDULED');
    assert.equal(new Date(updated.scheduledAt).toISOString(), new Date(newSchedule).toISOString());
    assert.equal(new Date(updated.rescheduledFrom).toISOString(), new Date(originalSchedule).toISOString());
    assert.equal(updated.rescheduleReason, 'Interviewer requested alternate slot due to conflict.');
  });

  await t.test('10. Cancellation: mark CANCELLED, store reason, protect from rescheduling or completion', async () => {
    const res = await request(app)
      .post(`/api/interviews/${interviewRound2._id}/cancel`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ cancellationReason: 'Role requirements changed.' });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'CANCELLED');
    assert.equal(res.body.data.cancellationReason, 'Role requirements changed.');
    assert.ok(res.body.data.cancelledAt);

    // Cannot reschedule a cancelled interview
    const reschedFail = await request(app)
      .post(`/api/interviews/${interviewRound2._id}/reschedule`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ scheduledAt: new Date().toISOString() });
    assert.equal(reschedFail.status, 400);
    assert.equal(reschedFail.body.error.code, 'INTERVIEW_CANCELLED');

    // Cannot record attendance on cancelled interview
    const attFail = await request(app)
      .patch(`/api/interviews/${interviewRound2._id}/attendance`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ attendance: 'PRESENT' });
    assert.equal(attFail.status, 400);
    assert.equal(attFail.body.error.code, 'INTERVIEW_CANCELLED');
  });

  await t.test('11. Attendance recording: PRESENT and ABSENT toggling CANDIDATE_ABSENT status', async () => {
    // Record ABSENT on Round 1
    const absentRes = await request(app)
      .patch(`/api/interviews/${interviewRound1._id}/attendance`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ attendance: 'ABSENT', notes: 'Candidate did not join call.' });

    assert.equal(absentRes.status, 200);
    assert.equal(absentRes.body.data.attendance, 'ABSENT');
    assert.equal(absentRes.body.data.status, 'CANDIDATE_ABSENT');

    // Record PRESENT on Round 1 -> reverts status to SCHEDULED
    const presentRes = await request(app)
      .patch(`/api/interviews/${interviewRound1._id}/attendance`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ attendance: 'PRESENT', notes: 'Candidate joined late.' });

    assert.equal(presentRes.status, 200);
    assert.equal(presentRes.body.data.attendance, 'PRESENT');
    assert.equal(presentRes.body.data.status, 'SCHEDULED');
  });

  await t.test('12. Feedback and result publishing: store feedback, rating, publish outcomes, student visibility', async () => {
    // Save feedback
    const fbRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/feedback`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        feedback: 'Excellent problem solving and data structures knowledge.',
        rating: 5,
        notes: 'Recommended for hiring.',
        status: 'COMPLETED'
      });

    assert.equal(fbRes.status, 200);
    assert.equal(fbRes.body.data.status, 'COMPLETED');
    assert.equal(fbRes.body.data.feedbackRating, 5);

    // Publish result
    const pubRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/publish-result`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        result: 'QUALIFIED',
        feedback: 'Qualified for next steps.',
        publish: true
      });

    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.result, 'QUALIFIED');
    assert.equal(pubRes.body.data.isResultPublished, true);
    assert.ok(pubRes.body.data.resultPublishedAt);

    // Student now views interview and sees published result and feedback
    const studentViewRes = await request(app)
      .get(`/api/interviews/${interviewRound1._id}`)
      .set('Authorization', `Bearer ${student1Session.token}`);

    assert.equal(studentViewRes.status, 200);
    assert.equal(studentViewRes.body.data.result, 'QUALIFIED');
    assert.equal(studentViewRes.body.data.feedback, 'Qualified for next steps.');
  });

  await t.test('13. Assessment activity creation and updates within Interview Management', async () => {
    // Create assessment activity
    const assessRes = await request(app)
      .post('/api/interviews/assessment')
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        applicationId: app1Attempt2._id,
        roundNumber: 2,
        roundName: 'Aptitude & Coding Assessment',
        assessmentTitle: 'Aptitude & Coding Assessment',
        assessmentType: 'CODING',
        scheduledAt: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 90,
        instructions: 'Answer all 4 coding questions on external platform.',
        externalUrl: 'https://assessments.externalplatform.com/test-101',
        maxMarks: 100,
        pipelineStageId: 'stage_assessment'
      });

    assert.equal(assessRes.status, 201);
    const assess = assessRes.body.data;
    assert.equal(assess.activityCategory, 'ASSESSMENT');
    assert.equal(assess.assessmentType, 'CODING');
    assert.equal(assess.maxMarks, 100);
    assert.equal(assess.externalUrl, 'https://assessments.externalplatform.com/test-101');

    // Reject obtainedMarks > maxMarks
    const invalidMarksRes = await request(app)
      .patch(`/api/interviews/${assess._id}/assessment`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        obtainedMarks: 110,
        maxMarks: 100
      });
    assert.equal(invalidMarksRes.status, 400);

    // Update with valid marks and publish result
    const updateAssessRes = await request(app)
      .patch(`/api/interviews/${assess._id}/assessment`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({
        obtainedMarks: 92,
        result: 'PASSED',
        feedback: 'Top 5 percentile performance.',
        assessmentCompletionStatus: 'EVALUATED',
        publishResult: true
      });

    assert.equal(updateAssessRes.status, 200);
    assert.equal(updateAssessRes.body.data.obtainedMarks, 92);
    assert.equal(updateAssessRes.body.data.result, 'PASSED');
    assert.equal(updateAssessRes.body.data.isResultPublished, true);
  });

  await t.test('14. Pipeline version preservation: job pipeline changes do not alter scheduled interviews', async () => {
    // Update Job 1 pipeline (simulate pipeline reconfiguration to version 2)
    job1.pipeline.version = 2;
    job1.pipeline.stages = [
      { stageId: 'stage_new_screen', name: 'AI Resume Screen', mappedStatus: 'UNDER_REVIEW', order: 1, isMandatory: true },
      { stageId: 'stage_new_interview', name: 'Comprehensive Interview', mappedStatus: 'INTERVIEW', order: 2, isMandatory: true }
    ];
    await job1.save();

    // Verify existing interview round retains version 1 and stage_interview
    const int1 = await Interview.findById(interviewRound1._id);
    assert.equal(int1.pipelineVersion, 1);
    assert.equal(int1.pipelineStageId, 'stage_interview');
  });

  await t.test('15. Notification delivery and deduplication for student notifications', async () => {
    // Check notifications received by Student 1
    const notifs = await Notification.find({ recipientId: student1Session.user._id }).lean();
    assert.ok(notifs.length > 0);

    const types = notifs.map((n) => n.type);
    assert.ok(types.includes('INTERVIEW_SCHEDULED'));
    assert.ok(types.includes('INTERVIEW_RESCHEDULED'));
    assert.ok(types.includes('INTERVIEW_RESULT_PUBLISHED'));
    assert.ok(types.includes('ASSESSMENT_SCHEDULED'));
    assert.ok(types.includes('ASSESSMENT_RESULT_PUBLISHED'));

    // Verify deduplication on result published notification
    const countBefore = await Notification.countDocuments({
      recipientId: student1Session.user._id,
      dedupKey: `interview_result_${interviewRound1._id}_QUALIFIED`
    });
    assert.equal(countBefore, 1);

    // Call publish result again with same result
    await request(app)
      .post(`/api/interviews/${interviewRound1._id}/publish-result`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ result: 'QUALIFIED', publish: true });

    const countAfter = await Notification.countDocuments({
      recipientId: student1Session.user._id,
      dedupKey: `interview_result_${interviewRound1._id}_QUALIFIED`
    });
    // Deduplication key prevented duplicate notification
    assert.equal(countAfter, 1);
  });

  await t.test('16. Invalid status transitions enforcement', async () => {
    // interviewRound1 is currently COMPLETED. It cannot transition to SCHEDULED
    const invalidRes = await request(app)
      .patch(`/api/interviews/${interviewRound1._id}/status`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ status: 'SCHEDULED' });

    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, 'INVALID_STATUS_TRANSITION');

    // interviewRound2 is CANCELLED. It cannot transition to COMPLETED
    const invalidRes2 = await request(app)
      .patch(`/api/interviews/${interviewRound2._id}/status`)
      .set('Authorization', `Bearer ${company1Session.token}`)
      .send({ status: 'COMPLETED' });

    assert.equal(invalidRes2.status, 400);
    assert.equal(invalidRes2.body.error.code, 'INVALID_STATUS_TRANSITION');
  });

  await t.test('17. Unauthorized access attempts', async () => {
    // Unauthenticated request
    const noAuthRes = await request(app)
      .get('/api/interviews');
    assert.equal(noAuthRes.status, 401);

    // Coordinator attempting to reschedule -> 403
    const coordWriteRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/reschedule`)
      .set('Authorization', `Bearer ${coordinator1Session.token}`)
      .send({ scheduledAt: new Date().toISOString() });
    assert.equal(coordWriteRes.status, 403);

    // Student attempting to cancel interview -> 403
    const studentCancelRes = await request(app)
      .post(`/api/interviews/${interviewRound1._id}/cancel`)
      .set('Authorization', `Bearer ${student1Session.token}`);
    assert.equal(studentCancelRes.status, 403);
  });
});
