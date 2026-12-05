import mongoose from "mongoose";
import { SPORTS, SQUAD_STATUSES } from "../constants.js";

// A position stat, as saved with the squad.
const focusSchema = new mongoose.Schema(
  { key: String, average: { type: Number, default: null }, highlight: Boolean },
  { _id: false }
);

// A player's average, position and position stats as they were when the squad was last saved. null means no score.
const entrySchema = new mongoose.Schema(
  {
    player: { type: mongoose.Schema.Types.ObjectId, ref: "Player", required: true },
    average: { type: Number, default: null },
    position: { type: String },
    focus: { type: [focusSchema], default: [] },
  },
  { _id: false }
);

const squadSchema = new mongoose.Schema(
  {
    academyId: { type: mongoose.Schema.Types.ObjectId, ref: "Academy", required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    sport: { type: String, enum: SPORTS, required: true },
    status: { type: String, enum: SQUAD_STATUSES, default: "draft" },
    members: { type: [entrySchema], default: [] }, // never empty
    others: { type: [entrySchema], default: [] }, // the rest of the sport, so a player left out still sees their own average
  },
  { timestamps: true }
);

// One squad per sport per date, and one squad per player per date, both held by the database as well as the routes.
squadSchema.index({ academyId: 1, sport: 1, date: 1 }, { unique: true });
squadSchema.index({ academyId: 1, date: 1, "members.player": 1 }, { unique: true });

export default mongoose.models.Squad ?? mongoose.model("Squad", squadSchema);
