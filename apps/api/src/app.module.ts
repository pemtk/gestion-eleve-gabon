import './common/timezone.js';
import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { IndicatorsService } from './indicators/indicators.service.js';
import {
  FilesController,
  PayloadTooLargeFilter,
} from './files/files.controller.js';
import { FilesService } from './files/files.service.js';
import { AuditController } from './audit/audit.controller.js';
import { AuditService } from './audit/audit.service.js';
import { AccountsService } from './accounts/accounts.service.js';
import { AgentController } from './agent/agent.controller.js';
import { AuthController } from './auth/auth.controller.js';
import {
  ACCESS_TTL_SECONDS,
  RefreshTokens,
} from './auth/refresh-tokens.service.js';
import { RateLimiter } from './common/rate-limiter.js';
import { SmsGateway } from './sms/sms.gateway.js';
import { AuthGuard, RolesGuard } from './common/auth.js';
import { DbModule } from './db/db.module.js';
import { DashboardController } from './dashboard/dashboard.controller.js';
import { HealthController } from './health.controller.js';
import { AccountController } from './learning/account.controller.js';
import { GamificationService } from './learning/gamification.service.js';
import { StudentController } from './learning/student.controller.js';
import { TeacherRosterService } from './learning/teacher/teacher-roster.service.js';
import { TeacherClassesController } from './learning/teacher/teacher-classes.controller.js';
import { TeacherAttendanceController } from './learning/teacher/teacher-attendance.controller.js';
import { TeacherTasksController } from './learning/teacher/teacher-tasks.controller.js';
import { TeacherGradesController } from './learning/teacher/teacher-grades.controller.js';
import { TeacherReportsController } from './learning/teacher/teacher-reports.controller.js';
import { TeacherAnnouncementsController } from './learning/teacher/teacher-announcements.controller.js';
import { SchoolAbsencesController } from './school/life/school-absences.controller.js';
import { CoefficientsController } from './report-cards/coefficients.controller.js';
import { MyReportCardsController } from './report-cards/my-report-cards.controller.js';
import { ReportCardBuilder } from './report-cards/report-card-builder.service.js';
import { ReportCardsController } from './report-cards/report-cards.controller.js';
import { ReportCardsService } from './report-cards/report-cards.service.js';
import { TeacherRemarksController } from './report-cards/teacher-remarks.controller.js';
import { FeeAccountsController } from './fees/fee-accounts.controller.js';
import { FeeAccountsService } from './fees/fee-accounts.service.js';
import { FeePaymentsService } from './fees/fee-payments.service.js';
import { FeeReceiptsService } from './fees/fee-receipts.service.js';
import { FeesController } from './fees/fees.controller.js';
import { MyFeesController } from './fees/my-fees.controller.js';
import { SchoolResultsController } from './school/life/school-results.controller.js';
import { SchoolAnnouncementsController } from './school/life/school-announcements.controller.js';
import { SchoolCasesController } from './school/life/school-cases.controller.js';
import { SchoolPilotMetricsController } from './school/life/school-pilot-metrics.controller.js';
import { StudentEnrollmentService } from './school/users/student-enrollment.service.js';
import { SchoolStudentsController } from './school/users/school-students.controller.js';
import { SchoolStudentImportController } from './school/users/school-student-import.controller.js';
import { SchoolTeachersController } from './school/users/school-teachers.controller.js';
import { SchoolLinkRequestsController } from './school/users/school-link-requests.controller.js';
import { ParentChildrenService } from './learning/parent/parent-children.service.js';
import { ParentChildrenController } from './learning/parent/parent-children.controller.js';
import { ParentAlertsController } from './learning/parent/parent-alerts.controller.js';
import { ParentAbsencesController } from './learning/parent/parent-absences.controller.js';
import { ParentResultsController } from './learning/parent/parent-results.controller.js';
import { ParentRewardsController } from './learning/parent/parent-rewards.controller.js';
import { AdminOrganizationsController } from './admin/admin-organizations.controller.js';
import { AdminSubscriptionsController } from './admin/admin-subscriptions.controller.js';
import { AdminUsersController } from './admin/admin-users.controller.js';
import { AdminOversightController } from './admin/admin-oversight.controller.js';
import { ConversationGroupsService } from './messaging/conversation-groups.service.js';
import { ConversationAccessService } from './messaging/conversation-access.service.js';
import { ConversationUnreadService } from './messaging/conversation-unread.service.js';
import { ConversationThreadsService } from './messaging/conversation-threads.service.js';
import { ConversationMessagesService } from './messaging/conversation-messages.service.js';
import { ConversationContactsService } from './messaging/conversation-contacts.service.js';
import { SchoolDashboardService } from './dashboard/school-dashboard.service.js';
import { AgentDashboardService } from './dashboard/agent-dashboard.service.js';
import { NetworkDashboardService } from './dashboard/network-dashboard.service.js';
import { AdminDashboardService } from './dashboard/admin-dashboard.service.js';
import { UserLookupService } from './auth/user-lookup.service.js';
import { requiredSecret } from './common/secrets.js';
import { SignupService } from './auth/signup.service.js';
import { ParentLinkService } from './learning/parent/parent-link.service.js';
import { AuthThrottleService } from './auth/auth-throttle.service.js';
import { OtpService } from './auth/otp.service.js';
import { AuthSessionService } from './auth/auth-session.service.js';
import { TwoStepAccountsController } from './auth/two-step/two-step-accounts.controller.js';
import { TwoStepController } from './auth/two-step/two-step.controller.js';
import { TwoStepLoginService } from './auth/two-step/two-step-login.service.js';
import { TwoStepService } from './auth/two-step/two-step.service.js';
import { TwoStepVerifierService } from './auth/two-step/two-step-verifier.service.js';
import { PasswordService } from './auth/password.service.js';
import { AuthService } from './auth/authentication.service.js';
import { ConversationsController } from './messaging/conversations.controller.js';
import { NavController } from './nav/nav.controller.js';
import { NavService } from './nav/nav.service.js';
import { AnnouncementsController } from './announcements/announcements.controller.js';
import { AnnouncementsService } from './announcements/announcements.service.js';
import { ClassRecipientsService } from './announcements/class-recipients.service.js';
import { RewardNotifierService } from './learning/reward-notifier.service.js';
import { TaskNotifierService } from './learning/teacher/task-notifier.service.js';
import { NotificationsController } from './notifications/notifications.controller.js';
import { NotificationsService } from './notifications/notifications.service.js';
import { PushTokensController } from './notifications/push-tokens.controller.js';
import { PushService } from './notifications/push.service.js';
import { AlertsScheduler } from './notifications/alerts.scheduler.js';
import { PartnerController } from './partner/partner.controller.js';
import { PartnerService } from './partner/partner.service.js';
import { CasesService } from './school/cases.service.js';
import { SchoolClassesController } from './school/school-classes.controller.js';
import { SchoolYearsController } from './school/school-years.controller.js';
import { ReferentsService } from './school/referents.service.js';
import { StudentFileService } from './school/users/student-file.service.js';
import { StudentMovesService } from './school/users/student-moves.service.js';
import { TeacherMovesService } from './school/users/teacher-moves.service.js';
import { AccountLifecycleService } from './accounts/account-lifecycle.service.js';
import { IncidentsService } from './incidents/incidents.service.js';
import { RollLessonsService } from './learning/teacher/roll-lessons.service.js';
import { TeacherTaskEditController } from './learning/teacher/teacher-task-edit.controller.js';
import { AdminPaymentsController } from './admin/admin-payments.controller.js';
import { SchoolConfigController } from './school/school-config.controller.js';
import { SchoolTimetableController } from './school/school-timetable.controller.js';
import { TimetableConflictsService } from './school/timetable-conflicts.service.js';
import { TimetableService } from './school/timetable.service.js';
import { MeTimetableController } from './learning/me-timetable.controller.js';
import { SchoolSubscriptionController } from './school/school-subscription.controller.js';
import { SchoolPolicy } from './school/school.policy.js';

import { MyFileController } from './staff/portal/my-file.controller.js';
import { MyFileService } from './staff/portal/my-file.service.js';
import { StaffAlertsScheduler } from './staff/portal/staff-alerts.scheduler.js';
import { StaffChangesService } from './staff/portal/staff-changes.service.js';
import { StaffNoticesService } from './staff/portal/staff-notices.service.js';
import { StaffPortalAccessService } from './staff/portal/staff-portal-access.service.js';
import { StaffPortalController } from './staff/portal/staff-portal.controller.js';
import { ActivationCodesController } from './activation/activation-codes.controller.js';
import { ActivationCodesService } from './activation/activation-codes.service.js';
import { AdminLicensesController } from './licensing/admin-licenses.controller.js';
import { InstallationController } from './licensing/installation.controller.js';
import { LicenseGuard } from './licensing/license.guard.js';
import { LicenseIssuerService } from './licensing/license-issuer.service.js';
import { LicenseSeatsService } from './licensing/license-seats.service.js';
import { LicenseService } from './licensing/license.service.js';
import { BrandingController } from './branding/branding.controller.js';
import { BrandingService } from './branding/branding.service.js';
import { PublicBrandingController } from './branding/public-branding.controller.js';
import { ApplicationFileController } from './recruitment/application-file.controller.js';
import { ApplicationFileService } from './recruitment/application-file.service.js';
import { HiringService } from './recruitment/hiring.service.js';
import { JobApplicationsService } from './recruitment/job-applications.service.js';
import { JobOpeningsService } from './recruitment/job-openings.service.js';
import { RecruitmentController } from './recruitment/recruitment.controller.js';
import { RecruitmentNoticesService } from './recruitment/recruitment-notices.service.js';
import { RecruitmentQueryService } from './recruitment/recruitment-query.service.js';
import { StaffReportsController } from './staff/reports/staff-reports.controller.js';
import { StaffReportsService } from './staff/reports/staff-reports.service.js';
import { PayReportsService } from './staff/reports/pay-reports.service.js';
import { TimeReportsService } from './staff/reports/time-reports.service.js';
import { StaffAccessService } from './staff/staff-access.service.js';
import { StaffContractsController } from './staff/staff-contracts.controller.js';
import { StaffContractsService } from './staff/staff-contracts.service.js';
import { StaffController } from './staff/staff.controller.js';
import { StaffImportController } from './staff/staff-import.controller.js';
import { StaffImportService } from './staff/staff-import.service.js';
import { StaffBankController } from './staff/staff-bank.controller.js';
import { StaffBankService } from './staff/staff-bank.service.js';
import { StaffPhotoController } from './staff/staff-photo.controller.js';
import { StaffDocumentsController } from './staff/staff-documents.controller.js';
import { StaffQueryService } from './staff/staff-query.service.js';
import { StaffRecordsService } from './staff/staff-records.service.js';
import { StaffStructureController } from './staff/staff-structure.controller.js';

import { StaffAttendanceController } from './staff/time/staff-attendance.controller.js';
import { StaffAttendanceService } from './staff/time/staff-attendance.service.js';
import { HolidaysController } from './staff/time/holidays.controller.js';
import { HolidaysService } from './staff/time/holidays.service.js';
import { StaffLeaveController } from './staff/time/staff-leave.controller.js';
import { StaffLeaveService } from './staff/time/staff-leave.service.js';
import { StaffLeaveQueryService } from './staff/time/staff-leave-query.service.js';
import { TeachingHoursController } from './staff/time/teaching-hours.controller.js';
import { TeachingHoursService } from './staff/time/teaching-hours.service.js';

import { PayItemsController } from './payroll/pay-items.controller.js';
import { PayItemsService } from './payroll/pay-items.service.js';
import { LoanDeductionsService } from './payroll/loans/loan-deductions.service.js';
import { LoansController } from './payroll/loans/loans.controller.js';
import { LoansQueryService } from './payroll/loans/loans-query.service.js';
import { LoansService } from './payroll/loans/loans.service.js';
import { SalaryPaymentsController } from './payroll/payments/salary-payments.controller.js';
import { SalaryPaymentsService } from './payroll/payments/salary-payments.service.js';
import { PayrollCalculatorService } from './payroll/payroll-calculator.service.js';
import { PayrollController } from './payroll/payroll.controller.js';
import { PayrollQueryService } from './payroll/payroll-query.service.js';
import { PayrollService } from './payroll/payroll.service.js';

import { SchoolAccessController } from './school/access/school-access.controller.js';
import { SchoolAccessGuard } from './school/access/school-access.js';
import { SchoolAccessService } from './school/access/school-access.service.js';

export const jwtSecret = () => requiredSecret('JWT_SECRET');

@Global()
@Module({
  imports: [
    DbModule,
    ScheduleModule.forRoot(),
    JwtModule.register({
      global: true,
      secret: jwtSecret(),
      signOptions: { expiresIn: ACCESS_TTL_SECONDS },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    DashboardController,
    SchoolStudentsController,
    SchoolStudentImportController,
    SchoolTeachersController,
    SchoolLinkRequestsController,
    SchoolConfigController,
    SchoolClassesController,
    SchoolYearsController,
    SchoolAbsencesController,
    SchoolResultsController,
    FeesController,
    FeeAccountsController,
    MyFeesController,
    CoefficientsController,
    ReportCardsController,
    MyReportCardsController,
    TeacherRemarksController,
    SchoolAnnouncementsController,
    SchoolCasesController,
    SchoolPilotMetricsController,
    SchoolSubscriptionController,
    SchoolTimetableController,
    MeTimetableController,
    SchoolAccessController,
    StaffController,
    StaffImportController,
    StaffPortalController,
    MyFileController,
    StaffReportsController,
    StaffContractsController,
    StaffBankController,
    StaffPhotoController,
    StaffDocumentsController,
    StaffStructureController,
    StaffAttendanceController,
    HolidaysController,
    StaffLeaveController,
    TeachingHoursController,
    RecruitmentController,
    ApplicationFileController,
    BrandingController,
    PublicBrandingController,
    AdminLicensesController,
    InstallationController,
    ActivationCodesController,
    TwoStepController,
    TwoStepAccountsController,
    PayItemsController,
    PayrollController,
    SalaryPaymentsController,
    LoansController,
    StudentController,
    ParentChildrenController,
    ParentAlertsController,
    ParentResultsController,
    ParentAbsencesController,
    ParentRewardsController,
    TeacherClassesController,
    TeacherAttendanceController,
    TeacherTasksController,
    TeacherTaskEditController,
    TeacherGradesController,
    TeacherReportsController,
    TeacherAnnouncementsController,
    AccountController,
    NotificationsController,
    PushTokensController,
    ConversationsController,
    AnnouncementsController,
    NavController,
    AgentController,
    PartnerController,
    AdminOrganizationsController,
    AdminSubscriptionsController,
    AdminPaymentsController,
    AdminUsersController,
    AdminOversightController,
    AuditController,
    FilesController,
  ],
  providers: [
    AccountLifecycleService,
    IncidentsService,
    ReferentsService,
    RollLessonsService,
    FeeAccountsService,
    FeePaymentsService,
    FeeReceiptsService,
    ReportCardBuilder,
    ReportCardsService,
    StudentFileService,
    StudentMovesService,
    TeacherMovesService,
    GamificationService,
    UserLookupService,
    AuthThrottleService,
    SignupService,
    ParentLinkService,
    OtpService,
    AuthSessionService,
    PasswordService,
    TwoStepVerifierService,
    TwoStepLoginService,
    TwoStepService,
    AuthService,
    SmsGateway,
    AccountsService,
    IndicatorsService,
    SchoolDashboardService,
    AgentDashboardService,
    NetworkDashboardService,
    AdminDashboardService,
    RateLimiter,
    RefreshTokens,
    AuditService,
    FilesService,
    TeacherRosterService,
    NotificationsService,
    PushService,
    AlertsScheduler,
    AnnouncementsService,
    ClassRecipientsService,
    TaskNotifierService,
    RewardNotifierService,
    StudentEnrollmentService,
    ParentChildrenService,
    ConversationGroupsService,
    ConversationAccessService,
    ConversationUnreadService,
    ConversationThreadsService,
    ConversationMessagesService,
    ConversationContactsService,
    NavService,
    CasesService,
    SchoolPolicy,
    TimetableService,
    TimetableConflictsService,
    PartnerService,
    SchoolAccessService,
    StaffAccessService,
    StaffPortalAccessService,
    StaffChangesService,
    StaffNoticesService,
    StaffAlertsScheduler,
    MyFileService,
    StaffReportsService,
    PayReportsService,
    TimeReportsService,
    StaffContractsService,
    StaffQueryService,
    StaffRecordsService,
    StaffBankService,
    StaffImportService,
    StaffAttendanceService,
    HolidaysService,
    StaffLeaveService,
    StaffLeaveQueryService,
    TeachingHoursService,
    BrandingService,
    LicenseService,
    LicenseSeatsService,
    LicenseIssuerService,
    ActivationCodesService,
    RecruitmentQueryService,
    JobOpeningsService,
    JobApplicationsService,
    ApplicationFileService,
    HiringService,
    RecruitmentNoticesService,
    PayItemsService,
    PayrollCalculatorService,
    SalaryPaymentsService,
    LoanDeductionsService,
    LoansQueryService,
    LoansService,
    PayrollQueryService,
    PayrollService,
    { provide: APP_FILTER, useClass: PayloadTooLargeFilter },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: SchoolAccessGuard },
    { provide: APP_GUARD, useClass: LicenseGuard },
    { provide: APP_PIPE, useValue: new StandardSchemaValidationPipe() },
  ],
})
export class AppModule {}
