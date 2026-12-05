import mongoose from "mongoose";
import { SPORTS } from "../constants.js";

const playerSchema = new mongoose.Schema(
  {
    academyId: { type: mongoose.Schema.Types.ObjectId, ref: "Academy", required: true, index: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 3, max: 100 },
    dateOfBirth: { type: String }, // optional YYYY-MM-DD. When set, the age is worked out from it. Never sent to a scout
    sport: { type: String, enum: SPORTS, required: true },
    position: { type: String }, // optional, one of POSITIONS[sport]. Set by the coach
    secondSport: { type: String, enum: SPORTS }, // optional, never the same as sport. Set by the coach
    secondPosition: { type: String }, // optional, one of POSITIONS[secondSport]
    // Optional profile (AGENTS.md §3). Missing means not set.
    photoUrl: { type: String },
    heightCm: { type: Number, min: 50, max: 250 },
    weightKg: { type: Number, min: 10, max: 250 },
    nationality: { type: String, trim: true },
  },
  { timestamps: true }
);

export default mongoose.models.Player ?? mongoose.model("Player", playerSchema);
