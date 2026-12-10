import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const placementHistorySchema = new Schema(
  {
    action: { type: String, required: true, trim: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    changedAt: { type: Date, default: Date.now },
    previousStatus: { type: String },
    newStatus: { type: String },
    note: { type: String, trim: true },
    details: { type: Schema.Types.Mixed }
  },
  { _id: false }
);

const studentSnapshotSchema = new Schema(
  {
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    universityId: { type: String, required: true, trim: true, uppercase: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    mobileNumber: { type: String, trim: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    department: { type: String, trim: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course' },
    branch: { type: String, trim: true },
    semester: { type: Number },
    passingYear: { type: Number },
    cgpa: { type: Number }
  },
  { _id: false }
);

const companySnapshotSchema = new Schema(
  {
    companyName: { type: String, required: true, trim: true },
    companyId: { type: String, trim: true },
    industryType: { type: String, trim: true },
    hrRecruiterName: { type: String, trim: true },
    email: { type: String, trim: true }
  },
  { _id: false }
);

const jobSnapshotSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    jobId: { type: String, trim: true },
    jobType: { type: String, trim: true },
    workMode: { type: String, trim: true },
    location: { type: String, trim: true },
    compensation: { type: Schema.Types.Mixed }
  },
  { _id: false }
);

const placementSchema = new Schema(
  {
    placementId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true
    },
    applicationId: {
      type: Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
      unique: true,
      index: true
    },
    attemptNumber: {
      type: Number,
      required: true,
      min: 1
    },
    jobId: {
      type: Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
      index: true
    },
    studentId: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
      index: true
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true
    },
    selectionDate: {
      type: Date,
      default: Date.now,
      required: true,
      index: true
    },
    status: {
      type: String,
      enum: [
        'SELECTED',
        'OFFERED',
        'ACCEPTED',
        'OFFER_DECLINED',
        'JOINED',
        'OFFER_REVOKED'
      ],
      default: 'SELECTED',
      required: true,
      index: true
    },
    studentSnapshot: {
      type: studentSnapshotSchema,
      required: true
    },
    companySnapshot: {
      type: companySnapshotSchema,
      required: true
    },
    jobSnapshot: {
      type: jobSnapshotSchema,
      required: true
    },
    // Offer details
    offerDate: {
      type: Date,
      default: null
    },
    offeredDesignation: {
      type: String,
      trim: true,
      default: null
    },
    salary: {
      type: Number,
      min: 0,
      default: null
    },
    compensationDetails: {
      type: Schema.Types.Mixed,
      default: null
    },
    offerLetterUrl: {
      type: String,
      trim: true,
      default: null
    },
    offerLetterFileName: {
      type: String,
      trim: true,
      default: null
    },
    offerLetterFileSize: {
      type: Number,
      default: null
    },
    offerDeadline: {
      type: Date,
      default: null
    },
    offerTerms: {
      type: String,
      trim: true,
      default: null
    },
    // Student response details
    studentResponse: {
      type: String,
      enum: ['PENDING', 'ACCEPTED', 'DECLINED'],
      default: 'PENDING'
    },
    responseDate: {
      type: Date,
      default: null
    },
    studentResponseNote: {
      type: String,
      trim: true,
      default: null
    },
    // Joining details
    joiningDate: {
      type: Date,
      default: null,
      index: true
    },
    joiningLocation: {
      type: String,
      trim: true,
      default: null
    },
    joiningDesignation: {
      type: String,
      trim: true,
      default: null
    },
    joiningNotes: {
      type: String,
      trim: true,
      default: null
    },
    isJoined: {
      type: Boolean,
      default: false,
      index: true
    },
    joinedConfirmedAt: {
      type: Date,
      default: null
    },
    joinedConfirmedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    // Offer revocation details
    revokedAt: {
      type: Date,
      default: null
    },
    revocationReason: {
      type: String,
      trim: true,
      default: null
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    history: [placementHistorySchema]
  },
  {
    collection: 'placements',
    timestamps: true
  }
);

// Query optimization indexes
placementSchema.index({ studentId: 1, createdAt: -1 });
placementSchema.index({ companyId: 1, status: 1 });
placementSchema.index({ jobId: 1, status: 1 });
placementSchema.index({ status: 1, selectionDate: -1 });
placementSchema.index({ 'studentSnapshot.departmentId': 1, status: 1 });
placementSchema.index({ 'studentSnapshot.courseId': 1 });
placementSchema.index({ 'studentSnapshot.passingYear': 1 });

export const Placement = model('Placement', placementSchema);
