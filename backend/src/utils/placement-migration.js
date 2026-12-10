import { Application } from '../models/application.model.js';
import { Placement } from '../models/placement.model.js';
import { syncPlacementOnSelection } from '../services/placement.service.js';

/**
 * Safely backfills Placement records for any existing application in SELECTED status
 * that was selected prior to Phase 4 placement module implementation.
 * Idempotent and non-destructive: only creates placement records if one does not already exist.
 */
export async function migrateExistingSelectedApplications() {
  try {
    const selectedApplications = await Application.find({ status: 'SELECTED' });
    if (!selectedApplications || selectedApplications.length === 0) return;

    for (const app of selectedApplications) {
      const existing = await Placement.findOne({ applicationId: app._id });
      if (!existing) {
        const lastSelectedHistory = app.statusHistory?.slice().reverse().find((h) => h.newStatus === 'SELECTED');
        const actorId = lastSelectedHistory?.changedBy || null;
        const selectionDate = lastSelectedHistory?.changedAt || app.updatedAt || new Date();

        await syncPlacementOnSelection({
          application: app,
          actorId,
          selectionDate
        });
        console.info(`[PLACEMENT MIGRATION] Synchronized existing SELECTED application ${app.applicationId || app._id} into Placements collection.`);
      }
    }
  } catch (error) {
    console.error('Error migrating existing selected applications to placements:', error);
  }
}
