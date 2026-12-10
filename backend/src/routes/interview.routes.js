import { Router } from 'express';
import * as interviewController from '../controllers/interview.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizePermissions } from '../middleware/authorize.js';
import { PERMISSION_IDS } from '../utils/access-constants.js';
import { validate } from '../validators/request.validator.js';
import {
  interviewCreateSchema,
  interviewRescheduleSchema,
  interviewCancelSchema,
  interviewStatusUpdateSchema,
  interviewAttendanceSchema,
  interviewFeedbackSchema,
  interviewPublishResultSchema,
  assessmentCreateSchema,
  assessmentUpdateSchema,
  interviewListQuerySchema,
  interviewIdParamsSchema,
  applicationIdHistoryParamsSchema
} from '../validators/schemas.js';

export const interviewRoutes = Router();

interviewRoutes.use(authenticate);

// 1. Create Interview Round
interviewRoutes.post(
  '/',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewCreateSchema),
  interviewController.schedule
);

// 2. Create Assessment Activity
interviewRoutes.post(
  '/assessment',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(assessmentCreateSchema),
  interviewController.createAssessment
);

// 3. List Interviews
interviewRoutes.get(
  '/',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(interviewListQuerySchema),
  interviewController.list
);

// 4. Candidate Interview History
interviewRoutes.get(
  '/history/:applicationId',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(applicationIdHistoryParamsSchema),
  interviewController.getHistory
);

interviewRoutes.get(
  '/candidate/:applicationId',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(applicationIdHistoryParamsSchema),
  interviewController.getHistory
);

// 5. Get Interview Details
interviewRoutes.get(
  '/:id',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(interviewIdParamsSchema),
  interviewController.getById
);

// 6. Reschedule Interview (support both POST and PATCH)
interviewRoutes.post(
  '/:id/reschedule',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewRescheduleSchema),
  interviewController.reschedule
);
interviewRoutes.patch(
  '/:id/reschedule',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewRescheduleSchema),
  interviewController.reschedule
);

// 7. Cancel Interview (support both POST and PATCH)
interviewRoutes.post(
  '/:id/cancel',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewCancelSchema),
  interviewController.cancel
);
interviewRoutes.patch(
  '/:id/cancel',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewCancelSchema),
  interviewController.cancel
);

// 8. Update Interview Status
interviewRoutes.patch(
  '/:id/status',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewStatusUpdateSchema),
  interviewController.updateStatus
);

// 9. Record Attendance
interviewRoutes.patch(
  '/:id/attendance',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewAttendanceSchema),
  interviewController.recordAttendance
);

// 10. Save Feedback (support both POST and PATCH)
interviewRoutes.post(
  '/:id/feedback',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewFeedbackSchema),
  interviewController.saveFeedback
);
interviewRoutes.patch(
  '/:id/feedback',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewFeedbackSchema),
  interviewController.saveFeedback
);

// 11. Publish Result (support both POST and PATCH)
interviewRoutes.post(
  '/:id/publish-result',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewPublishResultSchema),
  interviewController.publishResult
);
interviewRoutes.patch(
  '/:id/publish-result',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(interviewPublishResultSchema),
  interviewController.publishResult
);

// 12. Update Assessment Activity (support both PATCH and PUT)
interviewRoutes.patch(
  '/:id/assessment',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(assessmentUpdateSchema),
  interviewController.updateAssessment
);
interviewRoutes.put(
  '/:id/assessment',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(assessmentUpdateSchema),
  interviewController.updateAssessment
);
