import type { MailDriver, MailSettingsOrigin } from '@ementaris/types';

export type { MailDriver, MailSettingsOrigin };

export type MailLocale = 'pt-BR' | 'en';

export type MailTemplateId =
  | 'auth.verify_email'
  | 'auth.reset_password'
  | 'org.membership_requested'
  | 'org.membership_decided'
  | 'class.student_invited'
  | 'curation.volunteer_update'
  | 'catalog.source_request_decided'
  | 'system.test';

export interface RequestUrlContext {
  headers?: Record<string, string | string[] | undefined>;
  protocol?: string;
}

export interface MailContext {
  isDemo?: boolean;
  demoSessionId?: string | null;
  organizationId?: string | null;
  requestContext?: RequestUrlContext;
}

export interface ResolvedMailConfig {
  driver: MailDriver;
  origin: MailSettingsOrigin;
  isLockedByEnv: boolean;
  appWebUrl: string | null;
  fromName: string;
  fromEmail: string;
  replyTo: string | null;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpSecure: boolean;
  smtpUser: string | null;
  secret: string | null;
  updatedAt: Date | null;
}

export interface MailMessage {
  jobId: string;
  templateId: MailTemplateId;
  to: string;
  from: string;
  replyTo?: string;
  subject: string;
  html: string;
  text: string;
  actionUrls?: string[];
  environment?: string;
}

export interface MailSendResult {
  messageId: string;
  provider: MailDriver;
  skipped?: boolean;
}

export interface MailAdapter {
  readonly driver: MailDriver;
  send(message: MailMessage): Promise<MailSendResult>;
}

export class MailTransientError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly errorCode = 'TRANSIENT_MAIL_ERROR',
  ) {
    super(message);
    this.name = 'MailTransientError';
  }
}

export class MailPermanentError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly errorCode = 'PERMANENT_MAIL_ERROR',
  ) {
    super(message);
    this.name = 'MailPermanentError';
  }
}

export interface VerifyEmailTemplateVars {
  userName: string;
  instanceName: string;
  verifyUrl: string;
  expiresInHours: number;
}

export interface ResetPasswordTemplateVars {
  userName: string;
  instanceName: string;
  resetUrl: string;
  expiresInMinutes: number;
  requestedAt: string;
  requestIp: string;
}

export interface OrgMembershipRequestedTemplateVars {
  adminName: string;
  requesterName: string;
  requesterEmail: string;
  requestedRole: string;
  organizationName: string;
  reviewUrl: string;
}

export interface OrgMembershipDecidedTemplateVars {
  userName: string;
  organizationName: string;
  roleName: string;
  decision: 'approved' | 'rejected';
  reason?: string | null;
  workspaceUrl: string;
}

export interface ClassStudentInvitedTemplateVars {
  teacherName: string;
  className: string;
  courseName: string;
  organizationName?: string | null;
  inviteCode: string;
  joinUrl: string;
}

export interface CurationVolunteerUpdateTemplateVars {
  userName: string;
  eventType: 'application_approved' | 'application_rejected' | 'new_drafts_available';
  areaName: string;
  draftsCount?: number;
  queueUrl: string;
}

export interface SystemTestTemplateVars {
  adminName: string;
  driver: MailDriver;
  resolvedBaseUrl: string;
  serverTimeIso: string;
  instanceName: string;
}

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
  actionUrls: string[];
}

export function normalizeMailLocale(locale?: string | null): MailLocale {
  if (!locale) return 'pt-BR';
  return locale.toLowerCase().startsWith('en') ? 'en' : 'pt-BR';
}

export function maskIpAddress(ip?: string | null): string {
  if (!ip || ip.trim().length === 0) return '—';
  const cleaned = ip.trim().replace(/^::ffff:/i, '');
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.xxx.xxx`;
    }
  }
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}:••••`;
    }
  }
  return '•••.•••';
}
