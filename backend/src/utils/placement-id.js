import { Placement } from '../models/placement.model.js';

export function formatPlacementId(sequenceNumber) {
  return `PLAC-${String(sequenceNumber).padStart(4, '0')}`;
}

export function parsePlacementIdSequence(placementId) {
  if (!placementId || typeof placementId !== 'string') return 0;
  const match = placementId.match(/^PLAC-(\d+)$/i);
  return match ? parseInt(match[1], 10) : 0;
}

export async function getNextCandidatePlacementId(session = null) {
  try {
    const pipeline = [
      { $match: { placementId: { $regex: /^PLAC-\d+$/i } } },
      {
        $project: {
          num: {
            $toInt: {
              $arrayElemAt: [{ $split: ['$placementId', '-'] }, 1]
            }
          }
        }
      },
      { $sort: { num: -1 } },
      { $limit: 1 }
    ];
    const agg = Placement.aggregate(pipeline);
    if (session) agg.session(session);
    const result = await agg.exec();
    const maxSeq = result.length > 0 && Number.isInteger(result[0].num) ? result[0].num : 0;
    return formatPlacementId(maxSeq + 1);
  } catch (_err) {
    const placements = await Placement.find({ placementId: { $regex: /^PLAC-\d+$/i } }, { placementId: 1 }).lean();
    let max = 0;
    for (const p of placements) {
      const seq = parsePlacementIdSequence(p.placementId);
      if (seq > max) max = seq;
    }
    return formatPlacementId(max + 1);
  }
}

export async function executeWithPlacementIdRetry(actionFn, maxRetries = 5) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await actionFn();
    } catch (err) {
      const isDuplicatePlacementId =
        err.code === 11000 &&
        (err.keyPattern?.placementId || (typeof err.message === 'string' && err.message.includes('placementId')));
      if (isDuplicatePlacementId && attempt < maxRetries - 1) {
        attempt++;
        await new Promise((resolve) => setTimeout(resolve, 20 + Math.floor(Math.random() * 40)));
        continue;
      }
      throw err;
    }
  }
}
