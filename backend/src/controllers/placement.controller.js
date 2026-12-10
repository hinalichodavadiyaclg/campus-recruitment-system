import * as placementService from '../services/placement.service.js';
import { sendSuccess } from '../utils/api-response.js';
import { asyncHandler } from '../utils/async-handler.js';
import { AppError } from '../utils/app-error.js';

export const uploadOfferLetter = asyncHandler(async (request, response) => {
  if (!request.file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please select an offer letter document (.pdf, .doc, .docx) to upload.');
  }
  const fileUrl = `/uploads/offer-letters/${request.file.filename}`;
  sendSuccess(response, 201, {
    url: fileUrl,
    fileName: request.file.originalname,
    fileSize: request.file.size
  });
});

export const list = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.listPlacements({
      auth: request.auth,
      query: response.locals.input?.query || request.query || {}
    })
  )
);

export const getById = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.getPlacementById({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id
    })
  )
);

export const issueOffer = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.issueOffer({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const respondToOffer = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.respondToOffer({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const recordJoining = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.recordJoining({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const revokeOffer = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.revokeOffer({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const adminCorrection = asyncHandler(async (request, response) =>
  sendSuccess(
    response,
    200,
    await placementService.adminCorrection({
      auth: request.auth,
      id: response.locals.input?.params?.id || request.params.id,
      body: response.locals.input?.body || request.body
    })
  )
);

export const exportCsv = asyncHandler(async (request, response) => {
  const exportResult = await placementService.exportPlacements({
    auth: request.auth,
    query: response.locals.input?.query || request.query || {},
    format: 'csv'
  });

  response.setHeader('Content-Type', exportResult.contentType);
  response.setHeader('Content-Disposition', `attachment; filename="${exportResult.fileName}"`);
  return response.status(200).send(exportResult.data);
});

export const exportExcel = asyncHandler(async (request, response) => {
  const exportResult = await placementService.exportPlacements({
    auth: request.auth,
    query: response.locals.input?.query || request.query || {},
    format: 'excel'
  });

  response.setHeader('Content-Type', exportResult.contentType);
  response.setHeader('Content-Disposition', `attachment; filename="${exportResult.fileName}"`);
  return response.status(200).send(exportResult.data);
});
