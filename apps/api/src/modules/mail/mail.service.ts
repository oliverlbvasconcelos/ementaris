import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SendTestMailResponse } from '@ementaris/types';
import { MailQueueService } from './mail-queue.service';
import { MailSettingsService } from './mail-settings.service';
import {
  maskIpAddress,
  normalizeMailLocale,
  type ClassStudentInvitedTemplateVars,
  type CurationVolunteerUpdateTemplateVars,
  type MailContext,
  type MailTemplateId,
  type OrgMembershipDecidedTemplateVars,
  type OrgMembershipRequestedTemplateVars,
  type RenderedMail,
  type RequestUrlContext,
} from './mail.types';
import {
  renderClassStudentInvitedTemplate,
  renderCurationVolunteerUpdateTemplate,
  renderOrgMembershipDecidedTemplate,
  renderOrgMembershipRequestedTemplate,
  renderResetPasswordTemplate,
  renderSystemTestTemplate,
  renderVerifyEmailTemplate,
} from './templates/mail-templates';
import { UrlResolverService } from './url-resolver.service';

export interface MailDispatchOutcome {
  queued: boolean;
  jobId?: string;
  simulatedDemo?: boolean;
  skippedDisabled?: boolean;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MailSettingsService) private readonly settingsService: MailSettingsService,
    @Inject(MailQueueService) private readonly queueService: MailQueueService,
    @Inject(UrlResolverService) private readonly urlResolver: UrlResolverService,
  ) {}

  async isMailDisabled(): Promise<boolean> {
    const config = await this.settingsService.resolveConfig();
    return config.driver === 'disabled';
  }

  private async dispatchTemplate(
    templateId: MailTemplateId,
    to: string,
    rendered: RenderedMail,
    context?: MailContext,
  ): Promise<MailDispatchOutcome> {
    // Protection for Demo Sessions: NEVER invoke Resend or SMTP
    if (context?.isDemo || context?.demoSessionId) {
      const linksSummary = rendered.actionUrls.join(' | ');
      await this.queueService.recordIntegrationLog({
        organizationId: context.organizationId ?? null,
        query: `mail:${templateId}:${to}`,
        status: 'simulated_demo',
        httpStatus: 200,
        durationMs: 0,
        resultCount: 1,
        errorMessage: linksSummary ? `demo_links=${linksSummary}` : null,
      });
      this.logger.log(
        `[MAIL:SIMULATED_DEMO] ${templateId} -> ${to}${linksSummary ? ` | links: ${linksSummary}` : ''}`,
      );
      return { queued: false, simulatedDemo: true };
    }

    const config = await this.settingsService.resolveConfig();
    if (config.driver === 'disabled') {
      await this.queueService.recordIntegrationLog({
        organizationId: context?.organizationId ?? null,
        query: `mail:${templateId}:${to}`,
        status: 'disabled',
        httpStatus: null,
        durationMs: 0,
        resultCount: 0,
        errorMessage: null,
      });
      return { queued: false, skippedDisabled: true };
    }

    const { jobId } = await this.queueService.enqueueMailJob({
      templateId,
      to,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      actionUrls: rendered.actionUrls,
      organizationId: context?.organizationId ?? null,
    });

    return { queued: true, jobId };
  }

  async sendVerifyEmail(params: {
    to: string;
    userName: string;
    token: string;
    locale?: string | null;
    expiresInHours?: number;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const verifyUrl = await this.urlResolver.buildVerifyEmailUrl(
      params.token,
      params.context?.requestContext,
    );
    const rendered = renderVerifyEmailTemplate(
      {
        userName: params.userName,
        instanceName: config.fromName,
        verifyUrl,
        expiresInHours: params.expiresInHours ?? 24,
      },
      normalizeMailLocale(params.locale),
      baseUrl,
    );

    return this.dispatchTemplate('auth.verify_email', params.to, rendered, params.context);
  }

  async sendResetPassword(params: {
    to: string;
    userName: string;
    token: string;
    locale?: string | null;
    expiresInMinutes?: number;
    requestedAt?: Date;
    requestIp?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const locale = normalizeMailLocale(params.locale);
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const resetUrl = await this.urlResolver.buildResetPasswordUrl(
      params.token,
      params.context?.requestContext,
    );
    const ts = params.requestedAt ?? new Date();
    const formattedTime = ts.toLocaleString(locale === 'en' ? 'en-US' : 'pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'UTC',
    });

    const rendered = renderResetPasswordTemplate(
      {
        userName: params.userName,
        instanceName: config.fromName,
        resetUrl,
        expiresInMinutes: params.expiresInMinutes ?? 60,
        requestedAt: `${formattedTime} UTC`,
        requestIp: maskIpAddress(params.requestIp),
      },
      locale,
      baseUrl,
    );

    return this.dispatchTemplate('auth.reset_password', params.to, rendered, params.context);
  }

  async sendOrgMembershipRequested(params: {
    to: string;
    adminName: string;
    requesterName: string;
    requesterEmail: string;
    requestedRole: string;
    organizationName: string;
    organizationSlug: string;
    locale?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const reviewUrl = await this.urlResolver.buildOrgApprovalUrl(
      params.organizationSlug,
      params.context?.requestContext,
    );
    const vars: OrgMembershipRequestedTemplateVars = {
      adminName: params.adminName,
      requesterName: params.requesterName,
      requesterEmail: params.requesterEmail,
      requestedRole: params.requestedRole,
      organizationName: params.organizationName,
      reviewUrl,
    };

    const rendered = renderOrgMembershipRequestedTemplate(
      vars,
      normalizeMailLocale(params.locale),
      baseUrl,
      config.fromName,
    );

    return this.dispatchTemplate(
      'org.membership_requested',
      params.to,
      rendered,
      params.context,
    );
  }

  async sendOrgMembershipDecided(params: {
    to: string;
    userName: string;
    organizationName: string;
    organizationSlug: string;
    roleName: string;
    decision: 'approved' | 'rejected';
    reason?: string | null;
    locale?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const workspaceUrl =
      params.decision === 'approved'
        ? `${baseUrl}/app/organizations`
        : baseUrl;

    const vars: OrgMembershipDecidedTemplateVars = {
      userName: params.userName,
      organizationName: params.organizationName,
      roleName: params.roleName,
      decision: params.decision,
      reason: params.reason,
      workspaceUrl,
    };

    const rendered = renderOrgMembershipDecidedTemplate(
      vars,
      normalizeMailLocale(params.locale),
      baseUrl,
      config.fromName,
    );

    return this.dispatchTemplate('org.membership_decided', params.to, rendered, params.context);
  }

  async sendClassStudentInvited(params: {
    to: string;
    teacherName: string;
    className: string;
    courseName: string;
    organizationName?: string | null;
    inviteCode: string;
    locale?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const joinUrl = await this.urlResolver.buildClassInviteUrl(
      params.inviteCode,
      params.context?.requestContext,
    );

    const vars: ClassStudentInvitedTemplateVars = {
      teacherName: params.teacherName,
      className: params.className,
      courseName: params.courseName,
      organizationName: params.organizationName,
      inviteCode: params.inviteCode,
      joinUrl,
    };

    const rendered = renderClassStudentInvitedTemplate(
      vars,
      normalizeMailLocale(params.locale),
      baseUrl,
      config.fromName,
    );

    return this.dispatchTemplate('class.student_invited', params.to, rendered, params.context);
  }

  async sendCurationVolunteerUpdate(params: {
    to: string;
    userName: string;
    eventType: 'application_approved' | 'application_rejected' | 'new_drafts_available';
    areaName: string;
    draftsCount?: number;
    draftId?: string;
    locale?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const config = await this.settingsService.resolveConfig();
    const baseUrl = await this.urlResolver.resolveBaseUrl(params.context?.requestContext);
    const queueUrl = await this.urlResolver.buildCurationQueueUrl(
      params.draftId,
      params.context?.requestContext,
    );

    const vars: CurationVolunteerUpdateTemplateVars = {
      userName: params.userName,
      eventType: params.eventType,
      areaName: params.areaName,
      draftsCount: params.draftsCount,
      queueUrl,
    };

    const rendered = renderCurationVolunteerUpdateTemplate(
      vars,
      normalizeMailLocale(params.locale),
      baseUrl,
      config.fromName,
    );

    return this.dispatchTemplate(
      'curation.volunteer_update',
      params.to,
      rendered,
      params.context,
    );
  }

  async sendSourceRequestDecided(params: {
    to: string;
    userName: string;
    sourceName: string;
    officialUrl: string;
    approved: boolean;
    reviewNotes?: string | null;
    context?: MailContext;
  }): Promise<MailDispatchOutcome> {
    const subject = params.approved
      ? `[Ementaris] Nova fonte homologada: ${params.sourceName}`
      : `[Ementaris] Atualização sobre solicitação de fonte: ${params.sourceName}`;
    const noteLine = params.reviewNotes ? `\nObservação da equipe: ${params.reviewNotes}\n` : '';
    const text = params.approved
      ? `Olá ${params.userName},\n\nSua solicitação da fonte "${params.sourceName}" (${params.officialUrl}) foi homologada e adicionada ao catálogo oficial de conectores da Plataforma Ementaris.${noteLine}\nVocê já pode selecioná-la nos seus Motores Editoriais.\n\nEquipe Ementaris`
      : `Olá ${params.userName},\n\nApós análise técnica e jurídica, sua solicitação da fonte "${params.sourceName}" (${params.officialUrl}) não pôde ser homologada neste momento.${noteLine}\nEquipe Ementaris`;
    const html = `<div style="font-family:Inter,sans-serif;max-width:600px;margin:0 auto;color:#111827"><h2>${subject}</h2><p>${text.replace(/\n/g, '<br/>')}</p></div>`;

    return this.dispatchTemplate(
      'catalog.source_request_decided',
      params.to,
      { subject, text, html, actionUrls: [params.officialUrl] },
      params.context,
    );
  }

  async sendDiagnosticTestEmail(params: {
    to: string;
    adminName: string;
    locale?: string | null;
    requestContext?: RequestUrlContext;
  }): Promise<SendTestMailResponse> {
    const config = await this.settingsService.resolveConfig();
    const resolvedBaseUrl = await this.urlResolver.resolveBaseUrl(
      params.requestContext,
      config.origin === 'database' ? config.appWebUrl : null,
    );

    const rendered = renderSystemTestTemplate(
      {
        adminName: params.adminName,
        driver: config.driver,
        resolvedBaseUrl,
        serverTimeIso: new Date().toISOString(),
        instanceName: config.fromName,
      },
      normalizeMailLocale(params.locale),
    );

    const jobId = `test-${randomUUID()}`;
    try {
      const { result } = await this.queueService.sendDirect(
        {
          templateId: 'system.test',
          to: params.to,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          actionUrls: rendered.actionUrls,
        },
        jobId,
      );

      return {
        success: true,
        driver: config.driver,
        resolvedBaseUrl,
        messageId: result.messageId,
      };
    } catch (err) {
      const errorCode =
        err && typeof err === 'object' && 'errorCode' in err
          ? String((err as { errorCode?: string }).errorCode)
          : 'MAIL_TEST_FAILED';
      const errorMessage = err instanceof Error ? err.message : 'Failed to send diagnostic email';
      return {
        success: false,
        driver: config.driver,
        resolvedBaseUrl,
        errorCode,
        errorMessage,
      };
    }
  }
}
