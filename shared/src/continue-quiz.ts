import { z } from 'zod';
import type { QuizQuestionDto } from './competitive.js';

/** Experimental practice flow, not proof of competitive eligibility. */
export type ContinueQuizDto = {
  attemptId: string;
  status: 'open' | 'passed' | 'failed' | 'expired';
  questionIndex: number;
  question: QuizQuestionDto | null;
  correctCount: number;
  requiredCorrect: number;
  expiresAt: string;
};
/** Receipt for a claimed practice quiz; it does not verify gameplay. */
export type ContinueQuizReceipt = { attemptId: string; consumed: true };
export const continueQuizAnswerSchema = z.object({
  questionIndex: z.number().int().min(0).max(2),
  optionIndex: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
}).strict();
export const continueQuizParamsSchema = z.object({ id: z.string().min(1).max(64), attemptId: z.string().min(1).max(64) });
