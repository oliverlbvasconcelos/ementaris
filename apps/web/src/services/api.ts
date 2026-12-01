import type {
  ActivityType,
  AcademicProgramItem,
  AuditLogItem,
  AuthSessionResponse,
  AuthUserSummary,
  CatalogCourseItem,
  CatalogUniversitiesResponse,
  CatalogUniversityCoursesResponse,
  ClassMemberItem,
  ClassStudyUnitItem,
  CollaboratorApplicationItem,
  CollaboratorCreditsSummary,
  CollectionItemEntry,
  CommunityResourceItem,
  CourseClassItem,
  CurationChecklist,
  CurationDraftDetail,
  CurationEditsPayload,
  CurriculumComponentItem,
  CurriculumGapAnalysis,
  CurriculumSourceLinkItem,
  CurriculumStatus,
  CurriculumVersionItem,
  DemoExitResponse,
  DemoPersonaItem,
  DemoPersonaKey,
  DocumentImportItem,
  DraftCardItem,
  EditorialEngineItem,
  EngineCadence,
  EngineObservabilityResponse,
  EngineSourceFilters,
  EngineTestPreview,
  EngineWizardPreset,
  ExploreCatalogResponse,
  PautaKanbanItem,
  PautaXRayDetail,
  PublicCertificateVerificationResult,
  SourceRequestItem,
  SourceRequestType,
  SourceUrlTestResult,
  ExploreProfilesResponse,
  ExtractedComponentCandidate,
  GeneratedProposalItem,
  GovernanceOverviewResponse,
  InstanceMailSettingsResponse,
  InstitutionEditorialSummary,
  InstitutionSocialLinks,
  IntegrationLogItem,
  KnowledgeAreaItem,
  LearningActivityItem,
  LearningPathItem,
  LearningPathStatus,
  LearningPathStepItem,
  MaterialType,
  MecSyncJobStatusResponse,
  MembershipRequestItem,
  MracBreakdown,
  MyEditableProfileResponse,
  OrganizationMemberItem,
  OrganizationRole,
  OrganizationSummary,
  OrganizationType,
  PaginatedCatalogResponse,
  PaginatedResponse,
  PersonalCollectionItem,
  PersonalResourceItem,
  PersonalSpaceResponse,
  Perspective,
  ProfileMembershipSummary,
  PublicInstitutionProfileResponse,
  PublicPersonalProfileResponse,
  ResourceCopyItem,
  SendTestMailResponse,
  SessionInfo,
  SourceCatalogItem,
  SourceLinkType,
  SourceRecordItem,
  SourceSearchCandidate,
  SourceSearchResponse,
  StudyUnitCommentItem,
  StudyUnitItem,
  SuperadminCatalogResponse,
  SuperadminCurationResponse,
  SuperadminEnginesResponse,
  SuperadminFederationResponse,
  SuperadminInfrastructureResponse,
  SuperadminOverviewResponse,
  SuperadminUserDetailResponse,
  SuperadminUsersPageResponse,
  SystemHealth,
  SystemInfo,
  TeachingMaterialItem,
  UpdateInstanceMailSettingsRequest,
} from '@ementaris/types';
import { localizeApiError } from '../utils/error-messages';

function getInitialApiBase(): string {
  const envUrl = import.meta.env.VITE_API_URL?.trim();
  if (envUrl && !envUrl.includes('localhost') && !envUrl.includes('127.0.0.1')) {
    return envUrl.replace(/\/$/, '');
  }
  if (
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return 'https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io/api/v1';
  }
  return (envUrl || 'http://localhost:3001/api/v1').replace(/\/$/, '');
}

const API_BASE = getInitialApiBase();
const API_ORIGIN = API_BASE.replace(/\/api\/v1\/?$/, '');

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/')) return `${API_ORIGIN}${url}`;
  return `${API_ORIGIN}/${url}`;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  config?: { skipUnauthorizedHandler?: boolean },
): Promise<T> {
  const bearerToken = token && token !== 'cookie' ? token : null;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers: { ...headers, ...(options.headers as Record<string, string> | undefined) },
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join(', ');
      } else if (errBody.message) {
        message = errBody.message;
      }
    } catch {
      // keep status message
    }
    if (
      response.status === 401 &&
      token &&
      !config?.skipUnauthorizedHandler &&
      unauthorizedHandler
    ) {
      unauthorizedHandler();
    }
    throw new ApiError(localizeApiError(message), response.status);
  }

  return (await response.json()) as T;
}

export async function getSystemDiagnostics(): Promise<{
  health: SystemHealth;
  info: SystemInfo;
}> {
  const [health, info] = await Promise.all([
    requestJson<SystemHealth>('/health'),
    requestJson<SystemInfo>('/system/info'),
  ]);
  return { health, info };
}

// Fase 1: Auth & Personal Space
export const authApi = {
  register(payload: {
    email: string;
    password: string;
    fullName: string;
    locale: 'pt' | 'en';
    acceptedTerms: boolean;
  }) {
    return requestJson<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: { email: string; password: string }) {
    return requestJson<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  verifyEmail(token: string) {
    return requestJson<{ verified: boolean }>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },
  forgotPassword(email: string) {
    return requestJson<{ accepted: boolean; devResetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  resetPassword(token: string, newPassword: string) {
    return requestJson<{ reset: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  },
  changePassword(authToken: string, payload: { currentPassword: string; newPassword: string }) {
    return requestJson<{ changed: boolean }>(
      '/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      authToken,
    );
  },
  logout(authToken: string) {
    return requestJson<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' }, authToken);
  },
  getMe(authToken?: string | null, options?: { silent?: boolean }) {
    return requestJson<AuthUserSummary>('/me', {}, authToken ?? 'cookie', {
      skipUnauthorizedHandler: options?.silent,
    });
  },
  updatePerspective(
    authToken: string,
    payload: {
      perspective: Perspective;
      interests?: string[];
      universityId?: string;
      courseId?: string;
      onboardingCompleted?: boolean;
    },
  ) {
    return requestJson<AuthUserSummary>(
      '/me/perspective',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listSessions(authToken: string) {
    return requestJson<SessionInfo[]>('/auth/sessions', {}, authToken);
  },
  revokeSession(authToken: string, sessionId: string) {
    return requestJson<{ revoked: boolean }>(
      `/auth/sessions/${sessionId}`,
      { method: 'DELETE' },
      authToken,
    );
  },
  updatePreferences(authToken: string, locale: 'pt' | 'en') {
    return requestJson<AuthUserSummary>(
      '/me/preferences',
      { method: 'PATCH', body: JSON.stringify({ locale }) },
      authToken,
    );
  },
};

export const personalSpaceApi = {
  get(authToken: string) {
    return requestJson<PersonalSpaceResponse>('/personal-space', {}, authToken);
  },
  createResource(authToken: string, payload: { title: string; content: string; tags?: string[] }) {
    return requestJson<PersonalResourceItem>(
      '/personal-space/resources',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  deleteResource(authToken: string, resourceId: string) {
    return requestJson<{ deleted: boolean }>(
      `/personal-space/resources/${resourceId}`,
      { method: 'DELETE' },
      authToken,
    );
  },
};

// Fase 2: Organizations
export const organizationsApi = {
  listDirectory(authToken: string, q?: string) {
    const query = q ? `?q=${encodeURIComponent(q)}` : '';
    return requestJson<OrganizationSummary[]>(`/organizations${query}`, {}, authToken);
  },
  listMine(authToken: string) {
    return requestJson<OrganizationSummary[]>('/organizations/mine', {}, authToken);
  },
  create(
    authToken: string,
    payload: { name: string; slug: string; type: OrganizationType; description?: string },
  ) {
    return requestJson<OrganizationSummary>(
      '/organizations',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  requestMembership(
    authToken: string,
    orgId: string,
    payload: { requestedRole: 'FACULTY' | 'STUDENT' | 'CURATOR'; justification?: string },
  ) {
    return requestJson<MembershipRequestItem>(
      `/organizations/${orgId}/requests`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listRequests(authToken: string, orgId: string) {
    return requestJson<MembershipRequestItem[]>(`/organizations/${orgId}/requests`, {}, authToken);
  },
  decideRequest(
    authToken: string,
    orgId: string,
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
  ) {
    return requestJson<MembershipRequestItem>(
      `/organizations/${orgId}/requests/${requestId}/decide`,
      { method: 'POST', body: JSON.stringify({ decision }) },
      authToken,
    );
  },
  listMembers(authToken: string, orgId: string) {
    return requestJson<OrganizationMemberItem[]>(`/organizations/${orgId}/members`, {}, authToken);
  },
  updateMemberRole(authToken: string, orgId: string, memberId: string, role: OrganizationRole) {
    return requestJson<OrganizationMemberItem>(
      `/organizations/${orgId}/members/${memberId}/role`,
      { method: 'PATCH', body: JSON.stringify({ role }) },
      authToken,
    );
  },
  claimUniversity(
    authToken: string,
    orgId: string,
    payload: {
      institutionalEmail: string;
      requestedRole?: 'ADMIN' | 'FACULTY';
      documentationNote?: string;
    },
  ) {
    return requestJson<{ id: string; status: string; organizationName: string }>(
      `/organizations/${orgId}/claim`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  createInvitation(authToken: string, orgId: string, payload: { email: string; role: OrganizationRole }) {
    return requestJson<{ id: string; email: string; role: OrganizationRole; devInviteToken?: string }>(
      `/organizations/${orgId}/invitations`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  acceptInvitation(authToken: string, token: string) {
    return requestJson<{ accepted: boolean; organizationId: string }>(
      '/organizations/invitations/accept',
      { method: 'POST', body: JSON.stringify({ token }) },
      authToken,
    );
  },
};

// Fase 3: Academic Structure
export const academicApi = {
  listPrograms(authToken: string, orgId: string) {
    return requestJson<AcademicProgramItem[]>(`/organizations/${orgId}/programs`, {}, authToken);
  },
  createProgram(
    authToken: string,
    orgId: string,
    payload: { code: string; name: string; degreeLevel: string; description?: string },
  ) {
    return requestJson<AcademicProgramItem>(
      `/organizations/${orgId}/programs`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listCurricula(authToken: string, orgId: string, programId: string) {
    return requestJson<CurriculumVersionItem[]>(
      `/organizations/${orgId}/programs/${programId}/curricula`,
      {},
      authToken,
    );
  },
  createCurriculum(
    authToken: string,
    orgId: string,
    programId: string,
    payload: { versionCode: string; title: string; effectiveYear: number },
  ) {
    return requestJson<CurriculumVersionItem>(
      `/organizations/${orgId}/programs/${programId}/curricula`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateCurriculumStatus(
    authToken: string,
    orgId: string,
    curriculumId: string,
    status: CurriculumStatus,
  ) {
    return requestJson<CurriculumVersionItem>(
      `/organizations/${orgId}/curricula/${curriculumId}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      authToken,
    );
  },
  listComponents(authToken: string, orgId: string, curriculumId: string) {
    return requestJson<CurriculumComponentItem[]>(
      `/organizations/${orgId}/curricula/${curriculumId}/components`,
      {},
      authToken,
    );
  },
  createComponent(
    authToken: string,
    orgId: string,
    curriculumId: string,
    payload: {
      code: string;
      name: string;
      semester: number;
      workloadHours: number;
      credits: number;
      syllabus: string;
      objectives?: string;
      bibliography?: string;
    },
  ) {
    return requestJson<CurriculumComponentItem>(
      `/organizations/${orgId}/curricula/${curriculumId}/components`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  addPrerequisite(
    authToken: string,
    orgId: string,
    componentId: string,
    prerequisiteId: string,
  ) {
    return requestJson<{ linked: boolean }>(
      `/organizations/${orgId}/components/${componentId}/prerequisites`,
      { method: 'POST', body: JSON.stringify({ prerequisiteId }) },
      authToken,
    );
  },
  listAuditLogs(authToken: string, orgId: string) {
    return requestJson<AuditLogItem[]>(`/organizations/${orgId}/audit-logs`, {}, authToken);
  },
};

export const documentsApi = {
  async importDocument(
    authToken: string,
    orgId: string,
    file: File,
    options: { programId?: string; baseCurriculumId?: string },
  ): Promise<DocumentImportItem> {
    const formData = new FormData();
    formData.append('file', file);
    if (options.programId) formData.append('programId', options.programId);
    if (options.baseCurriculumId) formData.append('baseCurriculumId', options.baseCurriculumId);

    const bearerToken = authToken && authToken !== 'cookie' ? authToken : null;
    const response = await fetch(`${API_BASE}/organizations/${orgId}/documents/import`, {
      method: 'POST',
      credentials: 'include',
      headers: bearerToken ? { Authorization: `Bearer ${bearerToken}` } : undefined,
      body: formData,
    });
    if (!response.ok) {
      let message = `HTTP ${response.status}`;
      try {
        const errBody = (await response.json()) as { message?: string | string[] };
        message = Array.isArray(errBody.message)
          ? errBody.message.join(', ')
          : errBody.message || message;
      } catch {
        // ignore
      }
      if (response.status === 401 && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new ApiError(localizeApiError(message), response.status);
    }
    return (await response.json()) as DocumentImportItem;
  },
  listDocuments(authToken: string, orgId: string) {
    return requestJson<DocumentImportItem[]>(`/organizations/${orgId}/documents`, {}, authToken);
  },
  updateItems(
    authToken: string,
    orgId: string,
    documentId: string,
    payload: {
      items: ExtractedComponentCandidate[];
      baseCurriculumId?: string;
      notes?: string;
    },
  ) {
    return requestJson<DocumentImportItem>(
      `/organizations/${orgId}/documents/${documentId}/items`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  approveDocument(
    authToken: string,
    orgId: string,
    documentId: string,
    payload: {
      programId: string;
      versionCode: string;
      title: string;
      effectiveYear: number;
      notes?: string;
    },
  ) {
    return requestJson<{ document: DocumentImportItem; curriculum: CurriculumVersionItem }>(
      `/organizations/${orgId}/documents/${documentId}/approve`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  rejectDocument(authToken: string, orgId: string, documentId: string, notes?: string) {
    return requestJson<DocumentImportItem>(
      `/organizations/${orgId}/documents/${documentId}/reject`,
      { method: 'POST', body: JSON.stringify({ notes }) },
      authToken,
    );
  },
};

export const sourcesApi = {
  listCatalog(authToken: string) {
    return requestJson<SourceCatalogItem[]>('/sources', {}, authToken);
  },
  search(
    authToken: string,
    sourceId: string,
    query: string,
    organizationId?: string,
    limit = 8,
  ) {
    const params = new URLSearchParams({ query, limit: String(limit) });
    if (organizationId) params.set('organizationId', organizationId);
    return requestJson<SourceSearchResponse>(
      `/sources/${sourceId}/search?${params.toString()}`,
      {},
      authToken,
    );
  },
  importRecord(
    authToken: string,
    orgId: string,
    sourceId: string,
    candidate: SourceSearchCandidate,
  ) {
    return requestJson<SourceRecordItem>(
      `/organizations/${orgId}/sources/records`,
      { method: 'POST', body: JSON.stringify({ sourceId, candidate }) },
      authToken,
    );
  },
  listOrganizationRecords(authToken: string, orgId: string) {
    return requestJson<SourceRecordItem[]>(
      `/organizations/${orgId}/sources/records`,
      {},
      authToken,
    );
  },
  listIntegrationLogs(authToken: string, orgId: string) {
    return requestJson<IntegrationLogItem[]>(
      `/organizations/${orgId}/sources/logs`,
      {},
      authToken,
    );
  },
};

export const knowledgeApi = {
  linkSource(
    authToken: string,
    orgId: string,
    componentId: string,
    payload: {
      sourceRecordId: string;
      linkType: SourceLinkType;
      relevanceScore?: number;
      rationale?: string;
    },
  ) {
    return requestJson<CurriculumSourceLinkItem>(
      `/organizations/${orgId}/knowledge/components/${componentId}/links`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listComponentLinks(authToken: string, orgId: string, componentId: string) {
    return requestJson<CurriculumSourceLinkItem[]>(
      `/organizations/${orgId}/knowledge/components/${componentId}/links`,
      {},
      authToken,
    );
  },
  unlinkSource(authToken: string, orgId: string, linkId: string) {
    return requestJson<{ deleted: boolean }>(
      `/organizations/${orgId}/knowledge/links/${linkId}`,
      { method: 'DELETE' },
      authToken,
    );
  },
  analyzeComponent(authToken: string, orgId: string, componentId: string) {
    return requestJson<CurriculumGapAnalysis>(
      `/organizations/${orgId}/knowledge/components/${componentId}/analysis`,
      {},
      authToken,
    );
  },
  generateProposal(
    authToken: string,
    orgId: string,
    componentId: string,
    payload: { title?: string; focusNotes?: string },
  ) {
    return requestJson<GeneratedProposalItem>(
      `/organizations/${orgId}/knowledge/components/${componentId}/proposals`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listProposals(authToken: string, orgId: string, componentId?: string) {
    const qs = componentId ? `?componentId=${encodeURIComponent(componentId)}` : '';
    return requestJson<GeneratedProposalItem[]>(
      `/organizations/${orgId}/knowledge/proposals${qs}`,
      {},
      authToken,
    );
  },
  updateProposal(
    authToken: string,
    orgId: string,
    proposalId: string,
    payload: { editedSyllabus?: string; editedBibliography?: string; reviewNotes?: string },
  ) {
    return requestJson<GeneratedProposalItem>(
      `/organizations/${orgId}/knowledge/proposals/${proposalId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  reviewProposal(
    authToken: string,
    orgId: string,
    proposalId: string,
    payload: {
      decision: 'APPROVED' | 'REJECTED';
      applyToComponent?: boolean;
      reviewNotes?: string;
    },
  ) {
    return requestJson<GeneratedProposalItem>(
      `/organizations/${orgId}/knowledge/proposals/${proposalId}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
};

export const learningApi = {
  listCollections(authToken: string) {
    return requestJson<PersonalCollectionItem[]>('/personal-space/collections', {}, authToken);
  },
  createCollection(authToken: string, payload: { name: string; description?: string }) {
    return requestJson<PersonalCollectionItem>(
      '/personal-space/collections',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  addCollectionItem(
    authToken: string,
    collectionId: string,
    payload: { title: string; url?: string; notes?: string; tags?: string[] },
  ) {
    return requestJson<CollectionItemEntry>(
      `/personal-space/collections/${collectionId}/items`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  deleteCollection(authToken: string, collectionId: string) {
    return requestJson<{ deleted: true }>(
      `/personal-space/collections/${collectionId}`,
      { method: 'DELETE' },
      authToken,
    );
  },
  listPaths(authToken: string) {
    return requestJson<LearningPathItem[]>('/personal-space/learning-paths', {}, authToken);
  },
  createPath(
    authToken: string,
    payload: { title: string; description?: string; goal?: string; componentId?: string },
  ) {
    return requestJson<LearningPathItem>(
      '/personal-space/learning-paths',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updatePath(authToken: string, pathId: string, payload: { status?: LearningPathStatus }) {
    return requestJson<LearningPathItem>(
      `/personal-space/learning-paths/${pathId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  addPathStep(
    authToken: string,
    pathId: string,
    payload: { title: string; notes?: string; resourceUrl?: string },
  ) {
    return requestJson<LearningPathStepItem>(
      `/personal-space/learning-paths/${pathId}/steps`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  togglePathStep(authToken: string, stepId: string, completed: boolean) {
    return requestJson<LearningPathStepItem>(
      `/personal-space/learning-paths/steps/${stepId}`,
      { method: 'PATCH', body: JSON.stringify({ completed }) },
      authToken,
    );
  },
};

export const classesApi = {
  listMine(authToken: string) {
    return requestJson<CourseClassItem[]>('/classes/mine', {}, authToken);
  },
  listClasses(authToken: string, orgId: string) {
    return requestJson<CourseClassItem[]>(`/organizations/${orgId}/classes`, {}, authToken);
  },
  createClass(
    authToken: string,
    orgId: string,
    payload: { code: string; name: string; term: string; description?: string; componentId?: string },
  ) {
    return requestJson<CourseClassItem>(
      `/organizations/${orgId}/classes`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  joinByInviteCode(authToken: string, inviteCode: string) {
    return requestJson<{ classId: string; organizationId: string; role: 'STUDENT' }>(
      '/classes/join',
      { method: 'POST', body: JSON.stringify({ inviteCode }) },
      authToken,
    );
  },
  listMembers(authToken: string, orgId: string, classId: string) {
    return requestJson<ClassMemberItem[]>(
      `/organizations/${orgId}/classes/${classId}/members`,
      {},
      authToken,
    );
  },
  inviteStudents(authToken: string, orgId: string, classId: string, emails: string[]) {
    return requestJson<{ invitedCount: number }>(
      `/organizations/${orgId}/classes/${classId}/invitations`,
      { method: 'POST', body: JSON.stringify({ emails }) },
      authToken,
    );
  },
  listMaterials(authToken: string, orgId: string, classId: string) {
    return requestJson<TeachingMaterialItem[]>(
      `/organizations/${orgId}/classes/${classId}/materials`,
      {},
      authToken,
    );
  },
  createMaterial(
    authToken: string,
    orgId: string,
    classId: string,
    payload: {
      title: string;
      description?: string;
      materialType: MaterialType;
      url?: string;
      content?: string;
    },
  ) {
    return requestJson<TeachingMaterialItem>(
      `/organizations/${orgId}/classes/${classId}/materials`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listActivities(authToken: string, orgId: string, classId: string) {
    return requestJson<LearningActivityItem[]>(
      `/organizations/${orgId}/classes/${classId}/activities`,
      {},
      authToken,
    );
  },
  createActivity(
    authToken: string,
    orgId: string,
    classId: string,
    payload: {
      title: string;
      instructions: string;
      activityType: ActivityType;
      estimatedMinutes?: number;
    },
  ) {
    return requestJson<LearningActivityItem>(
      `/organizations/${orgId}/classes/${classId}/activities`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
};

export const communityApi = {
  createResource(
    authToken: string,
    payload: {
      title: string;
      summary: string;
      content: string;
      subjectArea: string;
      license?: string;
      tags?: string[];
    },
  ) {
    return requestJson<CommunityResourceItem>(
      '/community/resources',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listMyResources(authToken: string) {
    return requestJson<CommunityResourceItem[]>('/community/my-resources', {}, authToken);
  },
  discover(authToken: string, q?: string) {
    const qs = q ? `?q=${encodeURIComponent(q)}` : '';
    return requestJson<CommunityResourceItem[]>(`/community/discover${qs}`, {}, authToken);
  },
  publishResource(
    authToken: string,
    resourceId: string,
    payload: { acknowledgePrivacyWarnings?: boolean; notes?: string } = {},
  ) {
    return requestJson<{ resource: CommunityResourceItem; privacyWarnings: string[] }>(
      `/community/resources/${resourceId}/publish`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  unpublishResource(authToken: string, resourceId: string, notes?: string) {
    return requestJson<CommunityResourceItem>(
      `/community/resources/${resourceId}/unpublish`,
      { method: 'POST', body: JSON.stringify({ notes }) },
      authToken,
    );
  },
  rateResource(authToken: string, resourceId: string, score: number) {
    return requestJson<CommunityResourceItem>(
      `/community/resources/${resourceId}/rate`,
      { method: 'POST', body: JSON.stringify({ score }) },
      authToken,
    );
  },
  toggleBookmark(authToken: string, resourceId: string) {
    return requestJson<{ bookmarked: boolean; bookmarkCount: number }>(
      `/community/resources/${resourceId}/bookmark`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  copyToPersonalSpace(authToken: string, resourceId: string) {
    return requestJson<ResourceCopyItem>(
      `/community/resources/${resourceId}/copy`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  listMyCopies(authToken: string) {
    return requestJson<ResourceCopyItem[]>('/community/my-copies', {}, authToken);
  },
};

export interface ContentTranslationRecord {
  id: string;
  entityType: string;
  entityId: string;
  fieldName: string;
  sourceLocale: 'pt' | 'en';
  targetLocale: 'pt' | 'en';
  originalText: string;
  translatedText: string;
  mechanism: string;
  isMachineTranslated: boolean;
  isHumanReviewed: boolean;
  createdAt: string;
  updatedAt: string;
}

export const translationsApi = {
  translate(
    authToken: string,
    payload: {
      entityType: string;
      entityId: string;
      fieldName: string;
      sourceLocale: 'pt' | 'en';
      targetLocale: 'pt' | 'en';
      text?: string;
    },
  ) {
    return requestJson<ContentTranslationRecord>(
      '/translations/translate',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listForEntity(authToken: string, entityType: string, entityId: string) {
    return requestJson<ContentTranslationRecord[]>(
      `/translations?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`,
      {},
      authToken,
    );
  },
  listHistory(authToken: string) {
    return requestJson<ContentTranslationRecord[]>('/translations/history', {}, authToken);
  },
  deleteTranslation(authToken: string, id: string) {
    return requestJson<{ deleted: boolean; id: string }>(
      `/translations/${id}`,
      { method: 'DELETE' },
      authToken,
    );
  },
};

export interface DemoSessionSummary {
  id: string;
  perspective: 'SELF_LEARNER' | 'STUDENT' | 'FACULTY' | 'ADMIN';
  locale: 'pt' | 'en';
  resetCount: number;
  lastResetAt?: string | null;
  expiresAt: string;
}

export const demoApi = {
  listPersonas() {
    return requestJson<DemoPersonaItem[]>('/auth/demo/personas');
  },
  enterDemo(personaKey?: DemoPersonaKey) {
    return requestJson<AuthSessionResponse>('/auth/demo/enter', {
      method: 'POST',
      body: JSON.stringify(personaKey ? { personaKey } : {}),
    });
  },
  switchPersona(authToken: string | null, personaKey: DemoPersonaKey) {
    return requestJson<AuthSessionResponse>(
      '/auth/demo/switch',
      { method: 'POST', body: JSON.stringify({ personaKey }) },
      authToken,
    );
  },
  exitDemo(authToken: string | null) {
    return requestJson<DemoExitResponse>(
      '/auth/demo/exit',
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  createSession(payload: {
    perspective?: Perspective;
    locale?: 'pt' | 'en';
    interests?: string[];
  }) {
    return requestJson<AuthSessionResponse & { demoSession: DemoSessionSummary }>(
      '/demo/sessions',
      { method: 'POST', body: JSON.stringify(payload) },
    );
  },
  getCurrent(authToken: string) {
    return requestJson<DemoSessionSummary>('/demo/sessions/current', {}, authToken);
  },
  switchPerspective(authToken: string, perspective: Perspective) {
    return requestJson<{ user: AuthUserSummary; demoSession: DemoSessionSummary }>(
      '/demo/sessions/current/perspective',
      { method: 'POST', body: JSON.stringify({ perspective }) },
      authToken,
    );
  },
  resetSession(authToken: string) {
    return requestJson<{ reset: boolean; resetCount: number; lastResetAt: string | null }>(
      '/demo/sessions/current/reset',
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
};

export const mailAdminApi = {
  getSettings(authToken: string) {
    return requestJson<InstanceMailSettingsResponse>(
      '/admin/instance/mail-settings',
      {},
      authToken,
    );
  },
  updateSettings(authToken: string, payload: UpdateInstanceMailSettingsRequest) {
    return requestJson<InstanceMailSettingsResponse>(
      '/admin/instance/mail-settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      authToken,
    );
  },
  sendTestEmail(authToken: string) {
    return requestJson<SendTestMailResponse>(
      '/admin/instance/mail-settings/test',
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
};

export const editorialApi = {
  getApiBase() {
    return API_BASE;
  },
  listAreas() {
    return requestJson<KnowledgeAreaItem[]>('/editorial/areas');
  },
  createArea(
    authToken: string,
    payload: { slug: string; name: string; description: string; color?: string },
  ) {
    return requestJson<KnowledgeAreaItem>(
      '/editorial/areas',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateArea(
    authToken: string,
    id: string,
    payload: { name?: string; description?: string; color?: string; isActive?: boolean },
  ) {
    return requestJson<KnowledgeAreaItem>(
      `/editorial/areas/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listFeed(
    authToken: string | null,
    params?: { area?: string; programId?: string; componentId?: string; sort?: 'recent' | 'stars'; q?: string; page?: number; limit?: number },
  ) {
    const qs = new URLSearchParams();
    if (params?.area) qs.set('area', params.area);
    if (params?.programId) qs.set('programId', params.programId);
    if (params?.componentId) qs.set('componentId', params.componentId);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.q) qs.set('q', params.q);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedResponse<StudyUnitItem>>(`/editorial/feed${suffix}`, {}, authToken, {
      skipUnauthorizedHandler: true,
    });
  },
  listDrafts(
    authToken: string | null,
    params?: {
      area?: string;
      q?: string;
      search?: string;
      programId?: string;
      componentId?: string;
      band?: 'priority' | 'ordinary' | 'all';
      sort?: 'recent' | 'oldest' | 'mrac_desc';
      page?: number;
      limit?: number;
    },
  ) {
    const qs = new URLSearchParams();
    if (params?.area) qs.set('area', params.area);
    const query = params?.search ?? params?.q;
    if (query) qs.set('q', query);
    if (params?.programId) qs.set('programId', params.programId);
    if (params?.componentId) qs.set('componentId', params.componentId);
    if (params?.band) qs.set('band', params.band);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedResponse<DraftCardItem>>(`/editorial/drafts${suffix}`, {}, authToken, {
      skipUnauthorizedHandler: true,
    });
  },
  getUnitDetail(unitId: string, authToken: string | null) {
    return requestJson<{ unit: StudyUnitItem; auditLogs: AuditLogItem[] }>(
      `/editorial/units/${encodeURIComponent(unitId)}`,
      {},
      authToken,
      { skipUnauthorizedHandler: true },
    );
  },
  toggleStar(authToken: string, unitId: string) {
    return requestJson<{ starred: boolean; starCount: number }>(
      `/editorial/units/${encodeURIComponent(unitId)}/star`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  listComments(unitId: string, authToken: string | null, classId?: string) {
    const qs = classId ? `?classId=${encodeURIComponent(classId)}` : '';
    return requestJson<StudyUnitCommentItem[]>(
      `/editorial/units/${encodeURIComponent(unitId)}/comments${qs}`,
      {},
      authToken,
      { skipUnauthorizedHandler: true },
    );
  },
  createComment(
    authToken: string,
    unitId: string,
    payload: { content: string; classId?: string; parentId?: string; suggestedSourceUrl?: string },
  ) {
    return requestJson<StudyUnitCommentItem>(
      `/editorial/units/${encodeURIComponent(unitId)}/comments`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  moderateComment(authToken: string, unitId: string, commentId: string, isHidden: boolean) {
    return requestJson<StudyUnitCommentItem>(
      `/editorial/units/${encodeURIComponent(unitId)}/comments/${encodeURIComponent(commentId)}/moderate`,
      { method: 'PATCH', body: JSON.stringify({ isHidden }) },
      authToken,
    );
  },
  listClassUnits(authToken: string, classId: string) {
    return requestJson<ClassStudyUnitItem[]>(
      `/editorial/classes/${encodeURIComponent(classId)}/units`,
      {},
      authToken,
    );
  },
  shareUnitToClass(authToken: string, classId: string, payload: { unitId: string; note?: string }) {
    return requestJson<ClassStudyUnitItem>(
      `/editorial/classes/${encodeURIComponent(classId)}/units`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listCommunityEngines(authToken: string | null, includePending = false) {
    const qs = includePending ? '?includePending=true' : '';
    return requestJson<EditorialEngineItem[]>(`/editorial/community-engines${qs}`, {}, authToken, {
      skipUnauthorizedHandler: true,
    });
  },
  listMyEngines(authToken: string) {
    return requestJson<EditorialEngineItem[]>('/editorial/engines', {}, authToken);
  },
  getEnginePresets() {
    return requestJson<Record<string, EngineWizardPreset>>('/editorial/engine-presets');
  },
  createSourceRequest(
    authToken: string,
    payload: {
      name: string;
      officialUrl: string;
      sourceType: SourceRequestType;
      justification: string;
    },
  ) {
    return requestJson<SourceRequestItem>(
      '/editorial/source-requests',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listMySourceRequests(authToken: string) {
    return requestJson<SourceRequestItem[]>('/editorial/source-requests/mine', {}, authToken);
  },
  getEngineObservability(authToken: string, engineId: string) {
    return requestJson<EngineObservabilityResponse>(
      `/editorial/engines/${encodeURIComponent(engineId)}/observability`,
      {},
      authToken,
    );
  },
  getPautaXRay(authToken: string, engineId: string, pautaId: string) {
    return requestJson<PautaXRayDetail>(
      `/editorial/engines/${encodeURIComponent(engineId)}/pautas/${encodeURIComponent(pautaId)}/xray`,
      {},
      authToken,
    );
  },
  triggerEngineCollection(
    authToken: string,
    engineId: string,
    payload: { topic?: string; isInitialTest?: boolean; maxPautas?: number; sync?: boolean } = {},
  ) {
    return requestJson<{
      queued?: boolean;
      jobId?: string;
      runId: string;
      collectedCount?: number;
      approvedCount?: number;
      retainedCount?: number;
      draftsCreated?: number;
      warnings?: string[];
      pautas?: PautaKanbanItem[];
    }>(
      `/editorial/engines/${encodeURIComponent(engineId)}/collect`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  toggleEngineStatus(authToken: string, engineId: string, status: 'ACTIVE' | 'PAUSED') {
    return requestJson<{ id: string; status: string; nextRunAt: string | null }>(
      `/editorial/engines/${encodeURIComponent(engineId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      authToken,
    );
  },
  createEngine(
    authToken: string,
    payload: {
      name: string;
      description: string;
      areaSlug: string;
      organizationId?: string;
      sourceSlugs: string[];
      promptTemplate: string;
      promptVersion?: string;
      modelName?: string;
      mracWeights?: Record<string, number>;
      rules?: Record<string, unknown>;
      visibility?: 'PRIVATE' | 'COMMUNITY_PENDING';
      cadence?: EngineCadence;
      runInitialTest?: boolean;
      curriculumContext?: string;
      linkedProgramIds?: string[];
      linkedComponentIds?: string[];
      filters?: EngineSourceFilters;
      extractionPrompt?: string;
      mracScoringPrompt?: string;
      synthesisPrompt?: string;
      termsAccepted?: boolean;
      termsVersion?: string;
    },
  ) {
    return requestJson<EditorialEngineItem>(
      '/editorial/engines',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateEngine(
    authToken: string,
    engineId: string,
    payload: {
      name?: string;
      description?: string;
      areaSlug?: string;
      sourceSlugs?: string[];
      promptTemplate?: string;
      promptVersion?: string;
      cadence?: EngineCadence;
      extractionPrompt?: string;
      mracScoringPrompt?: string;
      synthesisPrompt?: string;
    },
  ) {
    return requestJson<EditorialEngineItem>(
      `/editorial/engines/${encodeURIComponent(engineId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  testEngine(authToken: string, engineId: string, topic: string) {
    return requestJson<EngineTestPreview>(
      `/editorial/engines/${encodeURIComponent(engineId)}/test`,
      { method: 'POST', body: JSON.stringify({ topic }) },
      authToken,
    );
  },
  exportEngine(engineId: string, authToken?: string | null) {
    return requestJson<Record<string, unknown>>(
      `/editorial/engines/${encodeURIComponent(engineId)}/export`,
      {},
      authToken ?? null,
      { skipUnauthorizedHandler: !authToken },
    );
  },
  importEngine(authToken: string, payload: Record<string, unknown>) {
    return requestJson<EditorialEngineItem>(
      '/editorial/engines/import',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  runEngine(
    authToken: string,
    engineId: string,
    payload: { topic: string; focusContext?: string; organizationId?: string; programId?: string; componentId?: string },
  ) {
    return requestJson<StudyUnitItem>(
      `/editorial/engines/${encodeURIComponent(engineId)}/run`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  submitEngineToCommunity(authToken: string, engineId: string) {
    return requestJson<EditorialEngineItem>(
      `/editorial/engines/${encodeURIComponent(engineId)}/submit-community`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  reviewCommunityEngine(
    authToken: string,
    engineId: string,
    payload: { decision: 'APPROVE' | 'REJECT'; note?: string },
  ) {
    return requestJson<EditorialEngineItem>(
      `/editorial/engines/${encodeURIComponent(engineId)}/review-community`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  approveInstitutionEngine(authToken: string, engineId: string) {
    return requestJson<EditorialEngineItem>(
      `/editorial/engines/${encodeURIComponent(engineId)}/approve-institution`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  listEnginePautas(
    authToken: string,
    engineId: string,
    params?: { stage?: string; page?: number; limit?: number },
  ) {
    const qs = new URLSearchParams();
    if (params?.stage) qs.set('stage', params.stage);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedResponse<PautaKanbanItem>>(
      `/editorial/engines/${encodeURIComponent(engineId)}/pautas${suffix}`,
      {},
      authToken,
    );
  },
  listCurationQueue(
    authToken: string,
    params?: {
      area?: string;
      q?: string;
      search?: string;
      programId?: string;
      componentId?: string;
      band?: 'priority' | 'ordinary' | 'all';
      sort?: 'recent' | 'oldest' | 'mrac_desc';
      page?: number;
      limit?: number;
    },
  ) {
    const qs = new URLSearchParams();
    if (params?.area) qs.set('area', params.area);
    const query = params?.search ?? params?.q;
    if (query) qs.set('q', query);
    if (params?.programId) qs.set('programId', params.programId);
    if (params?.componentId) qs.set('componentId', params.componentId);
    if (params?.band) qs.set('band', params.band);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedResponse<DraftCardItem>>(
      `/editorial/curation/queue${suffix}`,
      {},
      authToken,
    );
  },
  getCurationDraft(authToken: string, unitId: string) {
    return requestJson<CurationDraftDetail>(
      `/editorial/curation/${encodeURIComponent(unitId)}`,
      {},
      authToken,
    );
  },
  reviewStudyUnit(
    authToken: string,
    unitId: string,
    payload: {
      decision: 'APPROVE' | 'REJECT' | 'SUSPEND';
      checklist?: CurationChecklist;
      note?: string;
      edits?: CurationEditsPayload;
      publishToFederation?: boolean;
    },
  ) {
    return requestJson<StudyUnitItem>(
      `/editorial/curation/${encodeURIComponent(unitId)}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  getCollaboratorCredits(authToken: string) {
    return requestJson<CollaboratorCreditsSummary>('/editorial/collaborator/credits', {}, authToken);
  },
  updateCollaboratorProfile(
    authToken: string,
    payload: {
      lattesUrl?: string | null;
      githubUrl?: string | null;
      linkedinUrl?: string | null;
      orcidUrl?: string | null;
    },
  ) {
    return requestJson<CollaboratorCreditsSummary>(
      '/editorial/collaborator/profile',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  applyCollaborator(
    authToken: string,
    payload: {
      requestedAreas: string[];
      motivation: string;
      lattesUrl?: string;
      githubUrl?: string;
      linkedinUrl?: string;
    },
  ) {
    return requestJson<CollaboratorApplicationItem>(
      '/editorial/collaborator/apply',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  listCollaboratorApplications(authToken: string) {
    return requestJson<CollaboratorApplicationItem[]>(
      '/editorial/collaborator/applications',
      {},
      authToken,
    );
  },
  reviewCollaboratorApplication(
    authToken: string,
    appId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; assignedAreas?: string[]; reviewNotes?: string },
  ) {
    return requestJson<CollaboratorApplicationItem>(
      `/editorial/collaborator/applications/${encodeURIComponent(appId)}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  verifyCertificatePublic(hash: string) {
    return requestJson<PublicCertificateVerificationResult>(
      `/federation/public/certificates/verify?hash=${encodeURIComponent(hash.trim())}`,
      {},
      null,
      { skipUnauthorizedHandler: true },
    );
  },
  getLocalFederationStatus(authToken: string) {
    return requestJson<{
      instanceMode: 'hub' | 'self-hosted';
      status: 'CONNECTED' | 'ISOLATED' | 'ERROR' | 'HUB_AUTHORITY';
      syncEnabled: boolean;
      publishPublicUnits: boolean;
      hubCentralApiUrl: string;
      nodeId: string | null;
      hasRegisteredToken: boolean;
      lastSyncAt: string | null;
      lastError: string | null;
    }>('/federation/local/status', {}, authToken);
  },
  forceLocalFederationSync(authToken: string) {
    return requestJson<{
      ok: boolean;
      isolated?: boolean;
      pulledUnits: number;
      pulledEngines: number;
      heartbeatOk: boolean;
      error?: string;
    }>('/federation/local/sync-now', { method: 'POST', body: JSON.stringify({}) }, authToken);
  },
  getExploreCatalog() {
    return requestJson<ExploreCatalogResponse>('/editorial/explore', {}, null, {
      skipUnauthorizedHandler: true,
    });
  },
  listPublicAudit(params?: { action?: string; targetType?: string; q?: string; limit?: number }) {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.targetType) qs.set('targetType', params.targetType);
    if (params?.q) qs.set('q', params.q);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<AuditLogItem[]>(`/editorial/audit/public${suffix}`, {}, null, {
      skipUnauthorizedHandler: true,
    });
  },
  getGovernanceOverview(authToken: string) {
    return requestJson<GovernanceOverviewResponse>('/editorial/governance', {}, authToken);
  },
  updateGovernance(
    authToken: string,
    payload: {
      syncEnabled?: boolean;
      syncHubUrl?: string | null;
      lgpdAnonymizeUsers?: boolean;
      monthlyTokenLimit?: number;
      mracDefaultCriteria?: Record<string, number>;
    },
  ) {
    return requestJson<GovernanceOverviewResponse>(
      '/editorial/governance',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  toggleUserCloudPlan(authToken: string, userId: string, cloudPlanActive: boolean) {
    return requestJson<{ userId: string; cloudPlanActive: boolean }>(
      `/editorial/governance/users/${encodeURIComponent(userId)}/cloud-plan`,
      { method: 'PATCH', body: JSON.stringify({ cloudPlanActive }) },
      authToken,
    );
  },
  getInstitutionSummary(authToken: string, orgId: string) {
    return requestJson<InstitutionEditorialSummary>(
      `/editorial/organizations/${encodeURIComponent(orgId)}/institution-summary`,
      {},
      authToken,
    );
  },
  updateOrgMrac(authToken: string, orgId: string, mracCriteria: Record<string, number>) {
    return requestJson<{ organizationId: string; mracCriteria: MracBreakdown }>(
      `/editorial/organizations/${encodeURIComponent(orgId)}/mrac`,
      { method: 'PATCH', body: JSON.stringify({ mracCriteria }) },
      authToken,
    );
  },
};


export const superadminApi = {
  getOverview(authToken: string, days: 7 | 30 = 30) {
    return requestJson<SuperadminOverviewResponse>(
      `/admin/global/overview?days=${days}`,
      {},
      authToken,
    );
  },

  // Página 2 — Motores & Áreas
  listEngines(authToken: string) {
    return requestJson<SuperadminEnginesResponse>('/admin/global/engines', {}, authToken);
  },
  createOfficialEngine(
    authToken: string,
    payload: {
      name: string;
      description: string;
      areaSlug: string;
      sourceSlugs: string[];
      promptTemplate: string;
      promptVersion?: string;
      modelName?: string;
      mracWeights?: Record<string, number>;
      cronSchedule?: string;
      isOfficialHub?: boolean;
      tokenBudgetMonthly?: number;
    },
  ) {
    return requestJson<unknown>(
      '/admin/global/engines',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateEngine(
    authToken: string,
    engineId: string,
    payload: {
      name?: string;
      description?: string;
      areaSlug?: string;
      sourceSlugs?: string[];
      promptTemplate?: string;
      promptVersion?: string;
      modelName?: string;
      mracWeights?: Record<string, number>;
      cronSchedule?: string | null;
      isOfficialHub?: boolean;
      tokenBudgetMonthly?: number;
    },
  ) {
    return requestJson<unknown>(
      `/admin/global/engines/${encodeURIComponent(engineId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  runEngineNow(authToken: string, engineId: string, payload?: { topic?: string; focusContext?: string }) {
    return requestJson<StudyUnitItem>(
      `/admin/global/engines/${encodeURIComponent(engineId)}/run-now`,
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
      authToken,
    );
  },
  reviewCommunityEngine(
    authToken: string,
    engineId: string,
    payload: { decision: 'APPROVE' | 'REJECT'; note?: string },
  ) {
    return requestJson<unknown>(
      `/admin/global/engines/${encodeURIComponent(engineId)}/review-community`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },

  // Página 3 — Curadoria, Colaboradores & Moderação
  getCurationOverview(authToken: string, params?: { q?: string; status?: string }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<SuperadminCurationResponse>(`/admin/global/curation${suffix}`, {}, authToken);
  },
  reviewCollaboratorApplication(
    authToken: string,
    applicationId: string,
    payload: {
      decision: 'APPROVED' | 'REJECTED';
      assignedAreas?: string[];
      grantCloudPlan?: boolean;
      cloudMonthlyQuota?: number;
      reviewNotes?: string;
    },
  ) {
    return requestJson<unknown>(
      `/admin/global/collaborators/applications/${encodeURIComponent(applicationId)}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  verifyCertificate(authToken: string, certificateHash: string) {
    return requestJson<{
      valid: boolean;
      status: string;
      certificateHash: string;
      ownerName?: string;
      approvedUnits?: number;
      complementaryHours?: number;
      reason?: string;
      revokedAt?: string;
    }>(
      '/admin/global/certificates/verify',
      { method: 'POST', body: JSON.stringify({ certificateHash }) },
      authToken,
    );
  },
  revokeCertificate(
    authToken: string,
    payload: { certificateHash: string; userId: string; reason: string },
  ) {
    return requestJson<unknown>(
      '/admin/global/certificates/revoke',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  moderateUnit(
    authToken: string,
    unitId: string,
    payload: { action: 'SUSPEND' | 'REOPEN'; reason: string },
  ) {
    return requestJson<unknown>(
      `/admin/global/units/${encodeURIComponent(unitId)}/moderate`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },

  // Página 4 — Catálogo Acadêmico & MEC
  getCatalogOverview(authToken: string) {
    return requestJson<SuperadminCatalogResponse>('/admin/global/catalog', {}, authToken);
  },
  syncMecCatalog(authToken: string) {
    return requestJson<Record<string, unknown>>(
      '/admin/global/catalog/sync-mec',
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  reviewInstitutionalRequest(
    authToken: string,
    kind: 'claim' | 'membership',
    id: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
  ) {
    return requestJson<unknown>(
      `/admin/global/catalog/requests/${kind}/${encodeURIComponent(id)}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateSourceStatus(
    authToken: string,
    sourceId: string,
    operationalStatus: 'ACTIVE' | 'DEGRADED' | 'INACTIVE',
  ) {
    return requestJson<unknown>(
      `/admin/global/catalog/sources/${encodeURIComponent(sourceId)}`,
      { method: 'PATCH', body: JSON.stringify({ operationalStatus }) },
      authToken,
    );
  },
  updateBlockedDomains(authToken: string, blockedDomains: string[]) {
    return requestJson<{ blockedDomains: string[] }>(
      '/admin/global/catalog/blocked-domains',
      { method: 'PATCH', body: JSON.stringify({ blockedDomains }) },
      authToken,
    );
  },
  listSourceRequests(authToken: string, status?: string) {
    const suffix = status ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson<SourceRequestItem[]>(
      `/admin/global/catalog/source-requests${suffix}`,
      {},
      authToken,
    );
  },
  testSourceRequestUrl(authToken: string, requestId: string) {
    return requestJson<SourceUrlTestResult>(
      `/admin/global/catalog/source-requests/${encodeURIComponent(requestId)}/test`,
      { method: 'POST' },
      authToken,
    );
  },
  reviewSourceRequest(
    authToken: string,
    requestId: string,
    payload: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
  ) {
    return requestJson<{
      id: string;
      status: string;
      approvedSourceId: string | null;
      reviewNotes: string | null;
      reviewedAt: string | null;
    }>(
      `/admin/global/catalog/source-requests/${encodeURIComponent(requestId)}/review`,
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },

  // Página 5 — Usuários & RBAC
  listUsers(
    authToken: string,
    params?: { q?: string; role?: string; status?: string; page?: number; pageSize?: number },
  ) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.role) qs.set('role', params.role);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.pageSize) qs.set('pageSize', String(params.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<SuperadminUsersPageResponse>(`/admin/global/users${suffix}`, {}, authToken);
  },
  getUserDetail(authToken: string, userId: string) {
    return requestJson<SuperadminUserDetailResponse>(
      `/admin/global/users/${encodeURIComponent(userId)}`,
      {},
      authToken,
    );
  },
  updateUserRole(
    authToken: string,
    userId: string,
    payload: {
      isHubAdmin?: boolean;
      perspective?: Perspective;
      collaboratorStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
      collaboratorAreas?: string[];
      cloudPlanActive?: boolean;
    },
  ) {
    return requestJson<SuperadminUserDetailResponse>(
      `/admin/global/users/${encodeURIComponent(userId)}/role`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  updateUserStatus(authToken: string, userId: string, isActive: boolean, reason?: string) {
    return requestJson<{ id: string; isActive: boolean }>(
      `/admin/global/users/${encodeURIComponent(userId)}/status`,
      { method: 'PATCH', body: JSON.stringify({ isActive, reason }) },
      authToken,
    );
  },
  forceVerifyEmail(authToken: string, userId: string) {
    return requestJson<{ id: string; emailVerified: boolean }>(
      `/admin/global/users/${encodeURIComponent(userId)}/verify-email`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },
  sendPasswordResetLink(authToken: string, userId: string) {
    return requestJson<{ sent: boolean }>(
      `/admin/global/users/${encodeURIComponent(userId)}/reset-password-link`,
      { method: 'POST', body: JSON.stringify({}) },
      authToken,
    );
  },

  // Página 6 — Rede Federada & Planos Cloud
  getFederationOverview(authToken: string) {
    return requestJson<SuperadminFederationResponse>('/admin/global/federation', {}, authToken);
  },
  createFederatedInstance(
    authToken: string,
    payload: {
      name: string;
      organizationName: string;
      baseUrl: string;
      platformVersion?: string;
      syncMode?: 'READ_ONLY' | 'PUBLIC_METADATA';
    },
  ) {
    return requestJson<{ instance: unknown; federationToken: string }>(
      '/admin/global/federation/instances',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },
  revokeFederatedInstance(authToken: string, instanceId: string, reason: string) {
    return requestJson<unknown>(
      `/admin/global/federation/instances/${encodeURIComponent(instanceId)}/revoke`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      authToken,
    );
  },
  updateCloudPlans(
    authToken: string,
    payload: {
      freeMonthlyExecutions?: number;
      cloudMonthlyExecutions?: number;
      monthlyTokenLimit?: number;
      syncEnabled?: boolean;
      syncHubUrl?: string | null;
      lgpdAnonymizeUsers?: boolean;
    },
  ) {
    return requestJson<unknown>(
      '/admin/global/federation/plans',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  assignSponsoredQuota(
    authToken: string,
    payload: {
      email: string;
      cloudPlanActive: boolean;
      cloudMonthlyQuota: number;
      reason: string;
    },
  ) {
    return requestJson<unknown>(
      '/admin/global/federation/sponsored-quota',
      { method: 'POST', body: JSON.stringify(payload) },
      authToken,
    );
  },

  // Página 7 — Infraestrutura, IA & Auditoria Imutável
  getInfrastructureOverview(
    authToken: string,
    params?: { actor?: string; action?: string; targetType?: string; fromDate?: string; toDate?: string },
  ) {
    const qs = new URLSearchParams();
    if (params?.actor) qs.set('actor', params.actor);
    if (params?.action) qs.set('action', params.action);
    if (params?.targetType) qs.set('targetType', params.targetType);
    if (params?.fromDate) qs.set('fromDate', params.fromDate);
    if (params?.toDate) qs.set('toDate', params.toDate);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<SuperadminInfrastructureResponse>(
      `/admin/global/infrastructure${suffix}`,
      {},
      authToken,
    );
  },
  updateAiLimits(
    authToken: string,
    payload: {
      dailyCostLimitUsd?: number;
      monthlyTokenLimit?: number;
      defaultSynthesisModel?: string;
      defaultMracModel?: string;
      aiApiKey?: string;
      aiApiUrl?: string;
      aiModel?: string;
    },
  ) {
    return requestJson<SuperadminInfrastructureResponse['aiLimits']>(
      '/admin/global/infrastructure/ai-limits',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  getAuditExportUrl(format: 'json' | 'csv', params?: { actor?: string; action?: string; targetType?: string }) {
    const qs = new URLSearchParams({ format });
    if (params?.actor) qs.set('actor', params.actor);
    if (params?.action) qs.set('action', params.action);
    if (params?.targetType) qs.set('targetType', params.targetType);
    return `${API_BASE}/admin/global/audit/export?${qs.toString()}`;
  },
  async downloadAuditCsv(
    authToken: string,
    params?: { actor?: string; action?: string; targetType?: string },
  ): Promise<Blob> {
    const url = this.getAuditExportUrl('csv', params);
    const headers: Record<string, string> = {};
    if (authToken && authToken !== 'cookie') {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const res = await fetch(url, { credentials: 'include', headers });
    if (!res.ok) {
      throw new ApiError('Falha ao exportar auditoria CSV.', res.status);
    }
    return res.blob();
  },
};

export const catalogApi = {
  listUniversities(params?: {
    q?: string;
    uf?: string;
    category?: string;
    organizationType?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.uf) qs.set('uf', params.uf);
    if (params?.category) qs.set('category', params.category);
    if (params?.organizationType) qs.set('organizationType', params.organizationType);
    if (params?.status) qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<CatalogUniversitiesResponse>(`/catalog/universities${suffix}`, {}, null, {
      skipUnauthorizedHandler: true,
    });
  },
  listUniversityCourses(
    universityId: string,
    params?: {
      q?: string;
      modality?: string;
      degree?: string;
      area?: string;
      uf?: string;
      page?: number;
      limit?: number;
    },
  ) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.modality) qs.set('modality', params.modality);
    if (params?.degree) qs.set('degree', params.degree);
    if (params?.area) qs.set('area', params.area);
    if (params?.uf) qs.set('uf', params.uf);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<CatalogUniversityCoursesResponse>(
      `/catalog/universities/${encodeURIComponent(universityId)}/courses${suffix}`,
      {},
      null,
      { skipUnauthorizedHandler: true },
    );
  },
  listCourses(params?: {
    q?: string;
    uf?: string;
    category?: string;
    modality?: string;
    degree?: string;
    area?: string;
    universityId?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = new URLSearchParams();
    if (params?.q) qs.set('q', params.q);
    if (params?.uf) qs.set('uf', params.uf);
    if (params?.category) qs.set('category', params.category);
    if (params?.modality) qs.set('modality', params.modality);
    if (params?.degree) qs.set('degree', params.degree);
    if (params?.area) qs.set('area', params.area);
    if (params?.universityId) qs.set('universityId', params.universityId);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<PaginatedCatalogResponse<CatalogCourseItem>>(
      `/catalog/courses${suffix}`,
      {},
      null,
      { skipUnauthorizedHandler: true },
    );
  },
  triggerMecSync(authToken: string, payload?: { forceDownload?: boolean; inepYear?: string }) {
    return requestJson<{ jobId: string; status: string; alreadyRunning: boolean }>(
      '/admin/catalog/sync-mec',
      { method: 'POST', body: JSON.stringify(payload ?? {}) },
      authToken,
    );
  },
  getMecSyncStatus(authToken: string) {
    return requestJson<MecSyncJobStatusResponse>('/admin/catalog/sync-mec/status', {}, authToken);
  },
};

// Perfis Públicos (Pessoal & Institucional), Upload de Imagens & Descoberta no Explorar
async function uploadMultipart<T>(
  path: string,
  file: File,
  authToken: string,
): Promise<T> {
  const formData = new FormData();
  formData.append('file', file);
  const bearerToken = authToken && authToken !== 'cookie' ? authToken : null;
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    body: formData,
  });

  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        message = errBody.message.join(', ');
      } else if (errBody.message) {
        message = errBody.message;
      }
    } catch {
      // keep status
    }
    throw new ApiError(localizeApiError(message), response.status);
  }

  return (await response.json()) as T;
}

export const profilesApi = {
  explore(filters: { q?: string; type?: 'all' | 'people' | 'institutions'; area?: string } = {}) {
    const params = new URLSearchParams();
    if (filters.q) params.set('q', filters.q);
    if (filters.type) params.set('type', filters.type);
    if (filters.area) params.set('area', filters.area);
    const qs = params.toString();
    return requestJson<ExploreProfilesResponse>(`/profiles/explore${qs ? `?${qs}` : ''}`);
  },
  getMe(authToken: string) {
    return requestJson<MyEditableProfileResponse>('/profiles/me', {}, authToken);
  },
  updateMe(
    authToken: string,
    payload: {
      fullName?: string;
      username?: string;
      perspective?: Perspective;
      headline?: string | null;
      bio?: string | null;
      institutionText?: string | null;
      courseOrArea?: string | null;
      interests?: string[];
      websiteUrl?: string | null;
      lattesUrl?: string | null;
      githubUrl?: string | null;
      linkedinUrl?: string | null;
      isPublic?: boolean;
      showBio?: boolean;
      showInstitution?: boolean;
      showInterests?: boolean;
      showSocialLinks?: boolean;
      showMemberships?: boolean;
      showContributions?: boolean;
    },
  ) {
    return requestJson<MyEditableProfileResponse>(
      '/profiles/me',
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  uploadMyAvatar(authToken: string, file: File) {
    return uploadMultipart<{ avatarUrl: string }>('/profiles/me/avatar', file, authToken);
  },
  deleteMyAvatar(authToken: string) {
    return requestJson<{ removed: boolean }>('/profiles/me/avatar', { method: 'DELETE' }, authToken);
  },
  updateMyMembership(
    authToken: string,
    organizationId: string,
    payload: { isPublic?: boolean; title?: string | null },
  ) {
    return requestJson<ProfileMembershipSummary>(
      `/profiles/me/memberships/${encodeURIComponent(organizationId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  leaveOrganization(authToken: string, organizationId: string) {
    return requestJson<{ left: boolean }>(
      `/profiles/me/memberships/${encodeURIComponent(organizationId)}`,
      { method: 'DELETE' },
      authToken,
    );
  },
  getPublicUser(slug: string, authToken?: string | null, previewAsVisitor = false) {
    const qs = previewAsVisitor ? '?preview=visitor' : '';
    return requestJson<PublicPersonalProfileResponse>(
      `/profiles/users/${encodeURIComponent(slug)}${qs}`,
      {},
      authToken,
      { skipUnauthorizedHandler: true },
    );
  },
  getPublicInstitution(slug: string, authToken?: string | null) {
    return requestJson<PublicInstitutionProfileResponse>(
      `/profiles/institutions/${encodeURIComponent(slug)}`,
      {},
      authToken,
      { skipUnauthorizedHandler: true },
    );
  },
  updateInstitution(
    authToken: string,
    organizationId: string,
    payload: {
      name?: string;
      slug?: string;
      type?: OrganizationType;
      description?: string | null;
      websiteUrl?: string | null;
      socialLinks?: InstitutionSocialLinks;
      knowledgeAreas?: string[];
      isPublic?: boolean;
      showMembers?: boolean;
    },
  ) {
    return requestJson<PublicInstitutionProfileResponse>(
      `/profiles/institutions/${encodeURIComponent(organizationId)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      authToken,
    );
  },
  uploadInstitutionLogo(authToken: string, organizationId: string, file: File) {
    return uploadMultipart<{ logoUrl: string }>(
      `/profiles/institutions/${encodeURIComponent(organizationId)}/logo`,
      file,
      authToken,
    );
  },
  deleteInstitutionLogo(authToken: string, organizationId: string) {
    return requestJson<{ removed: boolean }>(
      `/profiles/institutions/${encodeURIComponent(organizationId)}/logo`,
      { method: 'DELETE' },
      authToken,
    );
  },
};
