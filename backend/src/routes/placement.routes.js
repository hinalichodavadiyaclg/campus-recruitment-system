import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { Router } from 'express';
import * as placementController from '../controllers/placement.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizePermissions } from '../middleware/authorize.js';
import { PERMISSION_IDS } from '../utils/access-constants.js';
import { validate } from '../validators/request.validator.js';
import { AppError } from '../utils/app-error.js';
import {
  placementIssueOfferSchema,
  placementStudentResponseSchema,
  placementJoiningUpdateSchema,
  placementRevokeOfferSchema,
  placementAdminCorrectionSchema,
  placementListQuerySchema,
  placementExportQuerySchema,
  placementIdParamsSchema
} from '../validators/schemas.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const offerLettersDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'offer-letters');

const offerLetterStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(offerLettersDir, { recursive: true });
    cb(null, offerLettersDir);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `offer-letter-${uniqueSuffix}${ext || '.pdf'}`);
  }
});

const offerLetterUpload = multer({
  storage: offerLetterStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter(_req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const allowedExts = ['.pdf', '.doc', '.docx'];
    const allowedMimes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];
    if (allowedExts.includes(ext) || allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only PDF or Word documents (.pdf, .doc, .docx) are allowed for offer letters.'));
    }
  }
});

const handleOfferLetterUpload = (req, res, next) => {
  offerLetterUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(new AppError(400, 'FILE_TOO_LARGE', 'Offer letter file size exceeds maximum limit of 10MB.'));
        }
        return next(new AppError(400, 'UPLOAD_ERROR', err.message));
      }
      return next(err);
    }
    next();
  });
};

export const placementRoutes = Router();

placementRoutes.use(authenticate);

// 0. Upload Offer Letter Document (Company Recruiter, Placement Coordinator, Placement Head)
placementRoutes.post(
  '/upload-offer-letter',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  handleOfferLetterUpload,
  placementController.uploadOfferLetter
);

// 1. Export Placements (CSV & Excel) - Defined before /:id parameter route
placementRoutes.get(
  '/export/csv',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(placementExportQuerySchema),
  placementController.exportCsv
);

placementRoutes.get(
  '/export/excel',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(placementExportQuerySchema),
  placementController.exportExcel
);

// 2. List Placements with filters and pagination
placementRoutes.get(
  '/',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(placementListQuerySchema),
  placementController.list
);

// 3. Get Single Placement by ID (business ID or ObjectId)
placementRoutes.get(
  '/:id',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(placementIdParamsSchema),
  placementController.getById
);

// 4. Issue Employment Offer (Company or Placement Coordinator/Head)
placementRoutes.post(
  '/:id/offer',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(placementIssueOfferSchema),
  placementController.issueOffer
);

// 5. Student Responds to Offer (Accept or Decline)
placementRoutes.post(
  '/:id/respond',
  authorizePermissions(PERMISSION_IDS.APPLICATION_READ),
  validate(placementStudentResponseSchema),
  placementController.respondToOffer
);

// 6. Record Joining Confirmation (Company or Placement Coordinator/Head)
placementRoutes.post(
  '/:id/join',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(placementJoiningUpdateSchema),
  placementController.recordJoining
);

// 7. Revoke Offer (Company or Placement Head)
placementRoutes.post(
  '/:id/revoke',
  authorizePermissions(PERMISSION_IDS.APPLICATION_UPDATE),
  validate(placementRevokeOfferSchema),
  placementController.revokeOffer
);

// 8. Controlled Administrative Correction (Placement Head or Super Admin)
placementRoutes.patch(
  '/:id/correction',
  authorizePermissions(PERMISSION_IDS.APPLICATION_MANAGE),
  validate(placementAdminCorrectionSchema),
  placementController.adminCorrection
);
