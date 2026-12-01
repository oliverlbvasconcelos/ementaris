export type DeploymentMode = 'cloud' | 'self-hosted';

export type Locale = 'pt' | 'en';

export type ThemeMode = 'light' | 'dark';

export type DatabaseStatus = 'connected' | 'disconnected';

export type Perspective =
  | 'SELF_LEARNER'
  | 'STUDENT'
  | 'FACULTY'
  | 'ADMIN'
  | 'COLLABORATOR'
  | 'HUB_ADMIN';

export type CollaboratorStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type StudyUnitStatus =
  | 'DRAFT_PENDING_CURATION'
  | 'APPROVED_PUBLISHED'
  | 'REJECTED'
  | 'SUSPENDED';

export type EngineVisibility = 'PRIVATE' | 'COMMUNITY_PENDING' | 'COMMUNITY_APPROVED';

export type OrganizationType = 'UNIVERSITY' | 'RESEARCH_GROUP' | 'INDEPENDENT';

export type OrganizationRole = 'ADMIN' | 'FACULTY' | 'STUDENT' | 'CURATOR';

export type MembershipStatus = 'ACTIVE' | 'SUSPENDED';

export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type CurriculumStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';

export interface SystemHealth {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  deploymentMode: DeploymentMode;
  database: {
    status: DatabaseStatus;
    latencyMs: number | null;
  };
  timestamp: string;
}

export interface SystemInfo {
  name: string;
  version: string;
  deploymentMode: DeploymentMode;
  instanceMode?: 'hub' | 'self-hosted';
  supportedLocales: Locale[];
  phase: string;
  capabilities: {
    cloudHosted: boolean;
    selfHostedSupported: boolean;
    commercialLayerEnabled: false;
    aiEnvConfigured?: boolean;
  };
  federation?: {
    hubCentralUrl: string;
    readEnabled: boolean;
    publishPublicUnits: boolean;
  };
}

export type DemoPersonaKey =
  | 'demo_autodidata'
  | 'demo_estudante'
  | 'demo_colaborador'
  | 'demo_docente'
  | 'demo_admin_ies'
  | 'demo_admin_hub';

export interface DemoPersonaSummary {
  shortLabel: string;
  roleTitle: string;
  academicAffiliation: string;
  description: string;
  activePermissions: string[];
  recommendedActions: Array<{
    label: string;
    route: string;
    hint: string;
  }>;
  defaultRoute: string;
}

export interface DemoPersonaItem {
  personaKey: DemoPersonaKey;
  shortLabel: string;
  fullName: string;
  initials: string;
  email: string;
  avatarUrl: string | null;
  perspective: Perspective;
  roleLabel: string;
  institutionName: string | null;
  summary: DemoPersonaSummary;
}

export interface AuthUserSummary {
  id: string;
  email: string;
  username?: string | null;
  fullName: string;
  locale: Locale;
  emailVerified: boolean;
  avatarUrl?: string | null;
  termsAcceptedAt?: string | null;
  perspective: Perspective;
  interests: string[];
  onboardingCompleted: boolean;
  personalSpaceId: string | null;
  isDemo?: boolean;
  demoSessionId?: string | null;
  demoPersonaKey?: DemoPersonaKey | null;
  demoPersonaSummary?: DemoPersonaSummary | null;
  isHubAdmin?: boolean;
  cloudPlanActive?: boolean;
  collaboratorStatus?: CollaboratorStatus;
  collaboratorAreas?: string[];
  lattesUrl?: string | null;
  githubUrl?: string | null;
  linkedinUrl?: string | null;
}

export interface AuthSessionResponse {
  token: string;
  accessToken?: string;
  expiresAt: string;
  user: AuthUserSummary;
  isDemo?: boolean;
  activePersona?: DemoPersonaItem | null;
  devVerificationToken?: string;
}

export interface DemoExitResponse {
  exited: true;
  redirectTo: string;
  loginUrl: string;
  message: string;
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export interface PersonalResourceItem {
  id: string;
  personalSpaceId: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PersonalSpaceResponse {
  id: string;
  name: string;
  userId: string;
  resources: PersonalResourceItem[];
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  type: OrganizationType;
  description: string | null;
  myRole?: OrganizationRole | null;
  myStatus?: MembershipStatus | null;
  createdAt: string;
}

export interface MembershipRequestItem {
  id: string;
  organizationId: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  requestedRole: OrganizationRole;
  justification: string | null;
  status: RequestStatus;
  createdAt: string;
}

export interface OrganizationMemberItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: OrganizationRole;
  status: MembershipStatus;
  createdAt: string;
}

export interface AcademicProgramItem {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  degreeLevel: string;
  description: string | null;
  createdAt: string;
}

export interface CurriculumVersionItem {
  id: string;
  programId: string;
  organizationId: string;
  versionCode: string;
  title: string;
  effectiveYear: number;
  status: CurriculumStatus;
  createdAt: string;
}

export interface CurriculumComponentItem {
  id: string;
  curriculumVersionId: string;
  organizationId: string;
  code: string;
  name: string;
  semester: number;
  workloadHours: number;
  credits: number;
  syllabus: string;
  objectives: string | null;
  bibliography: string | null;
  prerequisites: Array<{ id: string; code: string; name: string }>;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorEmail: string | null;
  organizationId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: unknown;
  createdAt: string;
}

// ==========================================
// Fase 4: Importação Documental e Comparação
// ==========================================

export type DocumentFormat = 'PDF' | 'DOCX' | 'CSV' | 'XLSX';

export type DocumentStatus =
  | 'UPLOADED'
  | 'EXTRACTED'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'FAILED';

export interface ExtractedComponentCandidate {
  code: string;
  name: string;
  semester: number;
  workloadHours: number;
  credits: number;
  syllabus: string;
  objectives: string | null;
  bibliography: string | null;
  prerequisitesCodes: string[];
  confidence: number;
  evidence: string;
  uncertainties: string[];
}

export interface DiffModifiedField {
  field:
    | 'name'
    | 'semester'
    | 'workloadHours'
    | 'credits'
    | 'syllabus'
    | 'objectives'
    | 'bibliography'
    | 'prerequisites';
  before: string | number | null;
  after: string | number | null;
}

export interface CurriculumDiffSummary {
  baseCurriculumId: string | null;
  baseCurriculumTitle: string | null;
  similarityScore: number;
  added: ExtractedComponentCandidate[];
  removed: Array<{ id: string; code: string; name: string; semester: number; workloadHours: number }>;
  modified: Array<{
    code: string;
    name: string;
    changes: DiffModifiedField[];
    candidate: ExtractedComponentCandidate;
  }>;
  unchangedCount: number;
  ambiguous: Array<{
    code: string;
    name: string;
    reason: string;
    candidate: ExtractedComponentCandidate;
  }>;
}

export interface DocumentReviewItem {
  id: string;
  reviewerId: string;
  reviewerEmail: string | null;
  decision: 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  notes: string | null;
  createdAt: string;
}

export interface DocumentImportItem {
  id: string;
  organizationId: string;
  uploadedById: string;
  programId: string | null;
  baseCurriculumId: string | null;
  approvedCurriculumId: string | null;
  fileName: string;
  mimeType: string;
  format: DocumentFormat;
  sizeBytes: number;
  sha256: string;
  status: DocumentStatus;
  duplicateOfId: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  extraction?: {
    id: string;
    detectedProgramName: string | null;
    detectedVersionCode: string | null;
    overallConfidence: number;
    items: ExtractedComponentCandidate[];
    diffSummary: CurriculumDiffSummary | null;
    warnings: string[];
  } | null;
  reviews?: DocumentReviewItem[];
}

// ==========================================
// Fase 5: Catálogo de Fontes e Conectores
// ==========================================

export type SourceCategory =
  | 'BRAZILIAN_PUBLIC'
  | 'INTERNATIONAL_ACADEMIC'
  | 'CODE_REPOSITORY'
  | 'RSS_FEED'
  | 'CUSTOM';

export type SourceOperationalStatus = 'ACTIVE' | 'DEGRADED' | 'INACTIVE';

export type SourceAuthType = 'NONE' | 'API_KEY' | 'USER_AGENT';

export interface SourceCatalogItem {
  id: string;
  slug: string;
  name: string;
  category: SourceCategory;
  description: string;
  documentationUrl: string | null;
  officialUrl: string;
  license: string;
  authType: SourceAuthType;
  rateLimitPerMinute: number;
  updateFrequency: string;
  operationalStatus: SourceOperationalStatus;
  attributionPolicy: string;
  limitations: string | null;
  isBuiltIn: boolean;
  createdAt: string;
}

export interface SourceSearchCandidate {
  externalId: string;
  title: string;
  authors: string[];
  publishedAt: string | null;
  url: string;
  doi: string | null;
  abstract: string | null;
  keywords: string[];
  license: string | null;
  attribution: string;
  rawMetadata?: Record<string, unknown>;
}

export interface SourceRecordItem {
  id: string;
  sourceId: string;
  sourceSlug: string;
  sourceName: string;
  organizationId: string | null;
  externalId: string;
  title: string;
  authors: string[];
  publishedAt: string | null;
  collectedAt: string;
  url: string;
  doi: string | null;
  abstract: string | null;
  keywords: string[];
  license: string | null;
  attribution: string;
  validationStatus: string;
  createdAt: string;
}

export interface SourceSearchResponse {
  source: SourceCatalogItem;
  query: string;
  fromCache: boolean;
  durationMs: number;
  candidates: SourceSearchCandidate[];
}

export interface IntegrationLogItem {
  id: string;
  sourceId: string;
  sourceSlug: string;
  organizationId: string | null;
  query: string;
  status: string;
  httpStatus: number | null;
  durationMs: number;
  resultCount: number;
  errorMessage: string | null;
  createdAt: string;
}

// ==========================================
// Fase 6: Motor de Conhecimento Curricular
// ==========================================

export type SourceLinkType =
  | 'PRIMARY_BIBLIOGRAPHY'
  | 'COMPLEMENTARY'
  | 'REGULATORY'
  | 'RESEARCH';

export type ProposalStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'APPLIED';

export interface CurriculumSourceLinkItem {
  id: string;
  organizationId: string;
  componentId: string;
  sourceRecordId: string;
  linkType: SourceLinkType;
  relevanceScore: number;
  rationale: string | null;
  createdAt: string;
  sourceRecord: SourceRecordItem;
}

export interface CurriculumGapAnalysis {
  componentId: string;
  componentCode: string;
  componentName: string;
  themes: string[];
  linkedSourcesCount: number;
  gaps: Array<{
    code: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH';
    message: string;
  }>;
  recommendations: string[];
}

export interface ProposalExtractedData {
  componentCode: string;
  componentName: string;
  currentSyllabus: string;
  currentBibliography: string | null;
  linkedSources: Array<{
    recordId: string;
    title: string;
    authors: string[];
    publishedAt: string | null;
    doi: string | null;
    url: string;
    sourceName: string;
    attribution: string;
  }>;
}

export interface ProposalSystemInferences {
  themes: string[];
  gapsDetected: Array<{ code: string; severity: string; message: string }>;
  coverageScore: number;
  recencyAssessment: string;
}

export interface ProposalAiContent {
  provider: string;
  model: string;
  isDeterministicFallback: boolean;
  proposedSyllabus: string;
  proposedObjectives: string;
  proposedBibliography: string;
  complementaryMaterials: string[];
  justification: string;
}

export interface GeneratedProposalItem {
  id: string;
  organizationId: string;
  componentId: string;
  createdById: string;
  reviewedById: string | null;
  title: string;
  status: ProposalStatus;
  extractedData: ProposalExtractedData;
  systemInferences: ProposalSystemInferences;
  aiContent: ProposalAiContent;
  citedRecordIds: string[];
  editedSyllabus: string | null;
  editedBibliography: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// Fase 7: Aprendizagem Autodidata e Pessoal
// ==========================================

export type LearningPathStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export interface CollectionItemEntry {
  id: string;
  collectionId: string;
  title: string;
  url: string | null;
  notes: string | null;
  tags: string[];
  createdAt: string;
}

export interface PersonalCollectionItem {
  id: string;
  personalSpaceId: string;
  name: string;
  description: string | null;
  items: CollectionItemEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface LearningPathStepItem {
  id: string;
  learningPathId: string;
  orderIndex: number;
  title: string;
  notes: string | null;
  resourceUrl: string | null;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface LearningPathItem {
  id: string;
  personalSpaceId: string;
  componentId: string | null;
  componentCode?: string | null;
  componentName?: string | null;
  title: string;
  description: string | null;
  goal: string | null;
  status: LearningPathStatus;
  progressPercent: number;
  steps: LearningPathStepItem[];
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// Fase 8: Turmas, Materiais e Atividades
// ==========================================

export type ClassRole = 'TEACHER' | 'STUDENT';
export type MaterialType = 'READING' | 'SLIDES' | 'VIDEO' | 'LINK' | 'REPOSITORY' | 'GUIDE';
export type ActivityType = 'EXERCISE' | 'SEMINAR' | 'PROJECT_GUIDE' | 'READING_GUIDE' | 'DISCUSSION';
export type ClassVisibility = 'CLASS_ONLY' | 'ORG_MEMBERS';

export interface CourseClassItem {
  id: string;
  organizationId: string;
  componentId: string | null;
  componentCode: string | null;
  componentName: string | null;
  code: string;
  name: string;
  term: string;
  description: string | null;
  inviteCode: string | null;
  isActive: boolean;
  myClassRole: ClassRole | null;
  memberCount: number;
  createdAt: string;
}

export interface ClassMemberItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: ClassRole;
  createdAt: string;
}

export interface TeachingMaterialItem {
  id: string;
  organizationId: string;
  classId: string;
  componentId: string | null;
  title: string;
  description: string | null;
  materialType: MaterialType;
  url: string | null;
  content: string | null;
  visibility: ClassVisibility;
  published: boolean;
  createdAt: string;
}

export interface LearningActivityItem {
  id: string;
  organizationId: string;
  classId: string;
  componentId: string | null;
  title: string;
  instructions: string;
  activityType: ActivityType;
  estimatedMinutes: number | null;
  dueDate: string | null;
  visibility: ClassVisibility;
  published: boolean;
  createdAt: string;
}

// ==========================================
// Fase 9: Comunidade e Publicação Voluntária
// ==========================================

export type CommunityVisibility = 'PRIVATE' | 'PUBLIC';
export type CommunityPublicationStatus = 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';

export interface CommunityResourceItem {
  id: string;
  authorUserId: string;
  authorName: string;
  organizationId: string | null;
  title: string;
  summary: string;
  content: string;
  subjectArea: string;
  license: string;
  tags: string[];
  visibility: CommunityVisibility;
  publicationStatus: CommunityPublicationStatus;
  currentVersion: number;
  averageRating: number | null;
  ratingCount: number;
  bookmarkCount: number;
  copyCount: number;
  isBookmarkedByMe?: boolean;
  publishedAt: string | null;
  unpublishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceCopyItem {
  id: string;
  sourceResourceId: string;
  targetPersonalResId: string;
  originalAuthorName: string;
  originalTitle: string;
  originalVersion: number;
  sourcePublicationStatus: CommunityPublicationStatus;
  createdAt: string;
}

// ==========================================
// E-mails Transacionais (Cloud & Self-Hosted)
// ==========================================

export type MailDriver = 'resend' | 'smtp' | 'console' | 'disabled';
export type MailSettingsOrigin = 'env' | 'database';

export interface InstanceMailSettingsResponse {
  driver: MailDriver;
  origin: MailSettingsOrigin;
  isLockedByEnv: boolean;
  appWebUrl: string | null;
  resolvedBaseUrl: string;
  fromName: string;
  fromEmail: string;
  replyTo: string | null;
  smtpHost: string | null;
  smtpPort: number | null;
  smtpSecure: boolean;
  smtpUser: string | null;
  hasSecret: boolean;
  secretHint: string | null;
  updatedAt: string | null;
}

export interface UpdateInstanceMailSettingsRequest {
  driver: MailDriver;
  appWebUrl?: string | null;
  fromName: string;
  fromEmail: string;
  replyTo?: string | null;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecure?: boolean;
  smtpUser?: string | null;
  secret?: string | null;
}

export interface SendTestMailResponse {
  success: boolean;
  driver: MailDriver;
  resolvedBaseUrl: string;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
}

// ==========================================
// Plataforma Editorial Ementaris (7 Páginas & 7 Perfis)
// ==========================================

export interface KnowledgeAreaItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  color: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface StudyUnitVerifiedFact {
  statement: string;
  sourceTitle: string;
  sourceUrl: string;
  citationExcerpt: string;
  verified: boolean;
}

export interface StudyUnitInterpretation {
  claim: string;
  rationale: string;
}

export interface StudyUnitUncertainty {
  point: string;
  note: string;
}

export interface StudyUnitCitedSource {
  title: string;
  authors?: string[];
  url: string;
  excerpt: string;
  sourceSlug?: string;
  doi?: string;
  venue?: string | null;
  year?: number | null;
}

export interface MracBreakdown {
  relevance: number;
  recency: number;
  sourceAuthority: number;
  curriculumFit: number;
  epistemicClarity: number;
  practicalApplicability: number;
}

export interface CurationChecklist {
  sourceExists: boolean;
  metadataChecked: boolean;
  excerptSupportsClaim: boolean;
  curriculumAdherence: boolean;
}

export interface StudyUnitPersonRef {
  id: string;
  slug: string | null;
  fullName: string;
  avatarUrl: string | null;
  isPublic: boolean;
}

export interface StudyUnitCuratorCredit {
  id: string;
  slug: string | null;
  fullName: string;
  avatarUrl: string | null;
  isPublic: boolean;
  lattesUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
}

export interface StudyUnitItem {
  id: string;
  code: string;
  title: string;
  subtitle: string | null;
  coverImageUrl: string | null;
  summary: string;
  argumentation: string;
  areaSlug: string;
  areaName: string;
  organizationId: string | null;
  organizationSlug?: string | null;
  organizationName: string | null;
  organizationLogoUrl?: string | null;
  organizationIsPublic?: boolean;
  programId: string | null;
  programName: string | null;
  componentId: string | null;
  componentName: string | null;
  engineId: string | null;
  engineName: string | null;
  author?: StudyUnitPersonRef | null;
  status: StudyUnitStatus;
  verifiedFacts: StudyUnitVerifiedFact[];
  interpretations: StudyUnitInterpretation[];
  uncertainties: StudyUnitUncertainty[];
  citedSources: StudyUnitCitedSource[];
  practicalActivity: string | null;
  mracScore: number;
  mracBreakdown: MracBreakdown;
  linkType: string;
  promptVersion: string;
  modelUsed: string;
  tokensConsumed: number;
  starCount: number;
  isStarredByMe: boolean;
  commentCount: number;
  curator: StudyUnitCuratorCredit | null;
  curatedAt: string | null;
  curationChecklist: CurationChecklist | null;
  curationDecisionNote: string | null;
  creditMinutesAwarded: number;
  /** Notas metodológicas/pedagógicas do curador (públicas na unidade publicada). */
  curatorNotes?: string | null;
  /** Trechos alterados/acrescentados pela curadoria humana em relação ao texto da IA. */
  humanEditsDiff?: HumanEditDiffItem[];
  /** Hash do certificado de horas complementares do curador (quando publicada). */
  curatorCertificateHash?: string | null;
  publishedAt: string | null;
  createdAt: string;
}

export type HumanEditField =
  | 'title'
  | 'summary'
  | 'argumentation'
  | 'verifiedFacts'
  | 'interpretations'
  | 'uncertainties'
  | 'practicalActivity';

export interface HumanEditDiffItem {
  field: HumanEditField;
  /** Para listas (fatos/interpretações/incertezas): índice do item; senão null. */
  itemIndex: number | null;
  /** 'modified' = trecho reescrito; 'added' = trecho acrescentado pelo curador; 'removed' = removido. */
  kind: 'modified' | 'added' | 'removed';
  original: string;
  revised: string;
  note: string | null;
  editedAt: string;
  editedById: string;
  editedByName: string;
  editedByAffiliation: string | null;
}

/** Card resumido da fila pública de rascunhos (nunca contém o texto completo). */
export interface DraftCardItem {
  id: string;
  code: string;
  title: string;
  areaSlug: string;
  areaName: string;
  componentId: string | null;
  componentName: string | null;
  programName: string | null;
  summaryExcerpt: string;
  /** Nota MRAC 0–100. */
  mracScore: number;
  mracBand: 'PRIORITY' | 'ORDINARY';
  primarySourceTitle: string | null;
  primarySourceVenue: string | null;
  primarySourceYear: number | null;
  primarySourceUrl: string | null;
  createdAt: string;
}

/** Dados para a página inteira de curadoria (/curadoria/:id). */
export interface CurationDraftDetail {
  unit: StudyUnitItem;
  /** Snapshot imutável do que a IA gerou — base do diff. */
  aiOriginalSnapshot: {
    title: string;
    summary: string;
    argumentation: string;
    verifiedFacts: StudyUnitVerifiedFact[];
    interpretations: StudyUnitInterpretation[];
    uncertainties: StudyUnitUncertainty[];
    practicalActivity: string | null;
  };
  evidence: {
    pautaId: string | null;
    sourceName: string | null;
    sourceUrl: string | null;
    persistentId: string | null;
    authors: string[];
    year: number | null;
    venue: string | null;
    abstractExcerpt: string | null;
    mracScore100: number | null;
    mracBreakdown: PautaMracCriterionScore[] | null;
    curriculumLinkType: string | null;
    curriculumExcerpt: string | null;
  };
}

export interface CurationEditsPayload {
  title?: string;
  summary?: string;
  argumentation?: string;
  practicalActivity?: string;
  verifiedFacts?: StudyUnitVerifiedFact[];
  interpretations?: StudyUnitInterpretation[];
  uncertainties?: StudyUnitUncertainty[];
  curatorNotes?: string;
  /** Justificativa por campo: chave 'summary' ou 'verifiedFacts:2'. */
  editNotes?: Record<string, string>;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type EngineRunStatus = 'running' | 'completed' | 'failed';

export interface EngineRunEvent {
  at: string;
  worker: number | null;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export interface EngineRunItem {
  id: string;
  engineId: string;
  status: EngineRunStatus;
  trigger: string;
  currentWorker: number;
  currentMessage: string | null;
  topic: string | null;
  queryUsed: string | null;
  plannedCount: number;
  collectedCount: number;
  duplicatesSkipped: number;
  verifiedCount: number;
  scoredCount: number;
  retainedCount: number;
  draftsCreated: number;
  pagesFetched: number;
  warnings: string[];
  events: EngineRunEvent[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
  elapsedMs: number;
}

export interface StudyUnitCommentItem {
  id: string;
  unitId: string;
  classId: string | null;
  authorUserId: string;
  authorName: string;
  parentId: string | null;
  content: string;
  suggestedSourceUrl: string | null;
  isHidden: boolean;
  createdAt: string;
}

export interface EditorialEngineItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  areaSlug: string;
  ownerUserId: string;
  ownerSlug?: string | null;
  ownerName: string;
  ownerAvatarUrl?: string | null;
  ownerIsPublic?: boolean;
  ownerLattesUrl: string | null;
  ownerGithubUrl: string | null;
  organizationId: string | null;
  organizationSlug?: string | null;
  organizationName: string | null;
  organizationLogoUrl?: string | null;
  organizationIsPublic?: boolean;
  sourceSlugs: string[];
  promptTemplate: string;
  promptVersion: string;
  modelName: string;
  mracWeights: MracBreakdown;
  rules: Record<string, unknown>;
  visibility: EngineVisibility;
  cadence?: EngineCadence;
  status?: EngineStatus;
  runInitialTest?: boolean;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  curriculumContext?: string | null;
  linkedProgramIds?: string[];
  linkedComponentIds?: string[];
  filters?: EngineSourceFilters;
  extractionPrompt?: string | null;
  mracScoringPrompt?: string | null;
  synthesisPrompt?: string | null;
  termsAcceptedAt?: string | null;
  termsVersion?: string | null;
  institutionApproved: boolean;
  importedFromId: string | null;
  tokenBudgetMonthly: number;
  tokensUsed: number;
  unitsGeneratedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CollaboratorCreditsSummary {
  collaboratorStatus: CollaboratorStatus;
  collaboratorAreas: string[];
  lattesUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  orcidUrl?: string | null;
  approvedUnitsCount: number;
  totalCreditMinutes: number;
  totalCreditHours: number;
  certificateHash: string | null;
  certificateRevoked?: boolean;
  statement: Array<{
    unitId: string;
    unitCode: string;
    unitTitle: string;
    areaSlug: string;
    curatedAt: string;
    creditMinutes: number;
  }>;
}

export interface PublicCertificateVerificationResult {
  valid: boolean;
  revoked: boolean;
  revocationReason?: string | null;
  certificateHash: string;
  curatorName?: string;
  lattesUrl?: string | null;
  githubUrl?: string | null;
  orcidUrl?: string | null;
  approvedUnitsCount?: number;
  totalCreditMinutes?: number;
  totalCreditHours?: number;
  verifiedAt: string;
}

export interface CollaboratorApplicationItem {
  id: string;
  userId: string;
  userFullName: string;
  userEmail: string;
  requestedAreas: string[];
  motivation: string;
  lattesUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  status: RequestStatus;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface ExploreCatalogResponse {
  universities: Array<{
    id: string;
    name: string;
    slug: string;
    type: OrganizationType;
    description: string | null;
    programsCount: number;
    programs: Array<{ id: string; code: string; name: string; degreeLevel: string; curriculaCount: number }>;
  }>;
  openClasses: Array<{
    id: string;
    code: string;
    name: string;
    term: string;
    description: string | null;
    organizationId: string;
    organizationName: string;
    componentName: string | null;
    memberCount: number;
  }>;
  collaborators: Array<{
    id: string;
    fullName: string;
    areas: string[];
    lattesUrl: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
    curatedCount: number;
    creditMinutes: number;
    recentCuratedUnits: Array<{
      id: string;
      code: string;
      title: string;
      areaSlug: string;
      curatedAt: string;
    }>;
  }>;
  sources: SourceCatalogItem[];
}

export interface ClassStudyUnitItem {
  id: string;
  classId: string;
  unitId: string;
  note: string | null;
  sharedByName: string;
  createdAt: string;
  unit: StudyUnitItem;
}

export interface GovernanceOverviewResponse {
  deploymentMode: DeploymentMode;
  settings: {
    syncEnabled: boolean;
    syncHubUrl: string | null;
    lgpdAnonymizeUsers: boolean;
    monthlyTokenLimit: number;
    mracDefaultCriteria: MracBreakdown;
    updatedAt: string;
  };
  tokenStats: {
    totalTokensUsed: number;
    monthlyTokenLimit: number;
    enginesCount: number;
    publishedUnitsCount: number;
    draftUnitsCount: number;
  };
  pendingCollaboratorApps: CollaboratorApplicationItem[];
  pendingCommunityEngines: EditorialEngineItem[];
  areas: KnowledgeAreaItem[];
  managedUsers: Array<{
    id: string;
    fullName: string;
    email: string;
    perspective: Perspective;
    isHubAdmin: boolean;
    cloudPlanActive: boolean;
    collaboratorStatus: CollaboratorStatus;
  }>;
}

export interface EngineTestPreview {
  engineId: string;
  engineName: string;
  topic: string;
  matchedSources: Array<{ slug: string; name: string; url: string }>;
  estimatedMracScore: number;
  previewSummary: string;
  providerMode: 'ai' | 'deterministic';
}

export interface InstitutionEditorialSummary {
  organizationId: string;
  mracCriteria: MracBreakdown;
  orgEngines: EditorialEngineItem[];
  orgUnits: StudyUnitItem[];
}


// ==========================================
// SUPERADMIN PANEL (HUB CENTRAL & GOVERNANÇA GLOBAL)
// ==========================================

export interface SuperadminOverviewResponse {
  windowDays: number;
  kpis: {
    publishedUnits: number;
    draftUnits: number;
    rejectedUnits: number;
    suspendedUnits: number;
    engines: {
      total: number;
      officialHub: number;
      community: number;
      selfHostedFederated: number;
    };
    usersByJourney: Record<string, number>;
    organizationsCount: number;
    programsCount: number;
    lastMecSyncAt: string | null;
    complementaryHoursIssued: number;
  };
  financialHealth: {
    totalTokens: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
    dailyCostLimitUsd: number;
    monthlyTokenLimit: number;
    mracRetentionRatePct: number;
    mracBlockedCount: number;
    totalEvaluatedWindow: number;
    byModel: Array<{
      model: string;
      unitsGenerated: number;
      totalTokens: number;
      inputTokens: number;
      outputTokens: number;
      estimatedCostUsd: number;
    }>;
  };
  operationalHealth: {
    backgroundJobs: {
      pending: number;
      processing: number;
      completed: number;
      failed: number;
    };
    connectors: Array<{
      id: string;
      slug: string;
      name: string;
      category: string;
      operationalStatus: string;
      recentRequests: number;
      recentFailures: number;
      avgLatencyMs: number | null;
      lastCheckedAt: string | null;
    }>;
  };
}

export interface SuperadminEngineItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  areaSlug: string;
  ownerUserId: string;
  ownerName: string;
  ownerEmail: string;
  organizationName: string | null;
  sourceSlugs: string[];
  promptTemplate: string;
  promptVersion: string;
  modelName: string;
  mracWeights: Record<string, number>;
  rules: Record<string, unknown>;
  visibility: EngineVisibility;
  isOfficialHub: boolean;
  cronSchedule: string | null;
  lastRunAt: string | null;
  tokenBudgetMonthly: number;
  tokensUsed: number;
  unitsGeneratedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SuperadminEnginesResponse {
  areas: KnowledgeAreaItem[];
  sources: Array<{ slug: string; name: string; operationalStatus: string }>;
  officialEngines: SuperadminEngineItem[];
  communityPendingQueue: SuperadminEngineItem[];
}

export interface SuperadminCurationResponse {
  applications: Array<{
    id: string;
    userId: string;
    userFullName: string;
    userEmail: string;
    requestedAreas: string[];
    academicAffiliation: string | null;
    institutionName: string | null;
    motivation: string;
    lattesUrl: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
    orcidUrl: string | null;
    status: RequestStatus;
    reviewNotes: string | null;
    reviewedByName: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
  collaboratorsRanking: Array<{
    userId: string;
    fullName: string;
    email: string;
    areas: string[];
    cloudPlanActive: boolean;
    cloudMonthlyQuota: number;
    approvedUnits: number;
    rejectedUnits: number;
    approvalRatePct: number;
    complementaryHours: number;
    certificateHash: string;
    certificateRevoked: boolean;
  }>;
  units: Array<{
    id: string;
    code: string;
    title: string;
    areaSlug: string;
    status: StudyUnitStatus;
    mracScore: number;
    authorName: string | null;
    curatedByName: string | null;
    curationDecisionNote: string | null;
    publishedAt: string | null;
    updatedAt: string;
  }>;
}

export interface SuperadminCatalogResponse {
  mecSync: {
    lastSyncAt: string | null;
    lastSyncSummary: Record<string, unknown> | null;
    totalOrganizations: number;
    totalPrograms: number;
  };
  universityClaims: Array<{
    id: string;
    kind: 'claim';
    userId: string;
    userFullName: string;
    userEmail: string;
    institutionalEmail: string;
    organizationId: string;
    organizationName: string;
    requestedRole: OrganizationRole;
    documentationNote: string | null;
    status: RequestStatus;
    createdAt: string;
  }>;
  pendingMembershipRequests: Array<{
    id: string;
    kind: 'membership';
    userId: string;
    userFullName: string;
    userEmail: string;
    institutionalEmail: string;
    organizationId: string;
    organizationName: string;
    requestedRole: OrganizationRole;
    documentationNote: string | null;
    status: RequestStatus;
    createdAt: string;
  }>;
  ppcs: Array<{
    id: string;
    title: string;
    versionCode: string;
    effectiveYear: number;
    status: CurriculumStatus;
    programName: string;
    programCode: string;
    organizationName: string;
    componentsCount: number;
    updatedAt: string;
  }>;
  sources: Array<{
    id: string;
    slug: string;
    name: string;
    category: string;
    officialUrl: string;
    operationalStatus: string;
    isBuiltIn: boolean;
  }>;
  sourceRequests?: SourceRequestItem[];
  blockedDomains: string[];
}

export interface SuperadminUserRow {
  id: string;
  fullName: string;
  email: string;
  isHubAdmin: boolean;
  isActive: boolean;
  emailVerified: boolean;
  perspective: Perspective;
  collaboratorStatus: CollaboratorStatus;
  collaboratorAreas: string[];
  cloudPlanActive: boolean;
  cloudMonthlyQuota: number;
  organizations: Array<{ id: string; name: string; role: OrganizationRole }>;
  createdAt: string;
}

export interface SuperadminUsersPageResponse {
  total: number;
  page: number;
  pageSize: number;
  items: SuperadminUserRow[];
}

export interface SuperadminUserDetailResponse extends SuperadminUserRow {
  locale: string;
  emailVerifiedAt: string | null;
  sponsoredQuotaReason: string | null;
  classes: Array<{ id: string; code: string; name: string; term: string; role: string }>;
  engines: Array<{ id: string; name: string; areaSlug: string; visibility: string; tokensUsed: number }>;
  curationHistory: Array<{
    id: string;
    code: string;
    title: string;
    status: string;
    curatedAt: string | null;
  }>;
  sessions: Array<{
    id: string;
    userAgent: string | null;
    ipAddress: string | null;
    createdAt: string;
    expiresAt: string;
    revokedAt: string | null;
  }>;
}

export interface SuperadminFederationResponse {
  settings: {
    syncEnabled: boolean;
    syncHubUrl: string | null;
    lgpdAnonymizeUsers: boolean;
    freeMonthlyExecutions: number;
    cloudMonthlyExecutions: number;
    monthlyTokenLimit: number;
  };
  instances: Array<{
    id: string;
    name: string;
    organizationName: string;
    baseUrl: string;
    platformVersion: string;
    syncMode: string;
    status: string;
    sharedUnitsCount: number;
    lastHeartbeatAt: string | null;
    revokedReason: string | null;
    createdAt: string;
  }>;
  sponsoredUsers: Array<{
    id: string;
    fullName: string;
    email: string;
    cloudPlanActive: boolean;
    cloudMonthlyQuota: number;
    sponsoredQuotaReason: string | null;
  }>;
}

export interface SuperadminInfrastructureResponse {
  aiLimits: {
    dailyCostLimitUsd: number;
    monthlyTokenLimit: number;
    defaultSynthesisModel: string;
    defaultMracModel: string;
    hasAiApiKey?: boolean;
    aiApiKeyHint?: string | null;
    aiApiUrl?: string | null;
    aiModel?: string | null;
    aiKeyOrigin?: 'database' | 'env' | 'none';
  };
  auditLogs: Array<{
    id: string;
    actorUserId: string | null;
    actorName: string;
    actorEmail: string | null;
    action: string;
    targetType: string;
    targetId: string;
    ipAddress: string | null;
    beforeSnapshot: unknown;
    afterSnapshot: unknown;
    metadata: unknown;
    createdAt: string;
  }>;
  integrationLogs: Array<{
    id: string;
    sourceName: string;
    query: string;
    status: string;
    httpStatus: number | null;
    durationMs: number;
    resultCount: number;
    errorMessage: string | null;
    createdAt: string;
  }>;
}

// ==========================================
// CATÁLOGO OFICIAL e-MEC / INEP (IES & CURSOS)
// ==========================================

export interface CatalogUniversityItem {
  id: string;
  name: string;
  slug: string;
  acronym: string | null;
  mecIesCode: number | null;
  category: string | null;
  organizationType: string | null;
  uf: string | null;
  municipality: string | null;
  municipalityIbgeCode: string | null;
  status: string;
  source: string | null;
  description: string | null;
  coursesCount: number;
  curriculaCount: number;
  hasInstitutionalAdmin: boolean;
}

export interface CatalogCourseItem {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  degreeLevel: string;
  mecCourseCode: number | null;
  degree: string | null;
  modality: string | null;
  cineAreaCode: string | null;
  cineAreaName: string | null;
  ementarisAreaSlug: string | null;
  uf: string | null;
  municipality: string | null;
  status: string;
  source: string | null;
  curriculaCount: number;
  university?: {
    id: string;
    name: string;
    acronym: string | null;
    mecIesCode: number | null;
    category: string | null;
    uf: string | null;
    municipality: string | null;
  };
}

export interface PaginatedCatalogResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CatalogUniversitiesResponse extends PaginatedCatalogResponse<CatalogUniversityItem> {
  filters?: {
    ufs: string[];
    categories: string[];
  };
}

export interface CatalogUniversityCoursesResponse extends PaginatedCatalogResponse<CatalogCourseItem> {
  university: CatalogUniversityItem;
}

export interface MecSyncJobStatusResponse {
  totalMecUniversities: number;
  totalMecCourses: number;
  recentJobs: Array<{
    id: string;
    status: string;
    attempts: number;
    lastError: string | null;
    createdAt: string;
    completedAt: string | null;
    payload: Record<string, unknown>;
  }>;
}

// ==========================================
// EDITORIAL ENGINE WIZARD, CONNECTORS, PAUTAS KANBAN & SOURCE REQUESTS
// ==========================================

export type EngineCadence = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'MANUAL';
export type EngineStatus = 'ACTIVE' | 'PAUSED' | 'RUNNING_INITIAL_TEST' | 'RUNNING';

export interface EngineSourceFilters {
  languages: string[];
  windowDays: number;
  includeKeywords: string[];
  excludeKeywords: string[];
  requirePersistentId: boolean;
  openAccessOnly?: boolean;
  customRssUrls?: string[];
  customOaiUrls?: string[];
}

export interface MracSixWeightsPct {
  relevanciaFormativa: number;
  qualidadeEvidencia: number;
  impactoPotencial: number;
  complementacaoCurricular: number;
  potencialPedagogico: number;
  atualidade: number;
}

export interface EngineWizardPreset {
  areaSlug: string;
  areaName: string;
  defaultEngineName: string;
  defaultDescription: string;
  defaultCurriculumContext: string;
  recommendedSourceSlugs: string[];
  filters: EngineSourceFilters;
  mracWeightsPct: MracSixWeightsPct;
  prompts: {
    version: string;
    extractionPrompt: string;
    mracScoringPrompt: string;
    synthesisPrompt: string;
  };
}

export type SourceRequestType =
  | 'SCIENTIFIC_PORTAL'
  | 'PUBLIC_LEGISLATION'
  | 'OPEN_DATA'
  | 'RSS_OAI';

export type SourceRequestStatus = 'pending' | 'approved' | 'rejected';

export interface SourceRequestItem {
  id: string;
  requestedById: string;
  requesterName: string;
  requesterEmail: string;
  name: string;
  officialUrl: string;
  sourceType: SourceRequestType;
  justification: string;
  status: SourceRequestStatus;
  reviewNotes: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  approvedSourceId: string | null;
  createdAt: string;
}

export type PautaStage =
  | 'COLLECTED'
  | 'VERIFIED'
  | 'MRAC_SCORED'
  | 'SYNTHESIZING'
  | 'DRAFT_READY'
  | 'PUBLISHED'
  | 'RETAINED_RADAR'
  | 'FAILED';

export type PautaMracTier = 'PRIORITY_DRAFT' | 'ORDINARY_DRAFT' | 'RETAINED_RADAR';

export interface PautaMracCriterionScore {
  key: keyof MracSixWeightsPct;
  label: string;
  score: number;
  weightPct: number;
  weightedPoints: number;
  rationale: string;
}

export interface PautaVerificationResult {
  hasPersistentId: boolean;
  persistentIdType: string | null;
  isDuplicate: boolean;
  sanitized: boolean;
  promptInjectionFlags: string[];
  payloadHash: string;
  checkedAt: string;
}

export interface PautaAuditStepItem {
  id: string;
  pautaId: string;
  workerName: string;
  stage: string;
  status: string;
  promptType: string | null;
  promptVersion: string | null;
  modelUsed: string | null;
  latencyMs: number;
  tokensUsed: number;
  costUsd: number;
  summary: string | null;
  details: Record<string, unknown> | null;
  runId?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  durationMs?: number | null;
  createdAt: string;
}

export interface PautaKanbanItem {
  id: string;
  engineId: string;
  runId: string | null;
  isInitialTest: boolean;
  sourceSlug: string;
  sourceName: string;
  externalId: string;
  persistentId: string | null;
  title: string;
  url: string;
  authors: string[];
  publishedAt: string | null;
  abstractText: string | null;
  language: string | null;
  payloadHash: string | null;
  stage: PautaStage;
  verificationResult: PautaVerificationResult | null;
  mracScore: number | null;
  mracTier: PautaMracTier | null;
  mracBreakdown: PautaMracCriterionScore[] | null;
  curriculumLinkType: string | null;
  curriculumExcerpt: string | null;
  studyUnitId: string | null;
  studyUnitCode: string | null;
  studyUnitStatus: StudyUnitStatus | null;
  totalTokens: number;
  estimatedCostUsd: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PautaXRayDetail extends PautaKanbanItem {
  rawPayload: Record<string, unknown> | null;
  auditSteps: PautaAuditStepItem[];
  studyUnitPreview: {
    id: string;
    code: string;
    title: string;
    summary: string;
    status: StudyUnitStatus;
    verifiedFacts: StudyUnitVerifiedFact[];
    interpretations: StudyUnitInterpretation[];
    uncertainties: StudyUnitUncertainty[];
    practicalActivity: string | null;
    curatedByName: string | null;
    curatedAt: string | null;
    curationDecisionNote: string | null;
  } | null;
}

export type KanbanColumnId = 'collected' | 'verified' | 'mracScored' | 'synthesizing' | 'draftReady';

export interface EngineObservabilityResponse {
  engine: EditorialEngineItem;
  activeRun: EngineRunItem | null;
  lastRun: EngineRunItem | null;
  recentRuns: EngineRunItem[];
  /** Contadores reais de TODAS as pautas do motor por coluna (não só da página carregada). */
  columnTotals: Record<KanbanColumnId, number>;
  kpis: {
    totalPautasExtracted: number;
    lastRunPautasCount: number;
    mracApprovalRatePct: number;
    avgMracScore: number;
    publishedDraftsCount: number;
    totalTokensConsumed: number;
    estimatedCostUsd: number;
  };
  /** Primeira página (10) de cada coluna; as demais via GET /editorial/engines/:id/pautas. */
  kanban: {
    collected: PautaKanbanItem[];
    verified: PautaKanbanItem[];
    mracScored: PautaKanbanItem[];
    synthesizing: PautaKanbanItem[];
    draftReady: PautaKanbanItem[];
  };
  promptVersions: Array<{
    id: string;
    stage: string;
    version: string;
    content: string;
    isActive: boolean;
    createdAt: string;
  }>;
}

export interface SourceUrlTestResult {
  ok: boolean;
  url: string;
  httpStatus: number | null;
  contentType: string | null;
  detectedFormat: 'RSS' | 'ATOM' | 'OAI_PMH' | 'JSON_API' | 'HTML' | 'UNKNOWN';
  latencyMs: number;
  sampleTitle: string | null;
  error: string | null;
}

// ==========================================
// Perfis Públicos (Pessoal & Institucional) e Configurações
// ==========================================

export type InstitutionVerificationStatus = 'UNVERIFIED' | 'PENDING' | 'VERIFIED';

export interface ProfileVisibilitySettings {
  isPublic: boolean;
  showBio: boolean;
  showInstitution: boolean;
  showInterests: boolean;
  showSocialLinks: boolean;
  showMemberships: boolean;
  showContributions: boolean;
}

export interface ProfileMembershipSummary {
  organizationId: string;
  organizationSlug: string;
  organizationName: string;
  organizationType: OrganizationType;
  organizationLogoUrl: string | null;
  organizationIsPublic: boolean;
  role: OrganizationRole;
  title: string | null;
  isPublic: boolean;
}

export interface ProfileEngineSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  areaSlug: string;
  visibility: EngineVisibility;
  unitsGeneratedCount: number;
  organizationSlug: string | null;
  organizationName: string | null;
}

export interface ProfileUnitSummary {
  id: string;
  code: string;
  title: string;
  areaSlug: string;
  mracScore: number;
  publishedAt: string | null;
  curatedAt: string | null;
  organizationSlug: string | null;
  organizationName: string | null;
}

export interface PublicPersonalProfileResponse {
  status: 'public' | 'private';
  redirectSlug?: string | null;
  isOwnProfile: boolean;
  profile: {
    slug: string;
    fullName: string;
    avatarUrl: string | null;
    perspective: Perspective;
    collaboratorStatus: CollaboratorStatus;
    headline: string | null;
    bio: string | null;
    institutionText: string | null;
    courseOrArea: string | null;
    interests: string[];
    websiteUrl: string | null;
    lattesUrl: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
    memberships: ProfileMembershipSummary[];
    editorialEngines: ProfileEngineSummary[];
    authoredUnits: ProfileUnitSummary[];
    curatedUnits: ProfileUnitSummary[];
  } | null;
}

export interface MyEditableProfileResponse {
  userId: string;
  email: string;
  emailVerified: boolean;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  perspective: Perspective;
  headline: string | null;
  bio: string | null;
  institutionText: string | null;
  courseOrArea: string | null;
  interests: string[];
  websiteUrl: string | null;
  lattesUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  visibility: ProfileVisibilitySettings;
  memberships: ProfileMembershipSummary[];
  termsAcceptedAt: string | null;
  termsVersion: string | null;
}

export interface InstitutionSocialLinks {
  lattes?: string | null;
  github?: string | null;
  linkedin?: string | null;
  instagram?: string | null;
  youtube?: string | null;
}

export interface PublicInstitutionRepresentative {
  userId: string;
  slug: string | null;
  fullName: string;
  avatarUrl: string | null;
  role: OrganizationRole;
  title: string | null;
  isProfilePublic: boolean;
}

export interface PublicInstitutionProfileResponse {
  status: 'public' | 'private';
  redirectSlug?: string | null;
  canEdit: boolean;
  myRole: OrganizationRole | null;
  institution: {
    id: string;
    slug: string;
    name: string;
    type: OrganizationType;
    description: string | null;
    logoUrl: string | null;
    websiteUrl: string | null;
    socialLinks: InstitutionSocialLinks;
    knowledgeAreas: string[];
    isPublic: boolean;
    showMembers: boolean;
    verificationStatus: InstitutionVerificationStatus;
    programsCount: number;
    programs: Array<{ id: string; code: string; name: string; degreeLevel: string }>;
    editorialEngines: ProfileEngineSummary[];
    studyUnits: ProfileUnitSummary[];
    representatives: PublicInstitutionRepresentative[];
  } | null;
}

export interface ExplorePersonProfileItem {
  slug: string;
  fullName: string;
  avatarUrl: string | null;
  perspective: Perspective;
  collaboratorStatus: CollaboratorStatus;
  headline: string | null;
  bio: string | null;
  institutionLabel: string | null;
  courseOrArea: string | null;
  interests: string[];
  enginesCount: number;
  authoredUnitsCount: number;
  curatedUnitsCount: number;
}

export interface ExploreInstitutionProfileItem {
  id: string;
  slug: string;
  name: string;
  type: OrganizationType;
  description: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  knowledgeAreas: string[];
  verificationStatus: InstitutionVerificationStatus;
  programsCount: number;
  enginesCount: number;
  unitsCount: number;
}

export interface ExploreProfilesResponse {
  people: ExplorePersonProfileItem[];
  institutions: ExploreInstitutionProfileItem[];
}
