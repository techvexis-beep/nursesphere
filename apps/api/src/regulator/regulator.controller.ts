import { Controller, Get, Post, Put, Delete, Body, Param, Query, Req, UseGuards } from '@nestjs/common';
import { RegulatorService } from './regulator.service';
import { CreateRegulatorDto, UpdateRegulatorDto, VerifyRegulatorDto, CreatePathwayDto, UpdatePathwayDto, CreateAnnouncementDto, UpdateAnnouncementDto, CreateFAQDto, UpdateFAQDto, CreateRegulatorQuestionDto, AnswerRegulatorQuestionDto, RegulatorQueryDto } from './dto/regulator.dto';
import { AuthGuard } from '@nestjs/passport';

type AuthenticatedRequest = { user: { id: string; role: string } };

@Controller('regulators')
export class RegulatorController {
  constructor(private readonly regulatorService: RegulatorService) {}

  // Public endpoints
  @Get()
  async findAll(@Query() query: RegulatorQueryDto) {
    return this.regulatorService.findAllRegulators(query.country);
  }

  @Get('slug/:slug')
  async findBySlug(@Param('slug') slug: string) {
    return this.regulatorService.findRegulatorBySlug(slug);
  }

  @Get('pathways')
  async findAllPathways(
    @Query('country') country?: string,
    @Query('examRequired') examRequired?: string,
  ) {
    return this.regulatorService.findAllPathways(
      country,
      examRequired === 'true' ? true : examRequired === 'false' ? false : undefined,
    );
  }

  @Get('pathways/countries')
  async findPathwayCountries() {
    return this.regulatorService.findPathwayCountries();
  }

  // Authenticated regulator workspace
  @Get('mine')
  @UseGuards(AuthGuard('jwt'))
  async findMine(@Req() request: AuthenticatedRequest) {
    return this.regulatorService.getMyRegulators(request.user.id);
  }

  @Get(':id/dashboard')
  @UseGuards(AuthGuard('jwt'))
  async getDashboard(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.getDashboard(id, request.user.id);
  }

  @Get(':id/my-questions')
  @UseGuards(AuthGuard('jwt'))
  async getMyQuestions(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.getMyRegulatorQuestions(id, request.user.id);
  }

  @Get(':id/questions')
  @UseGuards(AuthGuard('jwt'))
  async getQuestions(
    @Param('id') id: string,
    @Query('status') status: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.getRegulatorQuestions(id, request.user.id, status);
  }

  @Post(':id/questions')
  @UseGuards(AuthGuard('jwt'))
  async submitQuestion(
    @Param('id') id: string,
    @Body() dto: CreateRegulatorQuestionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.submitRegulatorQuestion(id, request.user.id, dto.question);
  }

  @Put(':id/questions/:questionId/answer')
  @UseGuards(AuthGuard('jwt'))
  async answerQuestion(
    @Param('id') id: string,
    @Param('questionId') questionId: string,
    @Body() dto: AnswerRegulatorQuestionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.answerRegulatorQuestion(id, questionId, request.user.id, dto.answer);
  }

  // Protected endpoints
  @Post()
  @UseGuards(AuthGuard('jwt'))
  async create(@Body() dto: CreateRegulatorDto, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.createRegulator(dto, request.user.role);
  }

  @Get(':id')
  @UseGuards(AuthGuard('jwt'))
  async findById(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    await this.regulatorService.assertCanViewRegulator(id, request.user.id);
    return this.regulatorService.findRegulatorById(id);
  }

  @Put(':id')
  @UseGuards(AuthGuard('jwt'))
  async update(@Param('id') id: string, @Body() dto: UpdateRegulatorDto, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.updateRegulator(id, dto, request.user.id);
  }

  @Put(':id/verify')
  @UseGuards(AuthGuard('jwt'))
  async verify(@Param('id') id: string, @Body() dto: VerifyRegulatorDto, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.verifyRegulator(id, dto, request.user.role);
  }

  // Pathways
  @Get(':id/pathways')
  async findPathways(
    @Param('id') id: string,
    @Query('country') country?: string,
  ) {
    return this.regulatorService.findPathways(id, country);
  }

  @Post(':id/pathways')
  @UseGuards(AuthGuard('jwt'))
  async createPathway(
    @Param('id') id: string,
    @Body() dto: CreatePathwayDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.createPathway(id, dto, request.user.id);
  }

  @Put(':id/pathways/:pathwayId')
  @UseGuards(AuthGuard('jwt'))
  async updatePathway(
    @Param('id') id: string,
    @Param('pathwayId') pathwayId: string,
    @Body() dto: UpdatePathwayDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.updatePathway(id, pathwayId, dto, request.user.id);
  }

  @Delete(':id/pathways/:pathwayId')
  @UseGuards(AuthGuard('jwt'))
  async deletePathway(
    @Param('id') id: string,
    @Param('pathwayId') pathwayId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.deletePathway(id, pathwayId, request.user.id);
  }

  // Announcements
  @Get(':id/announcements')
  async findAnnouncements(@Param('id') id: string) {
    return this.regulatorService.findAnnouncements(id);
  }

  @Post(':id/announcements')
  @UseGuards(AuthGuard('jwt'))
  async createAnnouncement(
    @Param('id') id: string,
    @Body() dto: CreateAnnouncementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.createAnnouncement(id, dto, request.user.id);
  }

  @Put(':id/announcements/:announcementId')
  @UseGuards(AuthGuard('jwt'))
  async updateAnnouncement(
    @Param('id') id: string,
    @Param('announcementId') announcementId: string,
    @Body() dto: UpdateAnnouncementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.updateAnnouncement(id, announcementId, dto, request.user.id);
  }

  @Delete(':id/announcements/:announcementId')
  @UseGuards(AuthGuard('jwt'))
  async deleteAnnouncement(
    @Param('id') id: string,
    @Param('announcementId') announcementId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.deleteAnnouncement(id, announcementId, request.user.id);
  }

  // FAQs
  @Get(':id/faqs')
  async findFAQs(@Param('id') id: string) {
    return this.regulatorService.findFAQs(id);
  }

  @Post(':id/faqs')
  @UseGuards(AuthGuard('jwt'))
  async createFAQ(
    @Param('id') id: string,
    @Body() dto: CreateFAQDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.createFAQ(id, dto, request.user.id);
  }

  @Put(':id/faqs/:faqId')
  @UseGuards(AuthGuard('jwt'))
  async updateFAQ(
    @Param('id') id: string,
    @Param('faqId') faqId: string,
    @Body() dto: UpdateFAQDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.updateFAQ(id, faqId, dto, request.user.id);
  }

  @Post(':id/faqs/:faqId/upvote')
  @UseGuards(AuthGuard('jwt'))
  async upvoteFAQ(@Param('faqId') faqId: string) {
    return this.regulatorService.upvoteFAQ(faqId);
  }

  @Delete(':id/faqs/:faqId')
  @UseGuards(AuthGuard('jwt'))
  async deleteFAQ(
    @Param('id') id: string,
    @Param('faqId') faqId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.regulatorService.deleteFAQ(id, faqId, request.user.id);
  }

  // Analytics
  @Get(':id/analytics')
  @UseGuards(AuthGuard('jwt'))
  async getAnalytics(@Param('id') id: string, @Req() request: AuthenticatedRequest) {
    return this.regulatorService.getAnalytics(id, request.user.id);
  }
}
