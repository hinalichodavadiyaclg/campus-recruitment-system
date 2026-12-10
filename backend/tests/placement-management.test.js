import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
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
  { Placement },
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
  import('../src/models/placement.model.js'),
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

test('Placement Management Backend Comprehensive Suite', async (t) => {
  // Shared test setup
  let dept1, dept2;
  let course1, course2;
  let company1, company2;
  let sessionCompany1, sessionCompany2;
  let student1, student2;
  let sessionStudent1, sessionStudent2;
  let sessionCoordinatorDept1, sessionPlacementHead, sessionSuperAdmin;
  let job1, job2;
  let app1Attempt1, app2Attempt1;
  let createdPlacement1;

  dept1 = await Department.create({
    name: 'Computer Science and Engineering',
    code: 'CSE',
    isActive: true
  });
  dept2 = await Department.create({
    name: 'Electronics and Communication',
    code: 'ECE',
    isActive: true
  });

  course1 = await Course.create({
    name: 'B.Tech CSE',
    code: 'BTCSE',
    departmentId: dept1._id,
    level: 'UNDERGRADUATE',
    isActive: true
  });
  course2 = await Course.create({
    name: 'B.Tech ECE',
    code: 'BTECE',
    departmentId: dept2._id,
    level: 'UNDERGRADUATE',
    isActive: true
  });

  // Company 1
  company1 = await Company.create({
    companyId: 'COMP-0001',
    companyName: 'TechCorp Global Solutions',
    industryType: 'IT Services',
    hrRecruiterName: 'Alice Recruiter',
    email: 'alice@techcorp.test',
    yearEstablished: 2015
  });
  sessionCompany1 = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', { linkedCompanyId: company1._id });
  company1.userId = sessionCompany1.user._id;
  company1.primaryRecruiterId = sessionCompany1.user._id;
  await company1.save();

  // Company 2
  company2 = await Company.create({
    companyId: 'COMP-0002',
    companyName: 'InnovateX Labs',
    industryType: 'R&D',
    hrRecruiterName: 'Bob Recruiter',
    email: 'bob@innovatex.test',
    yearEstablished: 2018
  });
  sessionCompany2 = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', { linkedCompanyId: company2._id });
  company2.userId = sessionCompany2.user._id;
  company2.primaryRecruiterId = sessionCompany2.user._id;
  await company2.save();

  // Student 1 (Dept 1 - CSE)
  sessionStudent1 = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT', { universityId: 'UNI-CSE-001' });
  student1 = await Student.create({
    userId: sessionStudent1.user._id,
    universityId: 'UNI-CSE-001',
    firstName: 'Aarohi',
    lastName: 'Patel',
    email: sessionStudent1.user.email,
    mobileNumber: '+91 9876543211',
    branch: 'Computer Science and Engineering',
    departmentId: dept1._id,
    department: dept1.name,
    courseId: course1._id,
    semester: 8,
    passingYear: 2026,
    cgpa: 9.2,
    backlogs: 0,
    skills: ['JavaScript', 'React', 'Node.js'],
    resume: { url: '/uploads/resumes/aarohi.pdf', fileName: 'aarohi.pdf' },
    certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
  });

  // Student 2 (Dept 2 - ECE)
  sessionStudent2 = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT', { universityId: 'UNI-ECE-002' });
  student2 = await Student.create({
    userId: sessionStudent2.user._id,
    universityId: 'UNI-ECE-002',
    firstName: 'Diya',
    lastName: 'Shah',
    email: sessionStudent2.user.email,
    mobileNumber: '+91 9876543212',
    branch: 'Electronics and Communication',
    departmentId: dept2._id,
    department: dept2.name,
    courseId: course2._id,
    semester: 8,
    passingYear: 2026,
    cgpa: 8.7,
    backlogs: 0,
    skills: ['Embedded Systems', 'IoT'],
    resume: { url: '/uploads/resumes/diya.pdf', fileName: 'diya.pdf' },
    certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
  });

  // Placement Coordinator (assigned to Dept 1 - CSE)
  sessionCoordinatorDept1 = await createAuthenticatedSession(ROLE_IDS.PLACEMENT_COORDINATOR, 'PLACEMENT');
  await PlacementOfficer.create({
    userId: sessionCoordinatorDept1.user._id,
    employeeId: sessionCoordinatorDept1.user.employeeId,
    firstName: 'Pooja',
    lastName: 'Mehta',
    designation: 'Assistant Professor & Coordinator',
    email: sessionCoordinatorDept1.user.email,
    departmentId: dept1._id,
    department: dept1.name,
    role: ROLE_IDS.PLACEMENT_COORDINATOR
  });

  // Placement Head (Institutional scope)
  sessionPlacementHead = await createAuthenticatedSession(ROLE_IDS.PLACEMENT_HEAD, 'PLACEMENT');
  await PlacementOfficer.create({
    userId: sessionPlacementHead.user._id,
    employeeId: sessionPlacementHead.user.employeeId,
    firstName: 'Rajesh',
    lastName: 'Verma',
    designation: 'Director of Training & Placement',
    email: sessionPlacementHead.user.email,
    role: ROLE_IDS.PLACEMENT_HEAD
  });

  // Super Admin
  sessionSuperAdmin = await createAuthenticatedSession(ROLE_IDS.SUPER_ADMIN, 'PLACEMENT');

  // Create Job 1 under Company 1
  const futureDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  job1 = await Job.create({
    jobId: 'JOB-0001',
    companyId: company1._id,
    title: 'Full Stack Software Engineer',
    description: 'Design and build web applications.',
    jobType: 'FULL_TIME',
    workMode: 'ON_SITE',
    vacancies: 5,
    deadline: futureDeadline,
    status: 'OPEN',
    createdBy: sessionCompany1.user._id,
    eligibilityMode: 'ALL_STUDENTS',
    pipeline: {
      version: 1,
      stages: [
        { stageId: 'stage_screening', name: 'Screening', mappedStatus: 'UNDER_REVIEW', order: 1, isMandatory: true },
        { stageId: 'stage_interview', name: 'Interview', mappedStatus: 'INTERVIEW', order: 2, isMandatory: true }
      ]
    }
  });

  // Create Job 2 under Company 2
  job2 = await Job.create({
    jobId: 'JOB-0002',
    companyId: company2._id,
    title: 'Embedded Systems Engineer',
    description: 'Firmware design.',
    jobType: 'FULL_TIME',
    workMode: 'ON_SITE',
    vacancies: 3,
    deadline: futureDeadline,
    status: 'OPEN',
    createdBy: sessionCompany2.user._id,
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
  const appSubmitRes1 = await request(app)
    .post('/api/applications')
    .set('Authorization', `Bearer ${sessionStudent1.token}`)
    .send({ jobId: job1._id });
  assert.equal(appSubmitRes1.status, 201);
  app1Attempt1 = await Application.findById(appSubmitRes1.body.data._id);
  assert.ok(app1Attempt1);

  // Submit Application 2 for Student 2 on Job 1
  const appSubmitRes2 = await request(app)
    .post('/api/applications')
    .set('Authorization', `Bearer ${sessionStudent2.token}`)
    .send({ jobId: job1._id });
  assert.equal(appSubmitRes2.status, 201);
  app2Attempt1 = await Application.findById(appSubmitRes2.body.data._id);
  assert.ok(app2Attempt1);

  await t.test('1. Automatic placement record creation on SELECTED status transition', async () => {
    // Advance Application 1 to SHORTLISTED first
    app1Attempt1.status = 'SHORTLISTED';
    await app1Attempt1.save();

    // Transition Application 1 from SHORTLISTED to SELECTED
    const res = await request(app)
      .patch(`/api/applications/${app1Attempt1._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        status: 'SELECTED',
        notes: 'Candidate cleared technical & HR rounds brilliantly.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'SELECTED');

    // Verify Placement record was automatically created
    const placement = await Placement.findOne({ applicationId: app1Attempt1._id });
    assert.ok(placement, 'Placement record must exist');
    assert.match(placement.placementId, /^PLAC-\d{4,}$/, 'placementId must match format PLAC-0001');
    assert.equal(placement.attemptNumber, 1);
    assert.equal(String(placement.studentId), String(student1._id));
    assert.equal(String(placement.companyId), String(company1._id));
    assert.equal(String(placement.jobId), String(job1._id));
    assert.equal(placement.status, 'SELECTED');

    // Verify snapshots
    assert.equal(placement.studentSnapshot.universityId, student1.universityId);
    assert.equal(placement.studentSnapshot.firstName, student1.firstName);
    assert.equal(placement.studentSnapshot.email, student1.email);
    assert.equal(String(placement.studentSnapshot.departmentId), String(dept1._id));
    assert.equal(placement.companySnapshot.companyName, company1.companyName);
    assert.equal(placement.jobSnapshot.title, job1.title);

    // Verify initial audit history
    assert.equal(placement.history.length, 1);
    assert.equal(placement.history[0].action, 'SELECTED');
    assert.equal(placement.history[0].newStatus, 'SELECTED');

    createdPlacement1 = placement;
  });

  await t.test('2. Duplicate prevention on repeated selection calls (idempotent)', async () => {
    const res = await request(app)
      .patch(`/api/applications/${app1Attempt1._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        status: 'SELECTED',
        notes: 'Repeated status update'
      });

    assert.equal(res.status, 200);

    const count = await Placement.countDocuments({ applicationId: app1Attempt1._id });
    assert.equal(count, 1, 'Only one placement record should exist per application attempt');
  });

  await t.test('3. Company extends employment offer (SELECTED -> OFFERED)', async () => {
    const deadline = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    const res = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/offer`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        offeredDesignation: 'Associate Software Engineer',
        salary: 850000,
        compensationDetails: { basic: 400000, hra: 200000, bonus: 250000 },
        offerLetterUrl: 'https://example.com/offers/PLAC-0001.pdf',
        offerDeadline: deadline,
        offerTerms: 'Standard probation of 6 months applicable.',
        note: 'Welcome to the team!'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'OFFERED');
    assert.equal(res.body.data.offeredDesignation, 'Associate Software Engineer');
    assert.equal(res.body.data.salary, 850000);
    assert.equal(res.body.data.studentResponse, 'PENDING');

    // Verify Notification to Student
    const notif = await Notification.findOne({
      recipientId: student1.userId,
      title: { $regex: /Job Offer Extended/i }
    });
    assert.ok(notif, 'Student notification must be dispatched when offer is issued');

    // Negative Test: Unauthorized Company cannot issue offer on another company\'s placement
    const unauthRes = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/offer`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({
        offeredDesignation: 'Hacker',
        salary: 100000
      });

    assert.equal(unauthRes.status, 403);
  });

  await t.test('4. Student accepts employment offer (OFFERED -> ACCEPTED)', async () => {
    // Student 1 accepts their offer
    const res = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/respond`)
      .set('Authorization', `Bearer ${sessionStudent1.token}`)
      .send({
        response: 'ACCEPTED',
        note: 'Thank you for this opportunity! I accept the offer.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'ACCEPTED');
    assert.equal(res.body.data.studentResponse, 'ACCEPTED');
    assert.ok(res.body.data.responseDate);
    assert.equal(res.body.data.studentResponseNote, 'Thank you for this opportunity! I accept the offer.');

    // Negative test: Another student cannot respond to Student 1's placement
    const unauthStudentRes = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/respond`)
      .set('Authorization', `Bearer ${sessionStudent2.token}`)
      .send({
        response: 'DECLINED'
      });
    assert.equal(unauthStudentRes.status, 403);
  });

  await t.test('5. Joining confirmation (ACCEPTED -> JOINED, actually placed metric)', async () => {
    const joiningDate = new Date().toISOString();

    const res = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/join`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        joiningDate,
        joiningLocation: 'Surat Tech Park, Campus 1',
        joiningDesignation: 'Associate Software Engineer',
        joiningNotes: 'Candidate completed induction and onboarding paperwork.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'JOINED');
    assert.equal(res.body.data.isJoined, true, 'isJoined must be true for reporting');
    assert.ok(res.body.data.joinedConfirmedAt);
    assert.equal(res.body.data.joiningLocation, 'Surat Tech Park, Campus 1');

    // Negative test: Cannot mark joined if status is not ACCEPTED (e.g. for Student 2 who is just selected)
    app2Attempt1.status = 'SHORTLISTED';
    await app2Attempt1.save();
    await request(app)
      .patch(`/api/applications/${app2Attempt1._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({ status: 'SELECTED' });

    const placement2 = await Placement.findOne({ applicationId: app2Attempt1._id });
    assert.ok(placement2);

    const invalidJoinRes = await request(app)
      .post(`/api/placements/${placement2._id}/join`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({ joiningDate });

    assert.equal(invalidJoinRes.status, 400);
    assert.equal(invalidJoinRes.body.error.code, 'INVALID_STATUS_FOR_JOINING');
  });

  await t.test('6. Candidate declines employment offer (OFFERED -> OFFER_DECLINED)', async () => {
    const placement2 = await Placement.findOne({ applicationId: app2Attempt1._id });

    // Issue offer for Student 2
    await request(app)
      .post(`/api/placements/${placement2._id}/offer`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        offeredDesignation: 'Junior Engineer',
        salary: 700000,
        offerDeadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString()
      });

    // Student 2 declines
    const res = await request(app)
      .post(`/api/placements/${placement2._id}/respond`)
      .set('Authorization', `Bearer ${sessionStudent2.token}`)
      .send({
        response: 'DECLINED',
        note: 'Decided to pursue Master of Technology full-time.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'OFFER_DECLINED');
    assert.equal(res.body.data.studentResponse, 'DECLINED');

    // Candidate cannot respond again once declined
    const reRes = await request(app)
      .post(`/api/placements/${placement2._id}/respond`)
      .set('Authorization', `Bearer ${sessionStudent2.token}`)
      .send({
        response: 'ACCEPTED'
      });
    assert.equal(reRes.status, 400);
  });

  await t.test('7. Offer deadline expiration prevents student response', async () => {
    // Create an application to test expired deadline
    const app3SubmitRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${sessionStudent1.token}`)
      .send({ jobId: job2._id });

    const app3 = await Application.findById(app3SubmitRes.body.data._id);
    app3.status = 'SHORTLISTED';
    await app3.save();

    await request(app)
      .patch(`/api/applications/${app3._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({ status: 'SELECTED' });

    const placement3 = await Placement.findOne({ applicationId: app3._id });

    // Extend offer with deadline in the past
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await request(app)
      .post(`/api/placements/${placement3._id}/offer`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({
        offeredDesignation: 'DevOps Intern',
        salary: 500000,
        offerDeadline: pastDate
      });

    // Student tries to accept -> 400 OFFER_DEADLINE_EXPIRED
    const resResp = await request(app)
      .post(`/api/placements/${placement3._id}/respond`)
      .set('Authorization', `Bearer ${sessionStudent1.token}`)
      .send({ response: 'ACCEPTED' });

    assert.equal(resResp.status, 400);
    assert.equal(resResp.body.error.code, 'OFFER_DEADLINE_EXPIRED');
  });

  await t.test('8. Offer revocation by company (OFFERED -> OFFER_REVOKED)', async () => {
    // Find an offer in OFFERED or create one
    const app4SubmitRes = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${sessionStudent2.token}`)
      .send({ jobId: job2._id });

    const app4 = await Application.findById(app4SubmitRes.body.data._id);
    app4.status = 'SHORTLISTED';
    await app4.save();

    await request(app)
      .patch(`/api/applications/${app4._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({ status: 'SELECTED' });

    const placement4 = await Placement.findOne({ applicationId: app4._id });

    await request(app)
      .post(`/api/placements/${placement4._id}/offer`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({
        offeredDesignation: 'Hardware Tester',
        salary: 600000
      });

    const res = await request(app)
      .post(`/api/placements/${placement4._id}/revoke`)
      .set('Authorization', `Bearer ${sessionCompany2.token}`)
      .send({
        revocationReason: 'Position closed due to organizational restructuring.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'OFFER_REVOKED');
    assert.equal(res.body.data.revocationReason, 'Position closed due to organizational restructuring.');
    assert.ok(res.body.data.revokedAt);

    // Negative test: Cannot revoke an offer for candidate who has already joined
    const cannotRevokeJoinedRes = await request(app)
      .post(`/api/placements/${createdPlacement1._id}/revoke`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({
        revocationReason: 'Too late'
      });

    assert.equal(cannotRevokeJoinedRes.status, 400);
    assert.equal(cannotRevokeJoinedRes.body.error.code, 'CANNOT_REVOKE_JOINED');
  });

  await t.test('9. Controlled administrative correction by Placement Head', async () => {
    const res = await request(app)
      .patch(`/api/placements/${createdPlacement1._id}/correction`)
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`)
      .send({
        salary: 900000,
        correctionReason: 'Performance incentive increment added upon graduation.'
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.salary, 900000);

    const historyLast = res.body.data.history[res.body.data.history.length - 1];
    assert.equal(historyLast.action, 'ADMIN_CORRECTION');
    assert.equal(historyLast.note, 'Performance incentive increment added upon graduation.');

    // Negative Test: Coordinator cannot perform admin correction
    const unauthCoordRes = await request(app)
      .patch(`/api/placements/${createdPlacement1._id}/correction`)
      .set('Authorization', `Bearer ${sessionCoordinatorDept1.token}`)
      .send({
        salary: 1000000,
        correctionReason: 'Unauthorized change'
      });

    assert.equal(unauthCoordRes.status, 403);
  });

  await t.test('10. RBAC scoping on placement retrieval and listings', async () => {
    // 10.1 Student can only see own placements
    const studentListRes = await request(app)
      .get('/api/placements')
      .set('Authorization', `Bearer ${sessionStudent1.token}`);

    assert.equal(studentListRes.status, 200);
    for (const item of studentListRes.body.data.items) {
      assert.equal(String(item.studentId._id || item.studentId), String(student1._id));
    }

    // 10.2 Student cannot access another student's placement by ID
    const placement2 = await Placement.findOne({ studentId: student2._id });
    const studentOtherRes = await request(app)
      .get(`/api/placements/${placement2._id}`)
      .set('Authorization', `Bearer ${sessionStudent1.token}`);
    assert.equal(studentOtherRes.status, 403);

    // 10.3 Company can only see its own placements
    const companyListRes = await request(app)
      .get('/api/placements')
      .set('Authorization', `Bearer ${sessionCompany1.token}`);

    assert.equal(companyListRes.status, 200);
    for (const item of companyListRes.body.data.items) {
      assert.equal(String(item.companyId._id || item.companyId), String(company1._id));
    }

    // 10.4 Placement Coordinator can only see records for their assigned department (CSE)
    const coordListRes = await request(app)
      .get('/api/placements')
      .set('Authorization', `Bearer ${sessionCoordinatorDept1.token}`);

    assert.equal(coordListRes.status, 200);
    for (const item of coordListRes.body.data.items) {
      assert.equal(String(item.studentSnapshot.departmentId), String(dept1._id));
    }

    // 10.5 Coordinator cannot access ECE student placement
    const coordOtherDeptRes = await request(app)
      .get(`/api/placements/${placement2._id}`)
      .set('Authorization', `Bearer ${sessionCoordinatorDept1.token}`);
    assert.equal(coordOtherDeptRes.status, 403);

    // 10.6 Placement Head can see all placements across the institution
    const headListRes = await request(app)
      .get('/api/placements')
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`);

    assert.equal(headListRes.status, 200);
    assert.ok(headListRes.body.data.total >= 2);
  });

  await t.test('11. Combined multi-criteria filtering, pagination, and statistics', async () => {
    const res = await request(app)
      .get('/api/placements')
      .query({
        status: 'JOINED',
        passingYear: 2026,
        page: 1,
        limit: 10
      })
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`);

    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.data.items));
    assert.equal(res.body.data.page, 1);
    assert.equal(res.body.data.limit, 10);
    assert.ok(res.body.data.statistics);
    assert.equal(typeof res.body.data.statistics.totalJoined, 'number');
    assert.ok(res.body.data.statistics.totalJoined >= 1);

    for (const item of res.body.data.items) {
      assert.equal(item.status, 'JOINED');
      assert.equal(item.studentSnapshot.passingYear, 2026);
    }
  });

  await t.test('12. CSV and Excel export functionality with formula injection protection', async () => {
    // 12.1 CSV Export by Placement Head
    const csvRes = await request(app)
      .get('/api/placements/export/csv')
      .query({ passingYear: 2026 })
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`);

    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers['content-type'], /text\/csv/);
    assert.match(csvRes.headers['content-disposition'], /attachment; filename="placements-export-/);
    assert.ok(csvRes.text.includes('Placement ID,Application ID,Attempt'));
    assert.ok(csvRes.text.includes('Aarohi Patel'));

    // 12.2 Excel Export by Placement Head
    const excelRes = await request(app)
      .get('/api/placements/export/excel')
      .query({ passingYear: 2026 })
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    assert.equal(excelRes.status, 200);
    assert.equal(
      excelRes.headers['content-type'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    assert.ok(Buffer.isBuffer(excelRes.body), 'Excel body must be a Buffer');
    assert.ok(excelRes.body.length > 0, 'Excel buffer must not be empty');

    // 12.3 Formula Injection Prevention
    // Create an application with a formula in student name to verify escape
    const formulaStudentSession = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT', { universityId: 'UNI-EVIL-01' });
    const formulaStudent = await Student.create({
      userId: formulaStudentSession.user._id,
      firstName: '=SUM(1+1)',
      lastName: '@cmd|"/C calc"!A0',
      universityId: 'UNI-EVIL-01',
      email: formulaStudentSession.user.email,
      mobileNumber: '+91 9999999999',
      departmentId: dept1._id,
      department: dept1.name,
      courseId: course1._id,
      branch: 'Computer Science and Engineering',
      semester: 8,
      passingYear: 2026,
      cgpa: 9.0,
      skills: ['Security'],
      resume: { url: '/uploads/resumes/evil.pdf', fileName: 'evil.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const evilAppSubmit = await request(app)
      .post('/api/applications')
      .set('Authorization', `Bearer ${formulaStudentSession.token}`)
      .send({ jobId: job1._id });

    const evilApp = await Application.findById(evilAppSubmit.body.data._id);
    evilApp.status = 'SHORTLISTED';
    await evilApp.save();

    await request(app)
      .patch(`/api/applications/${evilApp._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({ status: 'SELECTED' });

    const evilCsvRes = await request(app)
      .get('/api/placements/export/csv')
      .query({ search: 'UNI-EVIL-01' })
      .set('Authorization', `Bearer ${sessionPlacementHead.token}`);

    assert.equal(evilCsvRes.status, 200);
    // Formula triggers = and @ must be escaped with single quote '
    assert.ok(
      evilCsvRes.text.includes("'=SUM(1+1)") || evilCsvRes.text.includes("''=SUM(1+1)"),
      'Spreadsheet formula prefixes must be sanitized with leading single quote'
    );

    // 12.4 Negative Test: Student cannot export rosters
    const studentExportRes = await request(app)
      .get('/api/placements/export/csv')
      .set('Authorization', `Bearer ${sessionStudent1.token}`);
    assert.equal(studentExportRes.status, 403);

    // 12.5 Coordinator export is scoped to their department only
    const coordExportRes = await request(app)
      .get('/api/placements/export/csv')
      .set('Authorization', `Bearer ${sessionCoordinatorDept1.token}`);
    assert.equal(coordExportRes.status, 200);
    assert.ok(!coordExportRes.text.includes('Electronics and Communication'));
  });

  await t.test('13. Non-destructive multi-attempt support', async () => {
    // Advance job to round 2 or allow re-application
    // Directly submit attempt 2 for Student 1
    const evilApp2 = await Application.create({
      applicationId: 'APP-1001-A2',
      attemptNumber: 2,
      jobId: job1._id,
      studentId: student1._id,
      companyId: company1._id,
      status: 'SHORTLISTED',
      recruitmentRound: 2,
      resumeSnapshot: {
        url: '/uploads/resumes/aarohi2.pdf',
        fileName: 'aarohi2.pdf',
        source: 'PROFILE'
      },
      jobSnapshot: {
        title: job1.title,
        jobType: job1.jobType,
        workMode: job1.workMode,
        vacancies: job1.vacancies,
        deadline: job1.deadline,
        recruitmentRound: 2
      },
      eligibilitySnapshot: {
        isEligible: true
      }
    });

    // Company selects attempt 2
    await request(app)
      .patch(`/api/applications/${evilApp2._id}/status`)
      .set('Authorization', `Bearer ${sessionCompany1.token}`)
      .send({ status: 'SELECTED' });

    const placementAttempt2 = await Placement.findOne({ applicationId: evilApp2._id });
    assert.ok(placementAttempt2);
    assert.equal(placementAttempt2.attemptNumber, 2);

    // Verify attempt 1 placement is still intact and preserved
    const placementAttempt1 = await Placement.findOne({ applicationId: app1Attempt1._id });
    assert.ok(placementAttempt1);
    assert.equal(placementAttempt1.attemptNumber, 1);
    assert.notEqual(String(placementAttempt1._id), String(placementAttempt2._id));
  });
});
