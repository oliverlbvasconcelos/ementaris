import type {
  ClassStudentInvitedTemplateVars,
  CurationVolunteerUpdateTemplateVars,
  MailLocale,
  OrgMembershipDecidedTemplateVars,
  OrgMembershipRequestedTemplateVars,
  RenderedMail,
  ResetPasswordTemplateVars,
  SystemTestTemplateVars,
  VerifyEmailTemplateVars,
} from '../mail.types';
import { MailLayoutRenderer, type MailLayoutInput } from './mail-layout.renderer';

function buildRenderedMail(subject: string, layout: MailLayoutInput, actionUrls: string[]): RenderedMail {
  return {
    subject,
    html: MailLayoutRenderer.renderHtml(layout),
    text: MailLayoutRenderer.renderText(layout),
    actionUrls,
  };
}

export function renderVerifyEmailTemplate(
  vars: VerifyEmailTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
): RenderedMail {
  const isEn = locale === 'en';
  const subject = isEn
    ? `Confirm your email — ${vars.instanceName}`
    : `Confirme seu e-mail — ${vars.instanceName}`;

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName: vars.instanceName,
      platformRootUrl,
      preheader: isEn
        ? `Confirm your email address to activate your account on ${vars.instanceName}.`
        : `Confirme seu endereço de e-mail para ativar sua conta em ${vars.instanceName}.`,
      eyebrow: isEn ? 'Account Verification' : 'Confirmação de Cadastro',
      heading: isEn ? 'Confirm your email address' : 'Confirme seu endereço de e-mail',
      paragraphs: isEn
        ? [
            `Hello, ${vars.userName}.`,
            `Your account on ${vars.instanceName} has been created. Please confirm your email address using the button below to complete your registration.`,
          ]
        : [
            `Olá, ${vars.userName}.`,
            `Sua conta na ${vars.instanceName} foi criada com sucesso. Para concluir seu cadastro e validar seu endereço de e-mail, utilize o botão abaixo.`,
          ],
      cta: {
        label: isEn ? 'Confirm my email' : 'Confirmar meu e-mail',
        url: vars.verifyUrl,
      },
      footnote: isEn
        ? `This confirmation link expires in ${vars.expiresInHours} hours. If you did not create this account, you can safely ignore this message.`
        : `Este link de confirmação expira em ${vars.expiresInHours} horas. Caso você não tenha criado esta conta, basta ignorar esta mensagem.`,
    },
    [vars.verifyUrl],
  );
}

export function renderResetPasswordTemplate(
  vars: ResetPasswordTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
): RenderedMail {
  const isEn = locale === 'en';
  const subject = isEn
    ? `Password reset request — ${vars.instanceName}`
    : `Redefinição de senha — ${vars.instanceName}`;

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName: vars.instanceName,
      platformRootUrl,
      preheader: isEn
        ? `Use this link to reset your password within ${vars.expiresInMinutes} minutes.`
        : `Utilize este link para redefinir sua senha em até ${vars.expiresInMinutes} minutos.`,
      eyebrow: isEn ? 'Account Security' : 'Segurança da Conta',
      heading: isEn ? 'Reset your password' : 'Redefinição de senha',
      paragraphs: isEn
        ? [
            `Hello, ${vars.userName}.`,
            `We received a request to reset the password for your account on ${vars.instanceName}. Use the button below to choose a new password.`,
          ]
        : [
            `Olá, ${vars.userName}.`,
            `Recebemos uma solicitação para redefinir a senha da sua conta na ${vars.instanceName}. Utilize o botão abaixo para cadastrar uma nova senha.`,
          ],
      metaRows: [
        {
          label: isEn ? 'Requested at' : 'Solicitado em',
          value: vars.requestedAt,
        },
        {
          label: isEn ? 'Origin IP (masked)' : 'IP de origem (mascarado)',
          value: vars.requestIp,
        },
        {
          label: isEn ? 'Link validity' : 'Validade do link',
          value: isEn ? `${vars.expiresInMinutes} minutes` : `${vars.expiresInMinutes} minutos`,
        },
      ],
      cta: {
        label: isEn ? 'Reset my password' : 'Redefinir minha senha',
        url: vars.resetUrl,
      },
      callout: {
        tone: 'warning',
        text: isEn
          ? 'If you did not request a password reset, please ignore this email. Your current password will remain unchanged.'
          : 'Caso você não tenha feito esta solicitação, ignore este e-mail. Sua senha atual permanecerá inalterada e segura.',
      },
    },
    [vars.resetUrl],
  );
}

export function renderOrgMembershipRequestedTemplate(
  vars: OrgMembershipRequestedTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
  instanceName: string,
): RenderedMail {
  const isEn = locale === 'en';
  const subject = isEn
    ? `New membership request — ${vars.organizationName}`
    : `Nova solicitação de vínculo — ${vars.organizationName}`;

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName,
      platformRootUrl,
      preheader: isEn
        ? `${vars.requesterName} requested to join ${vars.organizationName} as ${vars.requestedRole}.`
        : `${vars.requesterName} solicitou vínculo em ${vars.organizationName} como ${vars.requestedRole}.`,
      eyebrow: isEn ? 'Institutional Governance' : 'Vínculo Institucional',
      heading: isEn ? 'New institutional membership request' : 'Nova solicitação de vínculo institucional',
      paragraphs: isEn
        ? [
            `Hello, ${vars.adminName}.`,
            `A new user requested institutional affiliation with ${vars.organizationName} and is awaiting administrative review.`,
          ]
        : [
            `Olá, ${vars.adminName}.`,
            `Um usuário solicitou vínculo institucional em ${vars.organizationName} e aguarda análise da administração.`,
          ],
      metaRows: [
        { label: isEn ? 'Requester' : 'Solicitante', value: vars.requesterName },
        { label: isEn ? 'Email' : 'E-mail', value: vars.requesterEmail },
        { label: isEn ? 'Requested role' : 'Papel solicitado', value: vars.requestedRole },
        { label: isEn ? 'Organization' : 'Instituição', value: vars.organizationName },
      ],
      cta: {
        label: isEn ? 'Review membership request' : 'Analisar solicitação de vínculo',
        url: vars.reviewUrl,
      },
    },
    [vars.reviewUrl],
  );
}

export function renderOrgMembershipDecidedTemplate(
  vars: OrgMembershipDecidedTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
  instanceName: string,
): RenderedMail {
  const isEn = locale === 'en';
  const approved = vars.decision === 'approved';
  const subject = approved
    ? isEn
      ? `Membership approved — ${vars.organizationName}`
      : `Vínculo institucional aprovado — ${vars.organizationName}`
    : isEn
      ? `Membership request update — ${vars.organizationName}`
      : `Atualização de vínculo institucional — ${vars.organizationName}`;

  const paragraphs = approved
    ? isEn
      ? [
          `Hello, ${vars.userName}.`,
          `Your institutional membership request for ${vars.organizationName} as ${vars.roleName} has been approved.`,
        ]
      : [
          `Olá, ${vars.userName}.`,
          `Sua solicitação de vínculo institucional em ${vars.organizationName} com o papel de ${vars.roleName} foi aprovada.`,
        ]
    : isEn
      ? [
          `Hello, ${vars.userName}.`,
          `Your institutional membership request for ${vars.organizationName} as ${vars.roleName} was not approved at this time.`,
        ]
      : [
          `Olá, ${vars.userName}.`,
          `Sua solicitação de vínculo institucional em ${vars.organizationName} com o papel de ${vars.roleName} não foi aprovada neste momento.`,
        ];

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName,
      platformRootUrl,
      preheader: approved
        ? isEn
          ? `You are now an active member of ${vars.organizationName}.`
          : `Você agora possui vínculo ativo em ${vars.organizationName}.`
        : isEn
          ? `Decision regarding your request to join ${vars.organizationName}.`
          : `Resultado da sua solicitação de vínculo em ${vars.organizationName}.`,
      eyebrow: isEn ? 'Institutional Membership' : 'Resultado de Vínculo Institucional',
      heading: approved
        ? isEn
          ? 'Your institutional membership was approved'
          : 'Seu vínculo institucional foi aprovado'
        : isEn
          ? 'Your membership request was declined'
          : 'Sua solicitação de vínculo foi recusada',
      paragraphs,
      callout: vars.reason
        ? {
            tone: approved ? 'success' : 'info',
            text: isEn ? `Note from administration: ${vars.reason}` : `Observação da administração: ${vars.reason}`,
          }
        : undefined,
      cta: {
        label: approved
          ? isEn
            ? 'Access institutional workspace'
            : 'Acessar espaço institucional'
          : isEn
            ? 'Return to Ementaris'
            : 'Voltar ao Ementaris',
        url: vars.workspaceUrl,
      },
    },
    [vars.workspaceUrl],
  );
}

export function renderClassStudentInvitedTemplate(
  vars: ClassStudentInvitedTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
  instanceName: string,
): RenderedMail {
  const isEn = locale === 'en';
  const subject = isEn
    ? `Class invitation: ${vars.className} — ${vars.courseName}`
    : `Convite para turma: ${vars.className} — ${vars.courseName}`;

  const orgSuffix = vars.organizationName
    ? isEn
      ? ` at ${vars.organizationName}`
      : ` (${vars.organizationName})`
    : '';

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName,
      platformRootUrl,
      preheader: isEn
        ? `${vars.teacherName} invited you to join ${vars.className} (code ${vars.inviteCode}).`
        : `${vars.teacherName} convidou você para a turma ${vars.className} (código ${vars.inviteCode}).`,
      eyebrow: isEn ? 'Class Invitation' : 'Convite para Turma',
      heading: isEn ? `You were invited to ${vars.className}` : `Convite para a turma ${vars.className}`,
      paragraphs: isEn
        ? [
            `Professor ${vars.teacherName} invited you to join the class ${vars.className} for ${vars.courseName}${orgSuffix}.`,
            'Use the button below to join directly, or copy the invitation code and enter it in the Classes area.',
          ]
        : [
            `O docente ${vars.teacherName} convidou você para ingressar na turma ${vars.className} da disciplina ${vars.courseName}${orgSuffix}.`,
            'Clique no botão abaixo para entrar diretamente ou copie o código de convite na área de Turmas.',
          ],
      codeBox: {
        label: isEn ? 'Class invite code' : 'Código de convite da turma',
        value: vars.inviteCode,
      },
      cta: {
        label: isEn ? 'Join class' : 'Entrar na turma',
        url: vars.joinUrl,
      },
    },
    [vars.joinUrl],
  );
}

export function renderCurationVolunteerUpdateTemplate(
  vars: CurationVolunteerUpdateTemplateVars,
  locale: MailLocale,
  platformRootUrl: string,
  instanceName: string,
): RenderedMail {
  const isEn = locale === 'en';

  if (vars.eventType === 'application_approved') {
    const subject = isEn
      ? `Volunteer Curator application approved — ${vars.areaName}`
      : `Candidatura à Curadoria Voluntária aprovada — ${vars.areaName}`;

    return buildRenderedMail(
      subject,
      {
        locale,
        instanceName,
        platformRootUrl,
        preheader: isEn
          ? `You are now approved as a Volunteer Curator in ${vars.areaName}.`
          : `Sua candidatura como Colaborador Voluntário em ${vars.areaName} foi aprovada.`,
        eyebrow: isEn ? 'Volunteer Curation' : 'Curadoria Voluntária',
        heading: isEn
          ? 'Welcome to Volunteer Curation'
          : 'Sua candidatura à Curadoria Voluntária foi aprovada',
        paragraphs: isEn
          ? [
              `Hello, ${vars.userName}.`,
              `Your application to act as a Volunteer Curator for the ${vars.areaName} area has been approved.`,
            ]
          : [
              `Olá, ${vars.userName}.`,
              `Sua candidatura para atuar como Colaborador Voluntário na área de ${vars.areaName} foi aprovada.`,
            ],
        callout: {
          tone: 'success',
          text: isEn
            ? 'Remember to complete the mandatory verification checklist on every review. Each validated Study Unit grants 30 minutes of auditable complementary academic hours.'
            : 'Lembre-se de preencher o checklist obrigatório de verificação em cada revisão. Cada Unidade de Estudo validada computa 30 minutos de hora complementar auditável.',
        },
        cta: {
          label: isEn ? 'Open Curation Queue' : 'Abrir Fila de Curadoria',
          url: vars.queueUrl,
        },
      },
      [vars.queueUrl],
    );
  }

  if (vars.eventType === 'application_rejected') {
    const subject = isEn
      ? `Volunteer Curator application update — ${vars.areaName}`
      : `Atualização de candidatura à Curadoria Voluntária — ${vars.areaName}`;

    return buildRenderedMail(
      subject,
      {
        locale,
        instanceName,
        platformRootUrl,
        preheader: isEn
          ? `Update regarding your Volunteer Curator application for ${vars.areaName}.`
          : `Resultado da sua candidatura para Curadoria Voluntária em ${vars.areaName}.`,
        eyebrow: isEn ? 'Volunteer Curation' : 'Curadoria Voluntária',
        heading: isEn
          ? 'Update on your Volunteer Curator application'
          : 'Atualização sobre sua candidatura à Curadoria Voluntária',
        paragraphs: isEn
          ? [
              `Hello, ${vars.userName}.`,
              `Thank you for applying to contribute to ${vars.areaName}. At this moment, your application was not approved, and you may continue using the platform normally and reapply in future cycles.`,
            ]
          : [
              `Olá, ${vars.userName}.`,
              `Agradecemos o interesse em contribuir na área de ${vars.areaName}. Neste momento sua candidatura não foi aprovada, mas você pode continuar utilizando a plataforma normalmente e candidatar-se novamente em ciclos futuros.`,
            ],
        cta: {
          label: isEn ? 'Open Curation Queue' : 'Abrir Fila de Curadoria',
          url: vars.queueUrl,
        },
      },
      [vars.queueUrl],
    );
  }

  const count = vars.draftsCount ?? 1;
  const subject = isEn
    ? `${count} new draft(s) in Curation Queue — ${vars.areaName}`
    : `${count} novo(s) rascunho(s) na Fila de Curadoria — ${vars.areaName}`;

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName,
      platformRootUrl,
      preheader: isEn
        ? `${count} new draft(s) awaiting validation in ${vars.areaName}.`
        : `${count} novo(s) rascunho(s) aguardando validação em ${vars.areaName}.`,
      eyebrow: isEn ? 'Curation Queue' : 'Fila de Curadoria',
      heading: isEn
        ? `New drafts available in ${vars.areaName}`
        : `Novos rascunhos disponíveis em ${vars.areaName}`,
      paragraphs: isEn
        ? [
            `Hello, ${vars.userName}.`,
            `A new batch of ${count} draft(s) has entered the curation queue for your monitored area (${vars.areaName}).`,
          ]
        : [
            `Olá, ${vars.userName}.`,
            `Um novo lote com ${count} rascunho(s) entrou na fila de curadoria da área monitorada por você (${vars.areaName}).`,
          ],
      cta: {
        label: isEn ? 'Open Curation Queue' : 'Abrir Fila de Curadoria',
        url: vars.queueUrl,
      },
    },
    [vars.queueUrl],
  );
}

export function renderSystemTestTemplate(
  vars: SystemTestTemplateVars,
  locale: MailLocale,
): RenderedMail {
  const isEn = locale === 'en';
  const subject = isEn
    ? `Diagnostic test email — ${vars.instanceName}`
    : `E-mail de diagnóstico — ${vars.instanceName}`;

  return buildRenderedMail(
    subject,
    {
      locale,
      instanceName: vars.instanceName,
      platformRootUrl: vars.resolvedBaseUrl,
      preheader: isEn
        ? `Transactional email delivery verified via ${vars.driver}.`
        : `Disparo transacional validado via ${vars.driver}.`,
      eyebrow: isEn ? 'Instance Diagnostics' : 'Diagnóstico da Instância',
      heading: isEn
        ? 'Transactional email configuration verified'
        : 'Configuração de e-mail transacional validada',
      paragraphs: isEn
        ? [
            `Hello, ${vars.adminName}.`,
            'This is a real diagnostic email sent from your instance administrative panel to confirm that transactional email delivery and dynamic URL resolution are working properly.',
          ]
        : [
            `Olá, ${vars.adminName}.`,
            'Este é um e-mail real de diagnóstico enviado pelo painel administrativo da sua instância para confirmar que o envio transacional e a resolução dinâmica de URLs estão funcionando corretamente.',
          ],
      metaRows: [
        { label: isEn ? 'Active driver' : 'Driver ativo', value: vars.driver },
        { label: isEn ? 'Resolved base URL' : 'URL base detectada', value: vars.resolvedBaseUrl },
        { label: isEn ? 'Server timestamp' : 'Horário do servidor', value: vars.serverTimeIso },
      ],
      cta: {
        label: isEn ? 'Open platform' : 'Abrir plataforma',
        url: vars.resolvedBaseUrl,
      },
    },
    [vars.resolvedBaseUrl],
  );
}
