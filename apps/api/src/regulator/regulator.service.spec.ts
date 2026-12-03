import { ForbiddenException } from '@nestjs/common';
import { RegulatorService } from './regulator.service';
import { PrismaService } from '../prisma/prisma.service';

describe('RegulatorService access control', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    regulatorUser: { findUnique: jest.fn() },
    regulator: { findUnique: jest.fn(), create: jest.fn() },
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
});
