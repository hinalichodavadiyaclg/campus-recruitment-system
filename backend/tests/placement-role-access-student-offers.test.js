import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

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
  { Student },
  { Company },
  { Department },
  { Course },
  { Job },
  { Application },
  { Placement },
  { hashPassword },
  { createRawSessionToken, hashSessionToken },
  { ROLE_IDS, PERMISSION_IDS },
  { NAVIGATION_GROUPS, getVisibleNavGroups }
] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/database.js'),
  import('../src/seeders/seed.js'),
  import('../src/models/user.model.js'),
  import('../src/models/user-session.model.js'),
  import('../src/models/student.model.js'),
  import('../src/models/company.model.js'),
  import('../src/models/department.model.js'),
  import('../src/models/course.model.js'),
  import('../src/models/job.model.js'),
  import('../src/models/application.model.js'),
  import('../src/models/placement.model.js'),
  import('../src/utils/password.js'),
  import('../src/utils/session-token.js'),
  import('../src/utils/access-constants.js'),
  import('../../frontend/src/components/layout/navigationConfig.js')
]);

let mongo;
let app;

async function createAuthenticatedSession(roleId, userType = 'PLACEMENT', linkedCompanyId = null) {
  const ts = Date.now() + Math.floor(Math.random() * 1000000);
  const email = `test-${roleId.toLowerCase()}-${ts}@vvwu.ac.in`;
  const passwordHash = await hashPassword('Password!123456');

  const user = await User.create({
    email,
    passwordHash,
    userType,
    roleId,
    employeeId: userType === 'PLACEMENT' ? `EMP-${ts}` : undefined,
    universityId: userType === 'STUDENT' ? `U${ts}` : undefined,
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

  return {
    user,
    token: rawToken,
    authHeader: `Bearer ${rawToken}`
  };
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

test('PLACEMENT MODULE — ROLE ACCESS & STUDENT OFFER WORKFLOW SUITE', async (t) => {

  await t.test('1. Sidebar Navigation: Students see My Offers, NOT Placements; Staff/Company see Placements, NOT My Offers', async () => {
    // A. Student navigation check
    const studentUser = { userType: 'STUDENT', roleId: ROLE_IDS.STUDENT };
    const studentRole = { id: ROLE_IDS.STUDENT };
    const studentHas = (perm) => [PERMISSION_IDS.APPLICATION_READ, PERMISSION_IDS.JOB_READ].includes(perm);

    const studentGroups = getVisibleNavGroups(NAVIGATION_GROUPS, studentHas, {
      loading: false,
      user: studentUser,
      role: studentRole
    });

    const studentItems = studentGroups.flatMap(g => g.items);
    const studentHasPlacements = studentItems.some(i => i.id === 'nav-placements' || i.path === '/placements');
    const studentHasMyOffers = studentItems.some(i => i.id === 'nav-my-offers' || i.path === '/my-offers');

    assert.equal(studentHasPlacements, false, 'Student MUST NOT see Placements navigation item');
    assert.equal(studentHasMyOffers, true, 'Student MUST see My Offers navigation item');

    // B. Company recruiter navigation check
    const companyUser = { userType: 'COMPANY', roleId: ROLE_IDS.COMPANY };
    const companyRole = { id: ROLE_IDS.COMPANY };
    const companyHas = (perm) => [PERMISSION_IDS.APPLICATION_READ, PERMISSION_IDS.APPLICATION_UPDATE, PERMISSION_IDS.JOB_READ].includes(perm);

    const companyGroups = getVisibleNavGroups(NAVIGATION_GROUPS, companyHas, {
      loading: false,
      user: companyUser,
      role: companyRole
    });

    const companyItems = companyGroups.flatMap(g => g.items);
    assert.equal(companyItems.some(i => i.id === 'nav-placements'), true, 'Company MUST see Placements navigation item');
    assert.equal(companyItems.some(i => i.id === 'nav-my-offers'), false, 'Company MUST NOT see My Offers navigation item');

    // C. Placement Head navigation check
    const headUser = { userType: 'PLACEMENT', roleId: ROLE_IDS.PLACEMENT_HEAD };
    const headRole = { id: ROLE_IDS.PLACEMENT_HEAD };
    const headHas = () => true;

    const headGroups = getVisibleNavGroups(NAVIGATION_GROUPS, headHas, {
      loading: false,
      user: headUser,
      role: headRole
    });

    const headItems = headGroups.flatMap(g => g.items);
    assert.equal(headItems.some(i => i.id === 'nav-placements'), true, 'Placement Head MUST see Placements navigation item');
    assert.equal(headItems.some(i => i.id === 'nav-my-offers'), false, 'Placement Head MUST NOT see My Offers navigation item');
  });

  await t.test('2. Backend Data Isolation: Students only access own placement; direct export is forbidden', async () => {
    let dept = await Department.findOne({ code: 'CSE' });
    if (!dept) {
      dept = await Department.create({ name: 'Computer Science and Engineering', code: 'CSE', isActive: true });
    }
    let course = await Course.findOne({ code: 'BTCSE' });
    if (!course) {
      course = await Course.create({ name: 'B.Tech CSE', code: 'BTCSE', departmentId: dept._id, level: 'UNDERGRADUATE', isActive: true });
    }

    const comp = await Company.create({
      companyId: `COMP-ACC-${Date.now()}`,
      companyName: 'Access Test Technologies',
      industryType: 'IT',
      hrRecruiterName: 'Ananya Sharma',
      email: `hr-${Date.now()}@accesstest.com`,
      yearEstablished: 2021
    });

    const sessionCompany = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', comp._id);

    const sessionStudent1 = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT');
    const student1 = await Student.create({
      userId: sessionStudent1.user._id,
      universityId: 'U2026001',
      firstName: 'Pooja',
      lastName: 'Patel',
      email: sessionStudent1.user.email,
      mobileNumber: '+91 9876543210',
      branch: 'Computer Science and Engineering',
      departmentId: dept._id,
      department: dept.name,
      courseId: course._id,
      semester: 8,
      passingYear: 2026,
      cgpa: 9.1,
      backlogs: 0,
      skills: ['JavaScript', 'React'],
      resume: { url: '/uploads/resumes/pooja.pdf', fileName: 'pooja.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const sessionStudent2 = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT');
    const student2 = await Student.create({
      userId: sessionStudent2.user._id,
      universityId: 'U2026002',
      firstName: 'Riddhi',
      lastName: 'Shah',
      email: sessionStudent2.user.email,
      mobileNumber: '+91 9876543211',
      branch: 'Computer Science and Engineering',
      departmentId: dept._id,
      department: dept.name,
      courseId: course._id,
      semester: 8,
      passingYear: 2026,
      cgpa: 8.8,
      backlogs: 0,
      skills: ['Python', 'Django'],
      resume: { url: '/uploads/resumes/riddhi.pdf', fileName: 'riddhi.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const job = await Job.create({
      jobId: `JOB-ACC-${Date.now()}`,
      title: 'Software Engineer Trainee',
      companyId: comp._id,
      jobType: 'FULL_TIME',
      workMode: 'ON_SITE',
      location: 'Surat',
      vacancies: 5,
      description: 'Develop full stack web applications.',
      status: 'OPEN',
      createdBy: sessionCompany.user._id,
      eligibilityMode: 'ALL_STUDENTS',
      compensation: { baseSalary: 750000, maxSalary: 850000, currency: 'INR' },
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    // Student 1 applies
    const appRes1 = await request(app)
      .post('/api/applications')
      .set('Authorization', sessionStudent1.authHeader)
      .send({ jobId: job._id });
    assert.equal(appRes1.status, 201);

    // Student 2 applies
    const appRes2 = await request(app)
      .post('/api/applications')
      .set('Authorization', sessionStudent2.authHeader)
      .send({ jobId: job._id });
    assert.equal(appRes2.status, 201);

    // Company marks Student 1 as SHORTLISTED then SELECTED
    await request(app)
      .patch(`/api/applications/${appRes1.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SHORTLISTED', note: 'Shortlisted for offer.' });

    const selRes1 = await request(app)
      .patch(`/api/applications/${appRes1.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SELECTED', note: 'Selected for offer.' });
    assert.equal(selRes1.status, 200);

    // Company marks Student 2 as SHORTLISTED then SELECTED
    await request(app)
      .patch(`/api/applications/${appRes2.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SHORTLISTED', note: 'Shortlisted for offer.' });

    const selRes2 = await request(app)
      .patch(`/api/applications/${appRes2.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SELECTED', note: 'Selected for offer.' });
    assert.equal(selRes2.status, 200);

    const plac1 = await Placement.findOne({ applicationId: appRes1.body.data._id });
    const plac2 = await Placement.findOne({ applicationId: appRes2.body.data._id });
    assert.ok(plac1 && plac2);

    // Student 1 lists placements: gets ONLY plac1
    const listRes = await request(app)
      .get('/api/placements')
      .set('Authorization', sessionStudent1.authHeader);

    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.items.length, 1);
    assert.equal(listRes.body.data.items[0].placementId, plac1.placementId);

    // Student 1 cannot view Student 2's placement
    const otherRes = await request(app)
      .get(`/api/placements/${plac2._id}`)
      .set('Authorization', sessionStudent1.authHeader);
    assert.equal(otherRes.status, 403, 'Access to another candidate placement must return 403 Forbidden');

    // Student cannot export CSV or Excel
    const exportCsvRes = await request(app)
      .get('/api/placements/export/csv')
      .set('Authorization', sessionStudent1.authHeader);
    assert.equal(exportCsvRes.status, 403, 'Student cannot export placement CSV');

    const exportExcelRes = await request(app)
      .get('/api/placements/export/excel')
      .set('Authorization', sessionStudent1.authHeader);
    assert.equal(exportExcelRes.status, 403, 'Student cannot export placement Excel');
  });

  await t.test('3. Student Offer Workflow: View offer, Accept offer, and prevent multiple responses', async () => {
    let dept = await Department.findOne({ code: 'CSE' });
    let course = await Course.findOne({ code: 'BTCSE' });
    const comp = await Company.create({
      companyId: `COMP-RESP-${Date.now()}`,
      companyName: 'NexGen Cloud Systems',
      industryType: 'IT',
      hrRecruiterName: 'Rajesh Mehta',
      email: `hr-${Date.now()}@nexgen.com`,
      yearEstablished: 2020
    });

    const sessionCompany = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', comp._id);

    const sessionStudent = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT');
    const student = await Student.create({
      userId: sessionStudent.user._id,
      universityId: 'U2026010',
      firstName: 'Kavya',
      lastName: 'Desai',
      email: sessionStudent.user.email,
      mobileNumber: '+91 9876543212',
      branch: 'Computer Science and Engineering',
      departmentId: dept._id,
      department: dept.name,
      courseId: course._id,
      semester: 8,
      passingYear: 2026,
      cgpa: 9.3,
      backlogs: 0,
      skills: ['DevOps', 'Cloud'],
      resume: { url: '/uploads/resumes/kavya.pdf', fileName: 'kavya.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const job = await Job.create({
      jobId: `JOB-RESP-${Date.now()}`,
      title: 'Cloud DevOps Engineer',
      companyId: comp._id,
      jobType: 'FULL_TIME',
      workMode: 'HYBRID',
      location: 'Surat',
      vacancies: 3,
      description: 'Cloud and infrastructure deployment.',
      status: 'OPEN',
      createdBy: sessionCompany.user._id,
      eligibilityMode: 'ALL_STUDENTS',
      compensation: { baseSalary: 850000, maxSalary: 950000, currency: 'INR' },
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', sessionStudent.authHeader)
      .send({ jobId: job._id });
    assert.equal(appRes.status, 201);

    // Company marks student as SHORTLISTED then SELECTED
    await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SHORTLISTED', note: 'Shortlisted' });

    const selRes = await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SELECTED' });
    assert.equal(selRes.status, 200);

    const placement = await Placement.findOne({ applicationId: appRes.body.data._id });
    assert.ok(placement);

    // Company extends offer
    const offerRes = await request(app)
      .post(`/api/placements/${placement._id}/offer`)
      .set('Authorization', sessionCompany.authHeader)
      .send({
        offeredDesignation: 'Cloud Engineer Trainee',
        salary: 900000,
        offerDeadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        offerTerms: '3 months probationary period.'
      });
    assert.equal(offerRes.status, 200);
    assert.equal(offerRes.body.data.status, 'OFFERED');

    // Student accepts offer
    const acceptRes = await request(app)
      .post(`/api/placements/${placement._id}/respond`)
      .set('Authorization', sessionStudent.authHeader)
      .send({
        response: 'ACCEPTED',
        note: 'Thrilled to accept this opportunity! Looking forward to joining.'
      });

    assert.equal(acceptRes.status, 200);
    assert.equal(acceptRes.body.data.status, 'ACCEPTED');
    assert.equal(acceptRes.body.data.studentResponse, 'ACCEPTED');
    assert.equal(acceptRes.body.data.studentResponseNote, 'Thrilled to accept this opportunity! Looking forward to joining.');

    // Repeated response rejected (not in OFFERED status)
    const repeatRes = await request(app)
      .post(`/api/placements/${placement._id}/respond`)
      .set('Authorization', sessionStudent.authHeader)
      .send({ response: 'DECLINED' });

    assert.equal(repeatRes.status, 400);

    // Company confirms joining for the accepted candidate
    const joinRes = await request(app)
      .post(`/api/placements/${placement._id}/join`)
      .set('Authorization', sessionCompany.authHeader)
      .send({
        joiningDate: new Date().toISOString(),
        joiningLocation: 'Surat Tech Park'
      });

    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.data.status, 'JOINED');
    assert.equal(joinRes.body.data.isJoined, true);
  });

  await t.test('4. Recruitment Workflow Independence: Selection to Offer requires NO Interview record', async () => {
    let dept = await Department.findOne({ code: 'CSE' });
    let course = await Course.findOne({ code: 'BTCSE' });
    const comp = await Company.create({
      companyId: `COMP-NOINT-${Date.now()}`,
      companyName: 'Direct Recruit Solutions',
      industryType: 'IT',
      hrRecruiterName: 'Vikram Joshi',
      email: `hr-${Date.now()}@directrecruit.com`,
      yearEstablished: 2019
    });

    const sessionCompany = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', comp._id);

    const sessionStudent = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT');
    const student = await Student.create({
      userId: sessionStudent.user._id,
      universityId: 'U2026020',
      firstName: 'Tanvi',
      lastName: 'Mehta',
      email: sessionStudent.user.email,
      mobileNumber: '+91 9876543213',
      branch: 'Computer Science and Engineering',
      departmentId: dept._id,
      department: dept.name,
      courseId: course._id,
      semester: 8,
      passingYear: 2026,
      cgpa: 9.0,
      backlogs: 0,
      skills: ['Full Stack', 'Node.js'],
      resume: { url: '/uploads/resumes/tanvi.pdf', fileName: 'tanvi.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const job = await Job.create({
      jobId: `JOB-NOINT-${Date.now()}`,
      title: 'Full Stack Developer',
      companyId: comp._id,
      jobType: 'FULL_TIME',
      workMode: 'ON_SITE',
      location: 'Ahmedabad',
      vacancies: 4,
      description: 'End to end product engineering.',
      status: 'OPEN',
      createdBy: sessionCompany.user._id,
      eligibilityMode: 'ALL_STUDENTS',
      compensation: { baseSalary: 700000, maxSalary: 800000, currency: 'INR' },
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', sessionStudent.authHeader)
      .send({ jobId: job._id });
    assert.equal(appRes.status, 201);

    // Company marks candidate SHORTLISTED then directly to SELECTED (No Interview record created or queried)
    await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SHORTLISTED', note: 'Technical shortlist clearance' });

    const selectRes = await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({
        status: 'SELECTED',
        note: 'Direct selection based on technical profile clearance.'
      });

    assert.equal(selectRes.status, 200);
    assert.equal(selectRes.body.data.status, 'SELECTED');

    // Verify Placement record was auto-created in SELECTED status
    const placement = await Placement.findOne({ applicationId: appRes.body.data._id });
    assert.ok(placement, 'Placement record must be created without interview prerequisite');
    assert.equal(placement.status, 'SELECTED');

    // Company issues offer
    const offerRes = await request(app)
      .post(`/api/placements/${placement._id}/offer`)
      .set('Authorization', sessionCompany.authHeader)
      .send({
        offeredDesignation: 'Full Stack Engineer',
        salary: 750000,
        offerDeadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
        offerTerms: 'Standard 3-month probation period applies.'
      });

    assert.equal(offerRes.status, 200);
    assert.equal(offerRes.body.data.status, 'OFFERED');
    assert.equal(offerRes.body.data.salary, 750000);
  });

  await t.test('5. Direct Offer Letter Document Upload & Attachment Verification', async () => {
    let dept = await Department.findOne({ code: 'CSE' });
    let course = await Course.findOne({ code: 'BTCSE' });
    const comp = await Company.create({
      companyId: `COMP-UPL-${Date.now()}`,
      companyName: 'DocuSign Innovations',
      industryType: 'IT',
      hrRecruiterName: 'Pranav Shah',
      email: `hr-${Date.now()}@docusign.com`,
      yearEstablished: 2021
    });

    const sessionCompany = await createAuthenticatedSession(ROLE_IDS.COMPANY, 'COMPANY', comp._id);

    // 1. Upload valid PDF offer letter
    const fakePdfBuffer = Buffer.from('%PDF-1.4 Mock Offer Letter Content for Candidate');
    const uploadRes = await request(app)
      .post('/api/placements/upload-offer-letter')
      .set('Authorization', sessionCompany.authHeader)
      .attach('file', fakePdfBuffer, { filename: 'Official_Offer_Letter.pdf', contentType: 'application/pdf' });

    assert.equal(uploadRes.status, 201);
    assert.ok(uploadRes.body.data.url.startsWith('/uploads/offer-letters/'));
    assert.equal(uploadRes.body.data.fileName, 'Official_Offer_Letter.pdf');

    // 2. Reject invalid file extension (.exe)
    const badBuffer = Buffer.from('malicious content');
    const badRes = await request(app)
      .post('/api/placements/upload-offer-letter')
      .set('Authorization', sessionCompany.authHeader)
      .attach('file', badBuffer, { filename: 'exploit.exe', contentType: 'application/x-msdownload' });

    assert.equal(badRes.status, 400);

    // 3. Issue offer attaching the uploaded offer letter
    const sessionStudent = await createAuthenticatedSession(ROLE_IDS.STUDENT, 'STUDENT');
    const student = await Student.create({
      userId: sessionStudent.user._id,
      universityId: 'U2026030',
      firstName: 'Bhavna',
      lastName: 'Soni',
      email: sessionStudent.user.email,
      mobileNumber: '+91 9876543214',
      branch: 'Computer Science and Engineering',
      departmentId: dept._id,
      department: dept.name,
      courseId: course._id,
      semester: 8,
      passingYear: 2026,
      cgpa: 9.4,
      backlogs: 0,
      skills: ['Security', 'Cloud'],
      resume: { url: '/uploads/resumes/bhavna.pdf', fileName: 'bhavna.pdf' },
      certificates: [{ name: 'Naandi Training', issuingOrganization: 'Naandi', isNaandiTraining: true, isVerified: true }]
    });

    const job = await Job.create({
      jobId: `JOB-UPL-${Date.now()}`,
      title: 'Security Operations Engineer',
      companyId: comp._id,
      jobType: 'FULL_TIME',
      workMode: 'ON_SITE',
      location: 'Surat',
      vacancies: 2,
      description: 'Cybersecurity incident response.',
      status: 'OPEN',
      createdBy: sessionCompany.user._id,
      eligibilityMode: 'ALL_STUDENTS',
      compensation: { baseSalary: 800000, maxSalary: 900000, currency: 'INR' },
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    });

    const appRes = await request(app)
      .post('/api/applications')
      .set('Authorization', sessionStudent.authHeader)
      .send({ jobId: job._id });
    assert.equal(appRes.status, 201);

    await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SHORTLISTED', note: 'Shortlisted' });

    await request(app)
      .patch(`/api/applications/${appRes.body.data._id}/status`)
      .set('Authorization', sessionCompany.authHeader)
      .send({ status: 'SELECTED' });

    const placement = await Placement.findOne({ applicationId: appRes.body.data._id });
    assert.ok(placement);

    const issueRes = await request(app)
      .post(`/api/placements/${placement._id}/offer`)
      .set('Authorization', sessionCompany.authHeader)
      .send({
        offeredDesignation: 'Security Analyst',
        salary: 820000,
        offerLetterUrl: uploadRes.body.data.url,
        offerLetterFileName: uploadRes.body.data.fileName,
        offerLetterFileSize: uploadRes.body.data.fileSize,
        offerTerms: 'Sign NDA before joining.'
      });

    assert.equal(issueRes.status, 200);
    assert.equal(issueRes.body.data.offerLetterUrl, uploadRes.body.data.url);
    assert.equal(issueRes.body.data.offerLetterFileName, 'Official_Offer_Letter.pdf');
  });
});
