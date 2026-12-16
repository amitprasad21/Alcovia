import { BranchOperator, QuestionType } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { clockService } from './clock.service.js';

export interface AnswerMap {
  [questionKey: string]: string;
}

export function evaluateBranchRule(
  rule: { dependsOnQuestionKey: string; operator: BranchOperator; expectedValue: string },
  answers: AnswerMap,
): boolean {
  const actual = answers[rule.dependsOnQuestionKey];
  if (actual === undefined) return false;

  if (rule.operator === 'EQUALS') {
    return actual.toUpperCase() === rule.expectedValue.toUpperCase();
  }
  if (rule.operator === 'NOT_EQUALS') {
    return actual.toUpperCase() !== rule.expectedValue.toUpperCase();
  }
  if (rule.operator === 'IN') {
    const allowed = rule.expectedValue.split(',').map((s) => s.trim().toUpperCase());
    return allowed.includes(actual.toUpperCase());
  }
  return false;
}

export class QuestionService {
  async listQuestions(includeDisabled = true) {
    return prisma.question.findMany({
      where: includeDisabled ? undefined : { isEnabled: true },
      orderBy: { orderIndex: 'asc' },
      include: {
        options: { orderBy: { orderIndex: 'asc' } },
        branchingRules: true,
      },
    });
  }

  /**
   * Deterministically compute which enabled questions are eligible
   * given a student's saved answers. Never shows a question contradicted
   * by an earlier answer.
   */
  async getStudentQuestionFlow(studentId: string) {
    const [questions, savedAnswers] = await Promise.all([
      this.listQuestions(false),
      prisma.onboardingAnswer.findMany({ where: { studentId } }),
    ]);

    const answerMap: AnswerMap = {};
    for (const ans of savedAnswers) {
      answerMap[ans.questionKey] = ans.answerValue;
    }

    const visibleQuestions = questions.filter((q) => {
      if (q.branchingRules.length === 0) return true;
      // All branching rules on a question must be satisfied
      return q.branchingRules.every((rule) => evaluateBranchRule(rule, answerMap));
    });

    const nextUnanswered = visibleQuestions.find((q) => answerMap[q.key] === undefined) ?? null;

    return {
      questions: visibleQuestions,
      answers: answerMap,
      nextQuestion: nextUnanswered,
      isComplete: visibleQuestions.length > 0 && nextUnanswered === null,
    };
  }

  async submitAnswers(studentId: string, answers: Record<string, string>) {
    const now = await clockService.getNow();
    const questions = await this.listQuestions(false);
    const questionByKey = new Map(questions.map((q) => [q.key, q]));

    await prisma.$transaction(async (tx) => {
      for (const [key, value] of Object.entries(answers)) {
        const q = questionByKey.get(key);
        if (!q) continue;

        await tx.onboardingAnswer.upsert({
          where: { studentId_questionKey: { studentId, questionKey: key } },
          update: {
            questionId: q.id,
            questionVersion: q.version,
            answerValue: String(value),
            updatedAt: now,
          },
          create: {
            studentId,
            questionId: q.id,
            questionKey: key,
            questionVersion: q.version,
            answerValue: String(value),
            createdAt: now,
            updatedAt: now,
          },
        });
      }
    });

    const flow = await this.getStudentQuestionFlow(studentId);
    if (flow.isComplete) {
      await prisma.$transaction(async (tx) => {
        await tx.student.update({
          where: { id: studentId },
          data: {
            currentStage: 'ACTIVE',
            stageEnteredAt: now,
          },
        });
        await tx.onboardingProcess.update({
          where: { studentId },
          data: {
            stage: 'ACTIVE',
            adaptiveCompletedAt: now,
          },
        });
        await tx.activityEvent.create({
          data: {
            studentId,
            actorRole: 'STUDENT',
            eventType: 'ADAPTIVE_ONBOARDING_COMPLETED',
            title: 'Adaptive onboarding completed',
            description: 'Student completed personalized onboarding questions and is now ACTIVE.',
            createdAt: now,
          },
        });
      });
    }

    return flow;
  }

  async createQuestion(input: {
    key: string;
    prompt: string;
    helpText?: string;
    type: QuestionType;
    orderIndex: number;
    isEnabled?: boolean;
    options?: { label: string; value: string; orderIndex: number }[];
    branchingRules?: { dependsOnQuestionKey: string; operator: BranchOperator; expectedValue: string }[];
  }) {
    return prisma.question.create({
      data: {
        key: input.key,
        prompt: input.prompt,
        helpText: input.helpText,
        type: input.type,
        orderIndex: input.orderIndex,
        isEnabled: input.isEnabled ?? true,
        options: input.options?.length ? { create: input.options } : undefined,
        branchingRules: input.branchingRules?.length ? { create: input.branchingRules } : undefined,
      },
      include: { options: true, branchingRules: true },
    });
  }

  async updateQuestion(
    id: string,
    input: {
      prompt?: string;
      helpText?: string;
      type?: QuestionType;
      orderIndex?: number;
      isEnabled?: boolean;
      options?: { label: string; value: string; orderIndex: number }[];
      branchingRules?: { dependsOnQuestionKey: string; operator: BranchOperator; expectedValue: string }[];
    },
  ) {
    return prisma.$transaction(async (tx) => {
      if (input.options) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
      }
      if (input.branchingRules) {
        await tx.branchingRule.deleteMany({ where: { questionId: id } });
      }

      return tx.question.update({
        where: { id },
        data: {
          prompt: input.prompt,
          helpText: input.helpText,
          type: input.type,
          orderIndex: input.orderIndex,
          isEnabled: input.isEnabled,
          version: { increment: 1 },
          options: input.options ? { create: input.options } : undefined,
          branchingRules: input.branchingRules ? { create: input.branchingRules } : undefined,
        },
        include: { options: true, branchingRules: true },
      });
    });
  }
}

export const questionService = new QuestionService();
