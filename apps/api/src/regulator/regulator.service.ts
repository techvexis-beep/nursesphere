import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRegulatorDto, UpdateRegulatorDto, VerifyRegulatorDto, CreatePathwayDto, UpdatePathwayDto, CreateAnnouncementDto, UpdateAnnouncementDto, CreateFAQDto, UpdateFAQDto } from './dto/regulator.dto';

const QUESTION_MAX_LENGTH = 2000;
const ANSWER_MAX_LENGTH = 5000;

@Injectable()
export class RegulatorService {
  constructor(private prisma: PrismaService) {}

  private async assertRegulatorMembership(regulatorId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (user?.role === 'ADMIN') return;

    const membership = await this.prisma.regulatorUser.findUnique({
      where: { regulatorId_userId: { regulatorId, userId } },
      select: { role: true },
    });

    if (!membership) {
      throw new ForbiddenException('You do not have access to this regulator');
    }

    return membership;
  }

  private async assertRegulatorEditor(regulatorId: string, userId: string) {
    const membership = await this.assertRegulatorMembership(regulatorId, userId);
    if (membership && !['OWNER', 'ADMIN', 'EDITOR', 'STAFF'].includes(membership.role)) {
      throw new ForbiddenException('You do not have permission to manage this regulator');
    }
  }

  async assertCanViewRegulator(id: string, userId: string) {
    await this.assertRegulatorMembership(id, userId);
  }

  async getMyRegulators(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    if (user?.role === 'ADMIN') {
      return this.prisma.regulator.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, country: true, region: true, isVerified: true },
      });
    }

    const memberships = await this.prisma.regulatorUser.findMany({
      where: { userId },
      include: {
        regulator: { select: { id: true, name: true, country: true, region: true, isVerified: true } },
      },
      orderBy: { regulator: { name: 'asc' } },
    });
    return memberships.map(({ role, regulator }) => ({ ...regulator, membershipRole: role }));
  }

  async getDashboard(regulatorId: string, userId: string) {
    await this.assertCanViewRegulator(regulatorId, userId);
    const since = new Date();
    since.setDate(since.getDate() - 30);

    const [regulator, trackedNurses, newTrackers, pendingQuestions, publishedAnnouncements, activePathways, publishedFAQs, analytics, questions, announcements, pathways, faqs] = await Promise.all([
      this.prisma.regulator.findUnique({ where: { id: regulatorId }, select: { id: true, name: true, slug: true, country: true, region: true, isVerified: true } }),
      this.prisma.userRegulatorTracking.count({ where: { regulatorId, isActive: true } }),
      this.prisma.userRegulatorTracking.count({ where: { regulatorId, isActive: true, createdAt: { gte: since } } }),
      this.prisma.regulatorQuestion.count({ where: { regulatorId, status: 'PENDING' } }),
      this.prisma.regulatorAnnouncement.count({ where: { regulatorId, isPublished: true } }),
      this.prisma.licensingPathway.count({ where: { regulatorId, isActive: true } }),
      this.prisma.regulatorFAQ.count({ where: { regulatorId, isPublished: true } }),
      this.prisma.regulatorAnalytics.findMany({ where: { regulatorId, date: { gte: since } }, orderBy: { date: 'asc' }, take: 30, select: { date: true, activeNurses: true, profileViews: true, pathwayViews: true, faqViews: true } }),
      this.prisma.regulatorQuestion.findMany({ where: { regulatorId, status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 5, select: { id: true, question: true, createdAt: true } }),
      this.prisma.regulatorAnnouncement.findMany({ where: { regulatorId }, orderBy: { updatedAt: 'desc' }, take: 3, select: { id: true, title: true, isPublished: true, updatedAt: true } }),
      this.prisma.licensingPathway.findMany({ where: { regulatorId }, orderBy: { updatedAt: 'desc' }, take: 3, select: { id: true, title: true, isActive: true, updatedAt: true } }),
      this.prisma.regulatorFAQ.findMany({ where: { regulatorId }, orderBy: { updatedAt: 'desc' }, take: 3, select: { id: true, question: true, isPublished: true, updatedAt: true } }),
    ]);

    if (!regulator) throw new NotFoundException('Regulator not found');
    const activity = [
      ...announcements.map((item) => ({ id: item.id, type: 'announcement', title: item.title, isPublished: item.isPublished, updatedAt: item.updatedAt })),
      ...pathways.map((item) => ({ id: item.id, type: 'pathway', title: item.title, isPublished: item.isActive, updatedAt: item.updatedAt })),
      ...faqs.map((item) => ({ id: item.id, type: 'faq', title: item.question, isPublished: item.isPublished, updatedAt: item.updatedAt })),
    ].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, 6);

    return {
      regulator,
      stats: { trackedNurses, newTrackers, pendingQuestions, publishedAnnouncements, activePathways, publishedFAQs },
      analytics,
      questions,
      activity,
    };
  }

  async getRegulatorQuestions(regulatorId: string, userId: string, status?: string) {
    await this.assertCanViewRegulator(regulatorId, userId);
    return this.prisma.regulatorQuestion.findMany({
      where: { regulatorId, ...(status ? { status } : {}) },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      take: 100,
      select: { id: true, question: true, answer: true, status: true, createdAt: true, answeredAt: true },
    });
  }

  async getMyRegulatorQuestions(regulatorId: string, userId: string) {
    return this.prisma.regulatorQuestion.findMany({
      where: { regulatorId, userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, question: true, answer: true, status: true, createdAt: true, answeredAt: true },
    });
  }

  async submitRegulatorQuestion(regulatorId: string, userId: string, question: string) {
    const normalized = question?.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!normalized || normalized.length > QUESTION_MAX_LENGTH) {
      throw new BadRequestException(`Question must be between 1 and ${QUESTION_MAX_LENGTH} characters`);
    }
    const regulator = await this.prisma.regulator.findUnique({ where: { id: regulatorId }, select: { id: true } });
    if (!regulator) throw new NotFoundException('Regulator not found');
    return this.prisma.regulatorQuestion.create({
      data: { regulatorId, userId, question: normalized },
      select: { id: true, question: true, status: true, createdAt: true },
    });
  }

  async answerRegulatorQuestion(regulatorId: string, questionId: string, userId: string, answer: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const normalized = answer?.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!normalized || normalized.length > ANSWER_MAX_LENGTH) {
      throw new BadRequestException(`Answer must be between 1 and ${ANSWER_MAX_LENGTH} characters`);
    }
    const question = await this.prisma.regulatorQuestion.findFirst({ where: { id: questionId, regulatorId } });
    if (!question) throw new NotFoundException('Question not found');
    return this.prisma.$transaction(async (transaction) => {
      const answered = await transaction.regulatorQuestion.update({
        where: { id: questionId },
        data: { answer: normalized, status: 'ANSWERED', answeredAt: new Date() },
        select: { id: true, question: true, answer: true, status: true, createdAt: true, answeredAt: true },
      });
      await transaction.auditLog.create({
        data: {
          userId,
          action: 'REGULATOR_QUESTION_ANSWERED',
          entity: 'RegulatorQuestion',
          entityId: questionId,
          details: JSON.stringify({ regulatorId }),
        },
      });
      return answered;
    });
  }

  private async assertPlatformAdmin(role: string) {
    if (role !== 'ADMIN') {
      throw new ForbiddenException('Only platform administrators can perform this action');
    }
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
  }

  async findAllRegulators(country?: string) {
    const where = country ? { country, isVerified: true } : { isVerified: true };
    return this.prisma.regulator.findMany({
      where,
      include: {
        _count: {
          select: {
            announcements: { where: { isPublished: true } },
            pathways: { where: { isActive: true } },
            faqs: { where: { isPublished: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findRegulatorBySlug(slug: string) {
    const regulator = await this.prisma.regulator.findUnique({
      where: { slug },
      include: {
        announcements: {
          where: { isPublished: true },
          orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
          take: 10,
        },
        pathways: { where: { isActive: true } },
        faqs: { where: { isPublished: true } },
        _count: {
          select: {
            liveSessions: { where: { status: 'SCHEDULED' } },
          },
        },
      },
    });
    
    if (!regulator) {
      throw new NotFoundException('Regulator not found');
    }
    
    // Increment profile view
    await this.prisma.regulator.update({
      where: { id: regulator.id },
      data: {},
    });
    
    return regulator;
  }

  async findRegulatorById(id: string) {
    const regulator = await this.prisma.regulator.findUnique({
      where: { id },
      include: {
        users: {
          include: { user: { select: { id: true, firstName: true, lastName: true, avatar: true } } },
        },
        _count: {
          select: {
            announcements: true,
            pathways: true,
            faqs: true,
          },
        },
      },
    });
    
    if (!regulator) {
      throw new NotFoundException('Regulator not found');
    }
    
    return regulator;
  }

  async createRegulator(dto: CreateRegulatorDto, role: string) {
    await this.assertPlatformAdmin(role);
    const slug = this.slugify(dto.name);
    
    // Check if slug exists
    const existing = await this.prisma.regulator.findUnique({ where: { slug } });
    if (existing) {
      throw new BadRequestException('A regulator with this name already exists');
    }
    
    return this.prisma.regulator.create({
      data: {
        name: dto.name,
        slug,
        country: dto.country,
        region: dto.region,
        logo: dto.logo,
        website: dto.website,
        description: dto.description,
        contactEmail: dto.contactEmail,
        phone: dto.phone,
        address: dto.address,
        isVerified: false,
      },
    });
  }

  async updateRegulator(id: string, dto: UpdateRegulatorDto, userId: string) {
    await this.assertRegulatorEditor(id, userId);
    const regulator = await this.findRegulatorById(id);
    
    return this.prisma.regulator.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.name && { slug: this.slugify(dto.name) }),
      },
    });
  }

  async verifyRegulator(id: string, dto: VerifyRegulatorDto, role: string) {
    await this.assertPlatformAdmin(role);
    const regulator = await this.findRegulatorById(id);
    
    return this.prisma.regulator.update({
      where: { id },
      data: {
        isVerified: dto.verified,
        verifiedAt: dto.verified ? new Date() : null,
      },
    });
  }

  // Licensing Pathways
  async findPathways(regulatorId: string, country?: string) {
    const where: any = { regulatorId, isActive: true };
    if (country) where.country = country;
    
    return this.prisma.licensingPathway.findMany({
      where,
      orderBy: { title: 'asc' },
    });
  }

  async findPathwayById(id: string) {
    const pathway = await this.prisma.licensingPathway.findUnique({
      where: { id },
      include: { regulator: true },
    });
    
    if (!pathway) {
      throw new NotFoundException('Pathway not found');
    }
    
    return pathway;
  }

  async createPathway(regulatorId: string, dto: CreatePathwayDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    return this.prisma.licensingPathway.create({
      data: {
        regulatorId,
        country: dto.country,
        pathwayType: dto.pathwayType,
        title: dto.title,
        description: dto.description,
        eligibility: JSON.stringify(dto.eligibility),
        steps: JSON.stringify(dto.steps),
        documents: JSON.stringify(dto.documents),
        fees: JSON.stringify(dto.fees),
        timeline: dto.timeline,
        examRequired: dto.examRequired,
        examName: dto.examName,
        englishRequired: dto.englishRequired,
        englishTests: dto.englishTests ? JSON.stringify(dto.englishTests) : null,
      },
    });
  }

  async updatePathway(regulatorId: string, pathwayId: string, dto: UpdatePathwayDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const pathway = await this.prisma.licensingPathway.findFirst({
      where: { id: pathwayId, regulatorId },
    });
    
    if (!pathway) {
      throw new NotFoundException('Pathway not found');
    }
    
    const updateData: any = { ...dto };
    if (dto.eligibility) updateData.eligibility = JSON.stringify(dto.eligibility);
    if (dto.steps) updateData.steps = JSON.stringify(dto.steps);
    if (dto.documents) updateData.documents = JSON.stringify(dto.documents);
    if (dto.fees) updateData.fees = JSON.stringify(dto.fees);
    if (dto.englishTests) updateData.englishTests = JSON.stringify(dto.englishTests);
    
    return this.prisma.licensingPathway.update({
      where: { id: pathwayId },
      data: updateData,
    });
  }

  async deletePathway(regulatorId: string, pathwayId: string, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const pathway = await this.prisma.licensingPathway.findFirst({
      where: { id: pathwayId, regulatorId },
    });
    
    if (!pathway) {
      throw new NotFoundException('Pathway not found');
    }
    
    return this.prisma.licensingPathway.update({
      where: { id: pathwayId },
      data: { isActive: false },
    });
  }

  // Announcements
  async findAnnouncements(regulatorId: string) {
    return this.prisma.regulatorAnnouncement.findMany({
      where: { regulatorId, isPublished: true },
      orderBy: [{ isPinned: 'desc' }, { publishedAt: 'desc' }],
    });
  }

  async createAnnouncement(regulatorId: string, dto: CreateAnnouncementDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    return this.prisma.regulatorAnnouncement.create({
      data: {
        regulatorId,
        title: dto.title,
        content: dto.content,
        category: dto.category || 'LICENSING',
        priority: dto.priority || 'NORMAL',
        isPinned: dto.isPinned || false,
        isPublished: dto.isPublished || false,
        publishedAt: dto.isPublished ? new Date() : null,
      },
    });
  }

  async updateAnnouncement(regulatorId: string, announcementId: string, dto: UpdateAnnouncementDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const announcement = await this.prisma.regulatorAnnouncement.findFirst({
      where: { id: announcementId, regulatorId },
    });
    
    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }
    
    const updateData: any = { ...dto };
    if (dto.isPublished && !announcement.publishedAt) {
      updateData.publishedAt = new Date();
    }
    
    return this.prisma.regulatorAnnouncement.update({
      where: { id: announcementId },
      data: updateData,
    });
  }

  async deleteAnnouncement(regulatorId: string, announcementId: string, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const announcement = await this.prisma.regulatorAnnouncement.findFirst({
      where: { id: announcementId, regulatorId },
    });
    
    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }
    
    return this.prisma.regulatorAnnouncement.delete({
      where: { id: announcementId },
    });
  }

  // FAQs
  async findFAQs(regulatorId: string) {
    return this.prisma.regulatorFAQ.findMany({
      where: { regulatorId, isPublished: true },
      orderBy: { upvotes: 'desc' },
    });
  }

  async createFAQ(regulatorId: string, dto: CreateFAQDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    return this.prisma.regulatorFAQ.create({
      data: {
        regulatorId,
        question: dto.question,
        answer: dto.answer,
        category: dto.category,
      },
    });
  }

  async updateFAQ(regulatorId: string, faqId: string, dto: UpdateFAQDto, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const faq = await this.prisma.regulatorFAQ.findFirst({
      where: { id: faqId, regulatorId },
    });
    
    if (!faq) {
      throw new NotFoundException('FAQ not found');
    }
    
    return this.prisma.regulatorFAQ.update({
      where: { id: faqId },
      data: dto,
    });
  }

  async upvoteFAQ(faqId: string) {
    return this.prisma.regulatorFAQ.update({
      where: { id: faqId },
      data: { upvotes: { increment: 1 } },
    });
  }

  async deleteFAQ(regulatorId: string, faqId: string, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const faq = await this.prisma.regulatorFAQ.findFirst({
      where: { id: faqId, regulatorId },
    });
    
    if (!faq) {
      throw new NotFoundException('FAQ not found');
    }
    
    return this.prisma.regulatorFAQ.delete({
      where: { id: faqId },
    });
  }

  // Get all licensing pathways (public search)
  async findAllPathways(country?: string, examRequired?: boolean) {
    const where: any = { isActive: true };
    if (country) where.country = country;
    if (examRequired !== undefined) where.examRequired = examRequired;
    
    return this.prisma.licensingPathway.findMany({
      where,
      include: { regulator: { select: { id: true, name: true, slug: true, logo: true, country: true } } },
      orderBy: [{ country: 'asc' }, { title: 'asc' }],
    });
  }

  // Get countries with pathways
  async findPathwayCountries() {
    const pathways = await this.prisma.licensingPathway.findMany({
      where: { isActive: true },
      select: { country: true },
      distinct: ['country'],
    });
    
    return pathways.map(p => p.country);
  }

  // Analytics
  async getAnalytics(regulatorId: string, userId: string) {
    await this.assertRegulatorEditor(regulatorId, userId);
    const regulator = await this.findRegulatorById(regulatorId);
    
    // Get recent analytics
    const analytics = await this.prisma.regulatorAnalytics.findMany({
      where: { regulatorId },
      orderBy: { date: 'desc' },
      take: 30,
    });
    
    // Aggregate stats
    const totals = analytics.reduce((acc, curr) => ({
      totalMigrations: acc.totalMigrations + curr.totalMigrations,
      activeNurses: curr.activeNurses,
      newApplications: acc.newApplications + curr.newApplications,
      jobPlacements: acc.jobPlacements + curr.jobPlacements,
      profileViews: acc.profileViews + curr.profileViews,
      pathwayViews: acc.pathwayViews + curr.pathwayViews,
      faqViews: acc.faqViews + curr.faqViews,
    }), {
      totalMigrations: 0,
      activeNurses: 0,
      newApplications: 0,
      jobPlacements: 0,
      profileViews: 0,
      pathwayViews: 0,
      faqViews: 0,
    });
    
    return {
      regulator,
      totals,
      recent: analytics,
    };
  }

  // Add regulator user (for linking a user to a regulator)
  async addRegulatorUser(regulatorId: string, userId: string, role: string = 'STAFF', name: string, title?: string) {
    return this.prisma.regulatorUser.create({
      data: {
        regulatorId,
        userId,
        role,
        name,
        title,
      },
    });
  }
}
