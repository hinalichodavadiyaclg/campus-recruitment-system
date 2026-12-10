import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const interviewSchema = new Schema(
  {
    interviewId: {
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
    pipelineVersion: {
      type: Number,
      required: true,
      default: 1
    },
    pipelineStageId: {
      type: String,
      required: true,
      trim: true
    },
    roundNumber: {
      type: Number,
      required: true,
      min: 1
    },
    roundName: {
      type: String,
      required: true,
      trim: true
    },
    interviewType: {
      type: String,
      enum: ['ONLINE', 'OFFLINE'],
      required: true,
      default: 'ONLINE'
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 1,
      default: 30
    },
    meetingLink: {
      type: String,
      trim: true,
      default: null
    },
    venue: {
      type: String,
      trim: true,
      default: null
    },
    instructions: {
      type: String,
      trim: true,
      default: ''
    },
    interviewerName: {
      type: String,
      trim: true,
      default: null
    },
    interviewerDesignation: {
      type: String,
      trim: true,
      default: null
    },
    status: {
      type: String,
      enum: [
        'SCHEDULED',
        'COMPLETED',
        'CANCELLED',
        'RESCHEDULED',
        'CANDIDATE_ABSENT',
        'PENDING_FEEDBACK'
      ],
      default: 'SCHEDULED',
      required: true,
      index: true
    },
    attendance: {
      type: String,
      enum: ['PRESENT', 'ABSENT', 'UNMARKED'],
      default: 'UNMARKED'
    },
    feedback: {
      type: String,
      trim: true,
      default: ''
    },
    feedbackRating: {
      type: Number,
      min: 1,
      max: 5,
      default: null
    },
    feedbackNotes: {
      type: String,
      trim: true,
      default: ''
    },
    result: {
      type: String,
      enum: ['PENDING', 'QUALIFIED', 'DISQUALIFIED', 'PASSED', 'FAILED', 'ON_HOLD'],
      default: 'PENDING',
      index: true
    },
    isResultPublished: {
      type: Boolean,
      default: false,
      index: true
    },
    resultPublishedAt: {
      type: Date,
      default: null
    },
    rescheduledFrom: {
      type: Date,
      default: null
    },
    rescheduleReason: {
      type: String,
      trim: true,
      default: null
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: null
    },
    cancelledAt: {
      type: Date,
      default: null
    },
    // Assessment Activity Support
    activityCategory: {
      type: String,
      enum: ['INTERVIEW', 'ASSESSMENT'],
      default: 'INTERVIEW',
      index: true
    },
    assessmentTitle: {
      type: String,
      trim: true,
      default: null
    },
    assessmentType: {
      type: String,
      enum: [
        'APTITUDE',
        'WRITTEN',
        'PRACTICAL',
        'CODING',
        'BUSINESS_CASE',
        'SUBJECT_KNOWLEDGE'
      ],
      default: null
    },
    externalUrl: {
      type: String,
      trim: true,
      default: null
    },
    maxMarks: {
      type: Number,
      min: 0,
      default: null
    },
    obtainedMarks: {
      type: Number,
      min: 0,
      default: null
    },
    assessmentCompletionStatus: {
      type: String,
      enum: ['PENDING', 'SUBMITTED', 'EVALUATED', 'MISSED'],
      default: 'PENDING'
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    collection: 'interviews',
    timestamps: true
  }
);

// Guarantee unique round number per application attempt
interviewSchema.index(
  { applicationId: 1, roundNumber: 1 },
  { unique: true, name: 'uniq_round_per_application_attempt' }
);

// Query optimization indexes
interviewSchema.index({ studentId: 1, scheduledAt: -1 });
interviewSchema.index({ companyId: 1, status: 1 });
interviewSchema.index({ jobId: 1, status: 1 });
interviewSchema.index({ applicationId: 1, createdAt: 1 });
interviewSchema.index({ status: 1, scheduledAt: 1 });
interviewSchema.index({ activityCategory: 1, status: 1 });

export const Interview = model('Interview', interviewSchema);
