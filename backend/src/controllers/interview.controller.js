import * as interviewService from '../services/interview.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { asyncHandler } from '../utils/async-handler.js';

export const schedule = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    201,
    await interviewService.scheduleInterview({
      auth: request.auth,
      body: response.locals.input?.body || request.body
    })
  )
);

export const createAssessment = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    201,
    await interviewService.createAssessmentActivity({
      auth: request.auth,
      body: response.locals.input?.body || request.body
    })
  )
);

export const list = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.listInterviews({
      auth: request.auth,
      query: response.locals.input?.query || request.query || {}
    })
  )
);

export const getById = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.getInterviewById({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id
    })
  )
);

export const reschedule = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.rescheduleInterview({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const cancel = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.cancelInterview({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const updateStatus = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.updateInterviewStatus({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const recordAttendance = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.recordAttendance({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const saveFeedback = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.saveFeedback({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const publishResult = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.publishResult({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const updateAssessment = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.updateAssessmentActivity({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const getHistory = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await interviewService.getCandidateInterviewHistory({
      auth: request.auth,
      applicationId: response.locals.input?.params?.applicationId || request.params.applicationId
    })
  )
);
