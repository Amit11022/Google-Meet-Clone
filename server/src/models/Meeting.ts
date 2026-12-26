import mongoose, { Schema, type Document } from 'mongoose';

export interface MeetingDocument extends Document {
  code: string;
  title: string;
  hostId: string;
  hostName: string;
  waitingRoomEnabled: boolean;
  maxParticipants: number;
  createdAt: Date;
  updatedAt: Date;
}

const MeetingSchema = new Schema<MeetingDocument>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    hostId: {
      type: String,
      required: true,
      index: true,
    },
    hostName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    waitingRoomEnabled: {
      type: Boolean,
      default: true,
    },
    maxParticipants: {
      type: Number,
      default: 6,
      min: 2,
      max: 12,
    },
  },
  { timestamps: true }
);

export const MeetingModel = mongoose.model<MeetingDocument>('Meeting', MeetingSchema);
