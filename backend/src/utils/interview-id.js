import { Interview } from '../models/interview.model.js';

export function formatInterviewId(sequenceNumber) {
  return `INT-${String(sequenceNumber).padStart(4, '0')}`;
}

export function parseInterviewIdSequence(interviewId) {
  if (!interviewId || typeof interviewId !== 'string') return 0;
  const match = interviewId.match(/^INT-(\d+)$/i);
  return match ? parseInt(match[1], 10) : 0;
}

export async function getNextCandidateInterviewId(session = null) {
  try {
    const pipeline = [
      { $match: { interviewId: { $regex: /^INT-\d+$/i } } },
      {
        $project: {
          num: {
            $toInt: {
              $arrayElemAt: [{ $split: ['$interviewId', '-'] }, 1]
            }
          }
        }
      },
      { $sort: { num: -1 } },
      { $limit: 1 }
    ];
    const agg = Interview.aggregate(pipeline);
    if (session) agg.session(session);
    const result = await agg.exec();
    const maxSeq = result.length > 0 && Number.isInteger(result[0].num) ? result[0].num : 0;
    return formatInterviewId(maxSeq + 1);
  } catch (_err) {
    const interviews = await Interview.find({ interviewId: { $regex: /^INT-\d+$/i } }, { interviewId: 1 }).lean();
    let max = 0;
    for (const it of interviews) {
      const seq = parseInterviewIdSequence(it.interviewId);
      if (seq > max) max = seq;
    }
    return formatInterviewId(max + 1);
  }
}

export async function executeWithInterviewIdRetry(actionFn, maxRetries = 5) {
  let attempt = 0;
  while (attempt < maxRetries) {
    try {
      return await actionFn();
    } catch (err) {
      const isDuplicateInterviewId =
        err.code === 11000 &&
        (err.keyPattern?.interviewId || (typeof err.message === 'string' && err.message.includes('interviewId')));
      if (isDuplicateInterviewId && attempt < maxRetries - 1) {
        attempt++;
        await new Promise((resolve) => setTimeout(resolve, 20 + Math.floor(Math.random() * 40)));
        continue;
      }
      throw err;
    }
  }
}
