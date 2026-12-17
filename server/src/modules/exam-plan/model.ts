import mongoose, { type InferSchemaType, type Types } from 'mongoose';

const ExamSchema = new mongoose.Schema({
  subject: { type: String, required: true, trim: true, maxlength: 80 },
  paper: { type: String, default: '', trim: true, maxlength: 120 },
  unitName: { type: String, default: '', trim: true, maxlength: 200 },
  topic: { type: String, default: '', trim: true, maxlength: 200 },
  // Calendar days and wall-clock times, not instants: 9:00 am in the hall is 9:00 am whatever the
  // clocks do between now and then.
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  durationMinutes: { type: Number, required: true, min: 10, max: 360 },
});

const ExamPlanSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    keyStage: { type: String, default: '' },
    exams: { type: [ExamSchema], default: [] },
  },
  { timestamps: true, collection: 'exam_plan_plans' },
);

export type ExamPlanDoc = InferSchemaType<typeof ExamPlanSchema> & { _id: Types.ObjectId };

export const ExamPlan = mongoose.model('ExamPlan', ExamPlanSchema);
