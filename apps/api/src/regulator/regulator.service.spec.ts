import { ForbiddenException } from '@nestjs/common';
import { RegulatorService } from './regulator.service';
import { PrismaService } from '../prisma/prisma.service';

describe('RegulatorService access control', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    regulatorUser: { findUnique: jest.fn() },
    regulator: { findUnique: jest.fn(), create: jest.fn() },
    regulatorQuestion: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
    licensingPathway: { create: jest.fn() },
  } as unknown as PrismaService;
  const service = new RegulatorService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects regulator creation by non-admin users', async () => {
    await expect(
      service.createRegulator({ name: 'Board', country: 'Example' }, 'NURSE_STUDENT'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.regulator.create).not.toHaveBeenCalled();
  });

  it('rejects pathway changes by users who are not regulator members', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: 'NURSE_STUDENT' });
    (prisma.regulatorUser.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(
      service.createPathway('regulator-1', {
        country: 'Example',
        pathwayType: 'RN',
        title: 'Registration pathway',
        description: 'Pathway description',
        eligibility: [],
        steps: [],
        documents: [],
        fees: [],
      }, 'user-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.licensingPathway.create).not.toHaveBeenCalled();
  });

  it('allows pathway changes by an authorized regulator staff member', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: 'REGULATORY_BODY' });
    (prisma.regulatorUser.findUnique as jest.Mock).mockResolvedValue({ role: 'STAFF' });
    (prisma.licensingPathway.create as jest.Mock).mockResolvedValue({ id: 'pathway-1' });

    await expect(
      service.createPathway('regulator-1', {
        country: 'Example',
        pathwayType: 'RN',
        title: 'Registration pathway',
        description: 'Pathway description',
        eligibility: [],
        steps: [],
        documents: [],
        fees: [],
      }, 'user-1'),
    ).resolves.toEqual({ id: 'pathway-1' });
  });

  it('rejects official answers from users outside the regulator', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: 'NURSE_STUDENT' });
    (prisma.regulatorUser.findUnique as jest.Mock).mockResolvedValue(null);

    await expect(service.answerRegulatorQuestion('regulator-1', 'question-1', 'user-1', 'Official response'))
      .rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.regulatorQuestion.update).not.toHaveBeenCalled();
  });

  it('publishes an answer and marks the regulator question answered', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ role: 'REGULATORY_BODY' });
    (prisma.regulatorUser.findUnique as jest.Mock).mockResolvedValue({ role: 'STAFF' });
    (prisma.regulatorQuestion.findFirst as jest.Mock).mockResolvedValue({ id: 'question-1' });
    (prisma.regulatorQuestion.update as jest.Mock).mockResolvedValue({ id: 'question-1', status: 'ANSWERED' });
    (prisma.auditLog.create as jest.Mock).mockResolvedValue({ id: 'audit-1' });
    (prisma.$transaction as jest.Mock).mockImplementation((operation) => operation(prisma));

    await expect(service.answerRegulatorQuestion('regulator-1', 'question-1', 'user-1', ' Official response '))
      .resolves.toMatchObject({ status: 'ANSWERED' });
    expect(prisma.regulatorQuestion.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'question-1' },
      data: expect.objectContaining({ answer: 'Official response', status: 'ANSWERED' }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ userId: 'user-1', action: 'REGULATOR_QUESTION_ANSWERED', entityId: 'question-1' }),
    }));
  });

  it('rejects empty or oversized question submissions before persistence', async () => {
    await expect(service.submitRegulatorQuestion('regulator-1', 'user-1', '   '))
      .rejects.toThrow('Question must be between 1 and 2000 characters');
    await expect(service.submitRegulatorQuestion('regulator-1', 'user-1', 'q'.repeat(2001)))
      .rejects.toThrow('Question must be between 1 and 2000 characters');
    expect(prisma.regulatorQuestion.create).not.toHaveBeenCalled();
  });
});
