import { useCallback, useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import {
  Building2,
  CheckCircle2,
  Download,
  FileCode2,
  Globe,
  Plus,
  Search,
  Server,
  ShieldCheck,
  Sliders,
  XCircle,
} from 'lucide-react';
import type {
  AcademicProgramItem,
  AuditLogItem,
  AuthUserSummary,
  CurriculumComponentItem,
  CurriculumVersionItem,
  GovernanceOverviewResponse,
  InstitutionEditorialSummary,
  Locale,
  MembershipRequestItem,
  MracBreakdown,
  OrganizationMemberItem,
  OrganizationSummary,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { DocumentsWorkspace } from '../components/DocumentsWorkspace';
import { InstanceMailSettingsSection } from '../components/InstanceMailSettingsSection';
import {
  sectionFromRoute,
  SuperadminPanel,
  type SuperadminSection,
} from '../components/superadmin/SuperadminPanel';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import type { AppRoute } from '../hooks/useAppRoute';
import { editorialApi } from '../services/api';
import { AcademicStructurePage } from './AcademicStructurePage';
import { PublicInstitutionProfilePage } from './PublicInstitutionProfilePage';

interface ManagementAuditPageProps {
  route?: AppRoute;
  onNavigate?: (next: AppRoute | string) => void;
  locale: Locale;
  authToken: string | null;
  user: AuthUserSummary | null;
  myOrgs: OrganizationSummary[];
  directory: OrganizationSummary[];
  activeOrg: OrganizationSummary | null;
  members: OrganizationMemberItem[];
  requests: MembershipRequestItem[];
  programs: AcademicProgramItem[];
  activeProgramId: string;
  onSelectProgram: (id: string) => void;
  curricula: CurriculumVersionItem[];
  activeCurriculumId: string;
  onSelectCurriculum: (id: string) => void;
  components: CurriculumComponentItem[];
  orgAuditLogs: AuditLogItem[];
  onSelectOrg: (orgId: string) => void;
  onRefreshOrganizations: () => Promise<void>;
  onRefreshOrgDetails: () => Promise<void>;
  onRefreshCurricula: () => Promise<void>;
  onRefreshComponents: () => Promise<void>;
}

type MgmtTab = 'superadmin' | 'public_audit' | 'institution' | 'governance';

export function ManagementAuditPage({
  route = '/gestao',
  onNavigate,
  locale,
  authToken,
  user,
  myOrgs,
  directory,
  activeOrg,
  members,
  requests,
  programs,
  activeProgramId,
  onSelectProgram,
  curricula,
  activeCurriculumId,
  onSelectCurriculum,
  components,
  orgAuditLogs,
  onSelectOrg,
  onRefreshOrganizations,
  onRefreshOrgDetails,
  onRefreshCurricula,
  onRefreshComponents,
}: ManagementAuditPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const isHubAdmin =
    Boolean(user?.isHubAdmin) && (!user?.isDemo || user?.demoPersonaKey === 'demo_admin_hub');
  const isUnivAdmin = activeOrg?.myRole === 'ADMIN' || myOrgs.some((o) => o.myRole === 'ADMIN') || isHubAdmin;

  const routeSection = sectionFromRoute(route);
  const [superadminSection, setSuperadminSection] = useState<SuperadminSection>(
    routeSection ?? 'visao-geral',
  );
  const [tab, setTab] = useState<MgmtTab>(() => {
    if (
      route === '/gestao/instituicao' ||
      route === '/gestao/cursos' ||
      route === '/gestao/ppc' ||
      route === '/gestao/governanca-academica'
    ) {
      return 'institution';
    }
    if (isHubAdmin && authToken) return 'superadmin';
    return 'institution';
  });

  const [instSubTab, setInstSubTab] = useState<'orgs' | 'academic' | 'ppc' | 'mrac_engines'>(() => {
    if (route === '/gestao/cursos') return 'academic';
    if (route === '/gestao/ppc') return 'ppc';
    if (route === '/gestao/governanca-academica') return 'mrac_engines';
    return 'orgs';
  });

  useEffect(() => {
    if (route === '/gestao/instituicao') {
      setTab('institution');
      setInstSubTab('orgs');
    } else if (route === '/gestao/cursos') {
      setTab('institution');
      setInstSubTab('academic');
    } else if (route === '/gestao/ppc') {
      setTab('institution');
      setInstSubTab('ppc');
    } else if (route === '/gestao/governanca-academica') {
      setTab('institution');
      setInstSubTab('mrac_engines');
    } else if (routeSection && isHubAdmin && authToken) {
      setSuperadminSection(routeSection);
      setTab('superadmin');
    } else if (route === '/gestao') {
      if (isHubAdmin && authToken) {
        setTab('superadmin');
      } else if ((isUnivAdmin || user?.perspective === 'ADMIN') && authToken) {
        setTab('institution');
        setInstSubTab('orgs');
      }
    }
  }, [route, routeSection, isHubAdmin, isUnivAdmin, user?.perspective, authToken]);

  // Public Certificate Hash Verification (also auto-verifies /verificar-certificado/:hash)
  const [certHashInput, setCertHashInput] = useState(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/verificar-certificado/')) {
      return decodeURIComponent(window.location.pathname.slice('/verificar-certificado/'.length)).trim().toUpperCase();
    }
    return '';
  });
  const [certVerifying, setCertVerifying] = useState(false);
  const [certResult, setCertResult] = useState<{
    valid: boolean;
    revoked: boolean;
    revocationReason?: string | null;
    certificateHash: string;
    curatorName?: string;
    approvedUnitsCount?: number;
    totalCreditMinutes?: number;
    totalCreditHours?: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.location.pathname.startsWith('/verificar-certificado/')) return;
    const hash = decodeURIComponent(
      window.location.pathname.slice('/verificar-certificado/'.length),
    )
      .trim()
      .toUpperCase();
    if (!hash) return;
    setTab('public_audit');
    setCertHashInput(hash);
    setCertVerifying(true);
    void editorialApi
      .verifyCertificatePublic(hash)
      .then((res) => setCertResult(res))
      .catch(() => undefined)
      .finally(() => setCertVerifying(false));
  }, []);

  async function handleVerifyPublicCertificate(e: React.FormEvent) {
    e.preventDefault();
    if (!certHashInput.trim()) return;
    setCertVerifying(true);
    try {
      const res = await editorialApi.verifyCertificatePublic(certHashInput.trim());
      setCertResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao verificar certificado');
    } finally {
      setCertVerifying(false);
    }
  }

  // Public Audit state
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditQuery, setAuditQuery] = useState('');
  const [auditTarget, setAuditTarget] = useState('');

  // Governance Global state (Hub Admin)
  const [gov, setGov] = useState<GovernanceOverviewResponse | null>(null);
  const [govLoading, setGovLoading] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [syncHubUrl, setSyncHubUrl] = useState('');
  const [lgpdAnon, setLgpdAnon] = useState(true);
  const [tokenLimit, setTokenLimit] = useState(1000000);
  const [newAreaSlug, setNewAreaSlug] = useState('');
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaDesc, setNewAreaDesc] = useState('');

  // Institution sub-tab & Editorial summary (Admin Univ)
  const [instSummary, setInstSummary] = useState<InstitutionEditorialSummary | null>(null);
  const [mracForm, setMracForm] = useState<MracBreakdown | null>(null);
  const [suspendNote, setSuspendNote] = useState('');

  const loadInstitutionSummary = useCallback(async () => {
    if (!authToken || !activeOrg || !isUnivAdmin) return;
    try {
      const data = await editorialApi.getInstitutionSummary(authToken, activeOrg.id);
      setInstSummary(data);
      setMracForm(data.mracCriteria);
    } catch {
      // ignore if user not admin of this specific org
    }
  }, [authToken, activeOrg, isUnivAdmin]);

  const loadPublicAudit = useCallback(async () => {
    setAuditLoading(true);
    try {
      const list = await editorialApi.listPublicAudit({
        q: auditQuery.trim() || undefined,
        targetType: auditTarget || undefined,
        limit: 120,
      });
      setAuditLogs(list);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar auditoria pública');
    } finally {
      setAuditLoading(false);
    }
  }, [auditQuery, auditTarget, toast]);

  const loadGovernance = useCallback(async () => {
    if (!authToken || !isHubAdmin) return;
    setGovLoading(true);
    try {
      const data = await editorialApi.getGovernanceOverview(authToken);
      setGov(data);
      setSyncEnabled(data.settings.syncEnabled);
      setSyncHubUrl(data.settings.syncHubUrl ?? '');
      setLgpdAnon(data.settings.lgpdAnonymizeUsers);
      setTokenLimit(data.settings.monthlyTokenLimit);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar governança');
    } finally {
      setGovLoading(false);
    }
  }, [authToken, isHubAdmin, toast]);

  useEffect(() => {
    void loadPublicAudit();
  }, [loadPublicAudit]);

  useEffect(() => {
    if (tab === 'governance') {
      void loadGovernance();
    }
    if (tab === 'institution' && instSubTab === 'mrac_engines') {
      void loadInstitutionSummary();
    }
  }, [tab, instSubTab, loadGovernance, loadInstitutionSummary]);

  async function handleSaveOrgMrac(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !activeOrg || !mracForm) return;
    try {
      await editorialApi.updateOrgMrac(
        authToken,
        activeOrg.id,
        mracForm as unknown as Record<string, number>,
      );
      toast.success('Critérios MRAC da Universidade atualizados!');
      await loadInstitutionSummary();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar MRAC');
    }
  }

  async function handleApproveDocenteEngine(engineId: string) {
    if (!authToken) return;
    try {
      await editorialApi.approveInstitutionEngine(authToken, engineId);
      toast.success('Motor Editorial de docente aprovado pela instituição!');
      await loadInstitutionSummary();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao aprovar motor');
    }
  }

  async function handleSuspendOrgUnit(unitId: string) {
    if (!authToken) return;
    const reason = suspendNote.trim() || 'Suspensão institucional preventiva para revisão curricular.';
    try {
      await editorialApi.reviewStudyUnit(authToken, unitId, {
        decision: 'SUSPEND',
        note: reason,
      });
      setSuspendNote('');
      toast.info('Unidade institucional suspensa e registrada em log de auditoria.');
      await loadInstitutionSummary();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao suspender unidade');
    }
  }

  async function handleToggleArea(areaId: string, currentActive: boolean) {
    if (!authToken) return;
    try {
      await editorialApi.updateArea(authToken, areaId, { isActive: !currentActive });
      toast.success(!currentActive ? 'Área ativada.' : 'Área desativada.');
      await loadGovernance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar área');
    }
  }

  async function handleToggleCloudPlan(userId: string, currentActive: boolean) {
    if (!authToken) return;
    try {
      await editorialApi.toggleUserCloudPlan(authToken, userId, !currentActive);
      toast.success(!currentActive ? 'Plano Cloud ativado para o usuário.' : 'Plano Cloud desativado.');
      await loadGovernance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar plano Cloud');
    }
  }

  function handleExportAuditJson() {
    const blob = new Blob([JSON.stringify(auditLogs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ementaris-auditoria-publica.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportAuditCsv() {
    const qs = new URLSearchParams({ format: 'csv', limit: '200' });
    if (auditTarget) qs.set('targetType', auditTarget);
    if (auditQuery.trim()) qs.set('q', auditQuery.trim());
    window.open(`${editorialApi.getApiBase()}/editorial/audit/public?${qs.toString()}`, '_blank');
  }

  async function handleReviewCollab(appId: string, decision: 'APPROVED' | 'REJECTED') {
    if (!authToken) return;
    try {
      await editorialApi.reviewCollaboratorApplication(authToken, appId, { decision });
      toast.success(decision === 'APPROVED' ? 'Colaborador aprovado!' : 'Candidatura rejeitada.');
      await loadGovernance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao avaliar candidatura');
    }
  }

  async function handleReviewCommunityEngine(engineId: string, decision: 'APPROVE' | 'REJECT') {
    if (!authToken) return;
    try {
      await editorialApi.reviewCommunityEngine(authToken, engineId, { decision });
      toast.success(
        decision === 'APPROVE'
          ? 'Motor homologado e publicado na Comunidade!'
          : 'Motor devolvido para privado.',
      );
      await loadGovernance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao homologar motor');
    }
  }

  async function handleCreateArea(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    try {
      await editorialApi.createArea(authToken, {
        slug: newAreaSlug.trim(),
        name: newAreaName.trim(),
        description: newAreaDesc.trim(),
      });
      setNewAreaSlug('');
      setNewAreaName('');
      setNewAreaDesc('');
      toast.success('Área do Conhecimento criada!');
      await loadGovernance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar área');
    }
  }

  async function handleSaveGovernance(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken) return;
    try {
      const updated = await editorialApi.updateGovernance(authToken, {
        syncEnabled,
        syncHubUrl: syncHubUrl.trim() || null,
        lgpdAnonymizeUsers: lgpdAnon,
        monthlyTokenLimit: Number(tokenLimit) || 1000000,
      });
      setGov(updated);
      toast.success('Configurações de Governança e LGPD atualizadas.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar governança');
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        eyebrow={
          tab === 'superadmin'
            ? isPt
              ? 'GOVERNANÇA GLOBAL DO HUB CENTRAL'
              : 'HUB CENTRAL GLOBAL GOVERNANCE'
            : isPt
              ? 'ADMINISTRAÇÃO UNIVERSITÁRIA'
              : 'UNIVERSITY ADMINISTRATION'
        }
        title={
          tab === 'superadmin'
            ? isPt
              ? 'Painel Superadmin Hub Central'
              : 'Hub Central Superadmin Panel'
            : isPt
              ? 'Minha Universidade'
              : 'My University'
        }
        description={
          tab === 'superadmin'
            ? isPt
              ? 'Observabilidade global, homologação de motores, curadoria, catálogo e-MEC, rede federada e infraestrutura.'
              : 'Global observability, engine approvals, curation, e-MEC catalog, federation network, and infrastructure.'
            : isPt
              ? 'Gerencie vínculos institucionais, cursos e matrizes curriculares e-MEC, extração de PPCs e critérios MRAC da sua universidade.'
              : 'Manage institutional affiliations, e-MEC courses & curricula, PPC extraction, and MRAC criteria.'
        }
      />

      {/* SUPERADMIN 7-SECTION PANEL */}
      {tab === 'superadmin' && isHubAdmin && authToken && user && (
        <SuperadminPanel
          authToken={authToken}
          locale={locale}
          adminEmail={user.email}
          activeSection={superadminSection}
          onSelectSection={(sec, nextRoute) => {
            setSuperadminSection(sec);
            onNavigate?.(nextRoute);
          }}
        />
      )}

      {/* TAB 1: PUBLIC AUDIT (Visitors & All) */}
      {tab === 'public_audit' && (
        <div className="em-stack-md">
          <Card
            padding="md"
            style={{
              borderLeft: '4px solid #0B2E59',
              background: 'rgba(11, 46, 89, 0.05)',
              fontSize: '0.86rem',
              lineHeight: 1.55,
              color: 'var(--em-text-secondary)',
            }}
          >
            <strong style={{ color: 'var(--em-text-primary)' }}>
              Nota de Transparência &amp; Reprodutibilidade Científica:
            </strong>{' '}
            Cada execução dos Motores Editoriais registra fontes primárias consultadas, pontuação MRAC
            (escala 0–100, 6 critérios ponderados, retenção automática abaixo de 55 ou evidência &lt; 2),
            versão do prompt e assinatura humana do curador. Utilize o verificador abaixo para validar
            certificados de horas complementares ou exporte toda a trilha em JSON/CSV.
          </Card>

          <InfoNoticeBanner noticeId="complementary-hours-certification" />

          <Card padding="md">
            <form
              onSubmit={(e) => void handleVerifyPublicCertificate(e)}
              style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '0.2rem' }}>
                  Verificação Pública de Certificado de Horas Complementares
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--em-text-muted)' }}>
                  Informe o código hash (20 caracteres) do extrato do curador para validar autenticidade e carga horária.
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  className="em-input"
                  style={{ minWidth: '220px', fontFamily: 'var(--em-font-mono)' }}
                  placeholder="Ex.: A1B2C3D4E5F67890ABCD"
                  value={certHashInput}
                  onChange={(e) => setCertHashInput(e.target.value.toUpperCase())}
                />
                <Button type="submit" size="sm" variant="primary" disabled={certVerifying || !certHashInput.trim()}>
                  {certVerifying ? 'Verificando...' : 'Verificar Hash'}
                </Button>
              </div>
            </form>
            {certResult && (
              <div
                style={{
                  marginTop: '0.75rem',
                  padding: '0.7rem 0.9rem',
                  borderRadius: '8px',
                  border: `1px solid ${certResult.valid ? '#2A594B' : '#b42318'}`,
                  background: certResult.valid ? 'rgba(42, 89, 75, 0.08)' : 'rgba(180, 35, 24, 0.08)',
                  fontSize: '0.86rem',
                }}
              >
                {certResult.valid ? (
                  <span>
                    <strong>Certificado Autêntico ({certResult.certificateHash}):</strong> Curador(a){' '}
                    <strong>{certResult.curatorName}</strong> — {certResult.approvedUnitsCount} unidade(s) validada(s) ·{' '}
                    <strong>
                      {certResult.totalCreditMinutes} min ({certResult.totalCreditHours}h)
                    </strong>{' '}
                    de horas complementares auditáveis.
                  </span>
                ) : certResult.revoked ? (
                  <span>
                    <strong>Certificado Revogado ({certResult.certificateHash}):</strong>{' '}
                    {certResult.revocationReason || 'Revogado pela governança.'}
                  </span>
                ) : (
                  <span>
                    <strong>Hash não encontrado ({certResult.certificateHash}):</strong> Nenhum certificado válido corresponde a este código.
                  </span>
                )}
              </div>
            )}
          </Card>

          <Card padding="md">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', flex: 1 }}>
                <div style={{ position: 'relative', minWidth: '220px', flex: 1 }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--em-text-muted)' }}
                  />
                  <input
                    className="em-input"
                    style={{ paddingLeft: '2.1rem', width: '100%' }}
                    placeholder="Filtrar por ação, ID ou entidade..."
                    value={auditQuery}
                    onChange={(e) => setAuditQuery(e.target.value)}
                  />
                </div>
                <select
                  className="em-input"
                  value={auditTarget}
                  onChange={(e) => setAuditTarget(e.target.value)}
                >
                  <option value="">Todas as entidades</option>
                  <option value="StudyUnit">StudyUnit (Unidades)</option>
                  <option value="EditorialEngine">EditorialEngine (Motores)</option>
                  <option value="CollaboratorApplication">Candidaturas</option>
                  <option value="GovernanceSettings">Governança</option>
                  <option value="Organization">Organizações</option>
                </select>
              </div>

              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <Button size="sm" variant="secondary" onClick={handleExportAuditJson}>
                  <Download size={14} />
                  Exportar JSON
                </Button>
                <Button size="sm" variant="primary" onClick={handleExportAuditCsv}>
                  <Download size={14} />
                  Exportar CSV
                </Button>
              </div>
            </div>
          </Card>

          <Card padding="md">
            {auditLoading ? (
              <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>Carregando logs de auditoria...</p>
            ) : auditLogs.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>Nenhum log encontrado.</p>
            ) : (
              <div className="em-stack-xs">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    style={{
                      padding: '0.7rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid var(--em-border-hairline)',
                      background: 'var(--em-bg-subtle)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.3rem' }}>
                      <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
                        <Badge tone="green" mono>
                          {log.action}
                        </Badge>
                        <Badge tone="neutral" mono>
                          {log.targetType}:{log.targetId.slice(0, 10)}
                        </Badge>
                        <span style={{ fontSize: '0.82rem', color: 'var(--em-text-secondary)' }}>
                          por <strong>{log.actorEmail ?? 'Sistema'}</strong>
                        </span>
                      </div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)', fontFamily: 'var(--em-font-mono)' }}>
                        {new Date(log.createdAt).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    {log.metadata != null && (
                      <pre
                        style={{
                          margin: '0.35rem 0 0',
                          padding: '0.55rem',
                          borderRadius: '6px',
                          background: '#13241F',
                          color: '#CBD5E1',
                          fontSize: '0.73rem',
                          overflowX: 'auto',
                        }}
                      >
                        {JSON.stringify(log.metadata, null, 2)}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 2: INSTITUTION, PROFILE & PPCs (navegação exclusiva pela barra lateral) */}
      {tab === 'institution' && authToken && user && (
        <div className="em-stack-md">
          <InfoNoticeBanner noticeId="opencore-lgpd-sovereignty" />

          {instSubTab === 'orgs' && (
            activeOrg ? (
              <PublicInstitutionProfilePage
                slug={activeOrg.slug}
                locale={locale}
                authToken={authToken}
                onNavigate={(path) => onNavigate?.(path)}
                onOpenUnit={(code) => onNavigate?.(`/unidade/${encodeURIComponent(code)}`)}
              />
            ) : (
              <Card padding="lg" style={{ textAlign: 'center', background: '#FAF9F6', border: '1px solid #E5E3DC' }}>
                <div style={{ maxWidth: '480px', margin: '1rem auto' }}>
                  <Building2 size={36} color="#0B2E59" style={{ margin: '0 auto 0.75rem' }} />
                  <h3 style={{ margin: '0 0 0.5rem', color: '#0B2E59', fontSize: '1.15rem' }}>
                    {isPt ? 'Perfil da Universidade indisponível' : 'University Profile unavailable'}
                  </h3>
                  <p className="em-muted" style={{ margin: 0, fontSize: '0.88rem' }}>
                    {isPt
                      ? 'Nenhuma universidade ativa vinculada à sua conta no momento.'
                      : 'No active university linked to your account yet.'}
                  </p>
                </div>
              </Card>
            )
          )}

          {instSubTab === 'academic' && (
            activeOrg ? (
              <AcademicStructurePage
                locale={locale}
                authToken={authToken}
                activeOrg={activeOrg}
                programs={programs}
                activeProgramId={activeProgramId}
                onSelectProgram={onSelectProgram}
                curricula={curricula}
                activeCurriculumId={activeCurriculumId}
                onSelectCurriculum={onSelectCurriculum}
                components={components}
                auditLogs={orgAuditLogs}
                onRefreshOrgDetails={onRefreshOrgDetails}
                onRefreshCurricula={onRefreshCurricula}
                onRefreshComponents={onRefreshComponents}
              />
            ) : (
              <Card padding="lg" style={{ textAlign: 'center', background: '#FAF9F6', border: '1px solid #E5E3DC' }}>
                <div style={{ maxWidth: '480px', margin: '1rem auto' }}>
                  <Building2 size={36} color="#0B2E59" style={{ margin: '0 auto 0.75rem' }} />
                  <h3 style={{ margin: '0 0 0.5rem', color: '#0B2E59', fontSize: '1.15rem' }}>
                    {isPt ? 'Nenhuma universidade ativa selecionada' : 'No active university selected'}
                  </h3>
                  <p className="em-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.88rem' }}>
                    {isPt
                      ? 'Para gerenciar cursos, programas acadêmicos e matrizes curriculares, selecione ou vincule sua instituição de ensino.'
                      : 'To manage courses and curricula, select or claim your academic institution.'}
                  </p>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setInstSubTab('orgs');
                      onNavigate?.('/gestao/instituicao');
                    }}
                  >
                    <Building2 size={14} />
                    {isPt ? 'Selecionar / Reivindicar Universidade' : 'Select / Claim University'}
                  </Button>
                </div>
              </Card>
            )
          )}

          {instSubTab === 'ppc' && (
            activeOrg ? (
              <DocumentsWorkspace
                locale={locale}
                authToken={authToken}
                activeOrgId={activeOrg.id}
                canEdit={true}
                programs={programs}
                onVersionApproved={() => void onRefreshCurricula()}
              />
            ) : (
              <Card padding="lg" style={{ textAlign: 'center', background: '#FAF9F6', border: '1px solid #E5E3DC' }}>
                <div style={{ maxWidth: '480px', margin: '1rem auto' }}>
                  <Building2 size={36} color="#0B2E59" style={{ margin: '0 auto 0.75rem' }} />
                  <h3 style={{ margin: '0 0 0.5rem', color: '#0B2E59', fontSize: '1.15rem' }}>
                    {isPt ? 'Nenhuma universidade ativa selecionada' : 'No active university selected'}
                  </h3>
                  <p className="em-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.88rem' }}>
                    {isPt
                      ? 'Para realizar upload e extração de PPCs/ementas, selecione ou vincule sua instituição de ensino.'
                      : 'To upload and extract PPC documents, select or claim your academic institution.'}
                  </p>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setInstSubTab('orgs');
                      onNavigate?.('/gestao/instituicao');
                    }}
                  >
                    <Building2 size={14} />
                    {isPt ? 'Selecionar / Reivindicar Universidade' : 'Select / Claim University'}
                  </Button>
                </div>
              </Card>
            )
          )}

          {instSubTab === 'mrac_engines' && (
            activeOrg ? (
              <div className="em-stack-md">
                {/* Critérios MRAC da Universidade */}
                {mracForm && (
                  <Card padding="md">
                    <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
                      Critérios MRAC da Universidade ({activeOrg.name})
                    </h3>
                    <form onSubmit={(e) => void handleSaveOrgMrac(e)} className="em-stack-sm">
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
                        {(
                          [
                            ['relevance', 'Relevância'],
                            ['recency', 'Atualidade'],
                            ['sourceAuthority', 'Autoridade da Fonte'],
                            ['curriculumFit', 'Aderência Curricular'],
                            ['epistemicClarity', 'Clareza Epistêmica'],
                            ['practicalApplicability', 'Aplicabilidade Prática'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.82rem' }}>
                            <span>{label}</span>
                            <input
                              className="em-input"
                              type="number"
                              step="0.01"
                              min="0"
                              max="1"
                              value={mracForm[key]}
                              onChange={(e) =>
                                setMracForm((prev) =>
                                  prev ? { ...prev, [key]: Number(e.target.value) } : prev,
                                )
                              }
                            />
                          </label>
                        ))}
                      </div>
                      <div>
                        <Button type="submit" size="sm" variant="primary">
                          Salvar Critérios MRAC
                        </Button>
                      </div>
                    </form>
                  </Card>
                )}

                {/* Aprovação de Motores Editoriais de Docentes */}
                <Card padding="md">
                  <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
                    Motores Editoriais de Docentes ({instSummary?.orgEngines.length ?? 0})
                  </h3>
                  {!instSummary || instSummary.orgEngines.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-muted)' }}>
                      Nenhum motor vinculado a esta universidade.
                    </p>
                  ) : (
                    <div className="em-stack-xs">
                      {instSummary.orgEngines.map((eng) => (
                        <div
                          key={eng.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '0.6rem',
                            padding: '0.65rem',
                            borderRadius: '6px',
                            border: '1px solid var(--em-border-hairline)',
                          }}
                        >
                          <div>
                            <strong>{eng.name}</strong> por {eng.ownerName}{' '}
                            <Badge tone={eng.institutionApproved ? 'green' : 'warning'}>
                              {eng.institutionApproved ? 'Aprovado pela Universidade' : 'Pendente de Aprovação'}
                            </Badge>
                          </div>
                          {!eng.institutionApproved && (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => void handleApproveDocenteEngine(eng.id)}
                            >
                              Aprovar Motor
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Suspensão de Unidades Institucionais */}
                <Card padding="md">
                  <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
                    Unidades Institucionais ({instSummary?.orgUnits.length ?? 0})
                  </h3>
                  <input
                    className="em-input"
                    style={{ width: '100%', marginBottom: '0.65rem' }}
                    placeholder="Justificativa para suspensão institucional (gravada em auditoria)"
                    value={suspendNote}
                    onChange={(e) => setSuspendNote(e.target.value)}
                  />
                  <div className="em-stack-xs">
                    {(instSummary?.orgUnits ?? []).map((u) => (
                      <div
                        key={u.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.6rem',
                          padding: '0.65rem',
                          borderRadius: '6px',
                          border: '1px solid var(--em-border-hairline)',
                        }}
                      >
                        <div>
                          <code>{u.code}</code> <strong>{u.title}</strong>{' '}
                          <Badge tone={u.status === 'APPROVED_PUBLISHED' ? 'green' : 'warning'}>
                            {u.status}
                          </Badge>
                        </div>
                        {u.status !== 'SUSPENDED' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleSuspendOrgUnit(u.id)}
                          >
                            Suspender Unidade
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            ) : (
              <Card padding="lg" style={{ textAlign: 'center', background: '#FAF9F6', border: '1px solid #E5E3DC' }}>
                <div style={{ maxWidth: '480px', margin: '1rem auto' }}>
                  <Building2 size={36} color="#0B2E59" style={{ margin: '0 auto 0.75rem' }} />
                  <h3 style={{ margin: '0 0 0.5rem', color: '#0B2E59', fontSize: '1.15rem' }}>
                    {isPt ? 'Nenhuma universidade ativa selecionada' : 'No active university selected'}
                  </h3>
                  <p className="em-muted" style={{ margin: '0 0 1.25rem', fontSize: '0.88rem' }}>
                    {isPt
                      ? 'Para calibrar critérios MRAC e homologar motores de docentes, selecione ou vincule sua instituição de ensino.'
                      : 'To configure MRAC criteria and approve faculty engines, select or claim your academic institution.'}
                  </p>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      setInstSubTab('orgs');
                      onNavigate?.('/gestao/instituicao');
                    }}
                  >
                    <Building2 size={14} />
                    {isPt ? 'Selecionar / Reivindicar Universidade' : 'Select / Claim University'}
                  </Button>
                </div>
              </Card>
            )
          )}
        </div>
      )}

      {/* TAB 3: GLOBAL GOVERNANCE & INFRASTRUCTURE (Hub Admin) */}
      {tab === 'governance' && isHubAdmin && authToken && (
        <div className="em-stack-lg">
          {govLoading || !gov ? (
            <Card padding="lg">
              <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>Carregando painel global...</p>
            </Card>
          ) : (
            <>
              {/* Token & Platform Telemetry */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
                <Card padding="md">
                  <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>Modo de Operação</div>
                  <div style={{ marginTop: '0.3rem' }}>
                    <Badge tone="green" mono>
                      {gov.deploymentMode}
                    </Badge>
                  </div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>Consumo de Tokens</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--em-font-mono)' }}>
                    {gov.tokenStats.totalTokensUsed.toLocaleString('pt-BR')} /{' '}
                    {gov.tokenStats.monthlyTokenLimit.toLocaleString('pt-BR')}
                  </div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>Unidades Publicadas</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{gov.tokenStats.publishedUnitsCount}</div>
                </Card>
                <Card padding="md">
                  <div style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>Rascunhos na Fila</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{gov.tokenStats.draftUnitsCount}</div>
                </Card>
              </div>

              {/* Pending Collaborator Applications */}
              <Card padding="md">
                <h3 style={{ margin: '0 0 0.7rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <ShieldCheck size={16} />
                  Candidaturas a Colaborador Voluntário ({gov.pendingCollaboratorApps.length})
                </h3>
                {gov.pendingCollaboratorApps.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-muted)' }}>
                    Nenhuma candidatura pendente.
                  </p>
                ) : (
                  <div className="em-stack-xs">
                    {gov.pendingCollaboratorApps.map((app) => (
                      <div
                        key={app.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--em-border-hairline)',
                        }}
                      >
                        <div>
                          <strong>{app.userFullName}</strong> ({app.userEmail})
                          <div style={{ fontSize: '0.82rem', color: 'var(--em-text-secondary)', marginTop: '0.2rem' }}>
                            Áreas: {app.requestedAreas.join(', ')} — {app.motivation}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleReviewCollab(app.id, 'APPROVED')}
                          >
                            <CheckCircle2 size={13} />
                            Aprovar
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleReviewCollab(app.id, 'REJECTED')}
                          >
                            <XCircle size={13} />
                            Rejeitar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Pending Community Engines Homologation */}
              <Card padding="md">
                <h3 style={{ margin: '0 0 0.7rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Globe size={16} />
                  Motores Submetidos à Comunidade ({gov.pendingCommunityEngines.length})
                </h3>
                {gov.pendingCommunityEngines.length === 0 ? (
                  <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--em-text-muted)' }}>
                    Nenhum motor aguardando homologação.
                  </p>
                ) : (
                  <div className="em-stack-xs">
                    {gov.pendingCommunityEngines.map((eng) => (
                      <div
                        key={eng.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          padding: '0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--em-border-hairline)',
                        }}
                      >
                        <div>
                          <strong>{eng.name}</strong> por {eng.ownerName} ({eng.areaSlug})
                          <div style={{ fontSize: '0.82rem', color: 'var(--em-text-secondary)' }}>
                            {eng.description}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => void handleReviewCommunityEngine(eng.id, 'APPROVE')}
                          >
                            Homologar
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleReviewCommunityEngine(eng.id, 'REJECT')}
                          >
                            Rejeitar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Manage 5 Standard Areas */}
              <Card padding="md">
                <h3 style={{ margin: '0 0 0.7rem', fontSize: '1rem' }}>
                  Gestão das Áreas do Conhecimento ({gov.areas.length})
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.9rem' }}>
                  {gov.areas.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`em-demo-pill ${a.isActive ? 'em-demo-pill--active' : ''}`}
                      onClick={() => void handleToggleArea(a.id, a.isActive)}
                      title="Clique para ativar/desativar área"
                    >
                      {a.name} ({a.isActive ? 'Ativa' : 'Inativa'})
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => void handleCreateArea(e)}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
                >
                  <input
                    className="em-input"
                    placeholder="slug (ex.: engenharia)"
                    value={newAreaSlug}
                    onChange={(e) => setNewAreaSlug(e.target.value)}
                    required
                  />
                  <input
                    className="em-input"
                    placeholder="Nome da Área"
                    value={newAreaName}
                    onChange={(e) => setNewAreaName(e.target.value)}
                    required
                  />
                  <input
                    className="em-input"
                    style={{ flex: 1, minWidth: '200px' }}
                    placeholder="Descrição"
                    value={newAreaDesc}
                    onChange={(e) => setNewAreaDesc(e.target.value)}
                    required
                  />
                  <Button type="submit" size="sm" variant="primary">
                    <Plus size={13} />
                    Adicionar Área
                  </Button>
                </form>
              </Card>

              {/* Self-Hosted Sync (LGPD) & Token Budget */}
              <Card padding="md">
                <h3 style={{ margin: '0 0 0.7rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Sliders size={16} />
                  Sincronização Self-Hosted (LGPD) & Limite Mensal de Tokens
                </h3>
                <form onSubmit={(e) => void handleSaveGovernance(e)} className="em-stack-sm">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={syncEnabled}
                      onChange={(e) => setSyncEnabled(e.target.checked)}
                    />
                    Habilitar sincronização opt-in de Unidades públicas com o Hub Central
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <input
                      type="checkbox"
                      checked={lgpdAnon}
                      onChange={(e) => setLgpdAnon(e.target.checked)}
                    />
                    Anonimizar dados pessoais de usuários na exportação/sincronização (LGPD)
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                    <input
                      className="em-input"
                      type="url"
                      placeholder="URL do Hub Central (opcional)"
                      value={syncHubUrl}
                      onChange={(e) => setSyncHubUrl(e.target.value)}
                    />
                    <input
                      className="em-input"
                      type="number"
                      min={10000}
                      value={tokenLimit}
                      onChange={(e) => setTokenLimit(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Button type="submit" size="sm" variant="primary">
                      Salvar Governança & LGPD
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Cloud Plans & Users Management */}
              <Card padding="md">
                <h3 style={{ margin: '0 0 0.7rem', fontSize: '1rem' }}>
                  Planos Cloud & Usuários ({gov.managedUsers.length})
                </h3>
                <div className="em-stack-xs">
                  {gov.managedUsers.map((u) => (
                    <div
                      key={u.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '6px',
                        border: '1px solid var(--em-border-hairline)',
                        fontSize: '0.86rem',
                      }}
                    >
                      <div>
                        <strong>{u.fullName}</strong> ({u.email}){' '}
                        <Badge tone="neutral">{u.perspective}</Badge>{' '}
                        {u.cloudPlanActive && <Badge tone="green">Plano Cloud Ativo</Badge>}
                      </div>
                      <Button
                        size="sm"
                        variant={u.cloudPlanActive ? 'secondary' : 'primary'}
                        onClick={() => void handleToggleCloudPlan(u.id, u.cloudPlanActive)}
                      >
                        {u.cloudPlanActive ? 'Desativar Cloud' : 'Ativar Plano Cloud'}
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>

              {/* Transactional Email Configuration (Resend / SMTP / Console / Disabled) */}
              <InstanceMailSettingsSection
                locale={locale}
                authToken={authToken}
                adminEmail={user?.email ?? ''}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
