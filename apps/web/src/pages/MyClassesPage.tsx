import { useCallback, useEffect, useState } from 'react';
import { InfoNoticeBanner } from '../components/InfoNoticeBanner';
import { normalizeEditorialTitle, resolveUniqueCoverUrl } from '../utils/editorial-format';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Copy,
  GraduationCap,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  Send,
  Share2,
  Users,
} from 'lucide-react';
import type {
  AuthUserSummary,
  CatalogCourseItem,
  CatalogUniversityItem,
  ClassMemberItem,
  ClassStudyUnitItem,
  CourseClassItem,
  CurriculumComponentItem,
  Locale,
  OrganizationSummary,
  StudyUnitItem,
  TeachingMaterialItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { MecInstitutionCourseSelector } from '../components/MecInstitutionCourseSelector';
import { PageHeader } from '../components/ui/PageHeader';
import { useToast } from '../components/ui/ToastProvider';
import { classesApi, catalogApi, editorialApi, organizationsApi } from '../services/api';

interface MyClassesPageProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  activeOrgId: string;
  myOrgs: OrganizationSummary[];
  canCreateClass: boolean;
  components: CurriculumComponentItem[];
  initialInviteCode?: string;
  onOpenUnit: (unitCodeOrId: string, classId?: string) => void;
  onRefreshOrganizations?: () => Promise<void>;
  onOpenOrganizations?: () => void;
}

export function MyClassesPage({
  locale,
  authToken,
  user,
  activeOrgId,
  myOrgs,
  canCreateClass,
  components,
  initialInviteCode = '',
  onOpenUnit,
  onRefreshOrganizations,
  onOpenOrganizations,
}: MyClassesPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();

  const [classes, setClasses] = useState<CourseClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [sharedUnits, setSharedUnits] = useState<ClassStudyUnitItem[]>([]);
  const [materials, setMaterials] = useState<TeachingMaterialItem[]>([]);
  const [members, setMembers] = useState<ClassMemberItem[]>([]);
  const [feedUnits, setFeedUnits] = useState<StudyUnitItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Organizations where user can actually create classes (ADMIN or FACULTY, or HubAdmin)
  const teachingOrgs = myOrgs.filter(
    (o) => o.myRole === 'ADMIN' || o.myRole === 'FACULTY' || Boolean(user.isHubAdmin && !user.isDemo),
  );
  const [targetCreateOrgId, setTargetCreateOrgId] = useState<string>(
    teachingOrgs[0]?.id ?? activeOrgId ?? '',
  );
  const [creatingOrg, setCreatingOrg] = useState(false);

  // Join by invite code
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [joining, setJoining] = useState(false);

  // Create class form
  const [showCreate, setShowCreate] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newTerm, setNewTerm] = useState('2026.2');
  const [newComponentId, setNewComponentId] = useState('');
  const [selectedMecUni, setSelectedMecUni] = useState<CatalogUniversityItem | null>(null);
  const [selectedMecCourse, setSelectedMecCourse] = useState<CatalogCourseItem | null>(null);

  // Share official Study Unit to class
  const [unitToShareId, setUnitToShareId] = useState('');
  const [shareNote, setShareNote] = useState('');
  const [sharing, setSharing] = useState(false);

  // Add external material
  const [matTitle, setMatTitle] = useState('');
  const [matUrl, setMatUrl] = useState('');

  // Invite students by email
  const [inviteEmailsInput, setInviteEmailsInput] = useState('');
  const [invitingEmails, setInvitingEmails] = useState(false);

  useEffect(() => {
    if (teachingOrgs.length > 0 && !teachingOrgs.some((o) => o.id === targetCreateOrgId)) {
      setTargetCreateOrgId(teachingOrgs[0]!.id);
    }
  }, [teachingOrgs, targetCreateOrgId]);

  // Pre-populate e-MEC reference when the user is associated with a university
  useEffect(() => {
    if (selectedMecUni) return;
    const activeTeachingOrg = teachingOrgs.find((o) => o.id === targetCreateOrgId) ?? teachingOrgs[0];
    if (activeTeachingOrg && activeTeachingOrg.type === 'UNIVERSITY') {
      catalogApi
        .listUniversities({ q: activeTeachingOrg.name, limit: 5 })
        .then((res) => {
          if (!res.items || res.items.length === 0) return;
          const matched =
            res.items.find(
              (u) =>
                u.id === activeTeachingOrg.id ||
                u.name.toLowerCase() === activeTeachingOrg.name.toLowerCase() ||
                (u.acronym && activeTeachingOrg.name.toUpperCase().includes(u.acronym.toUpperCase())),
            ) ?? res.items[0];
          if (matched) {
            setSelectedMecUni(matched);
          }
        })
        .catch(() => {});
    }
  }, [teachingOrgs, targetCreateOrgId, selectedMecUni]);

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const selectedClassOrgRole =
    myOrgs.find((o) => o.id === selectedClass?.organizationId)?.myRole ?? null;
  const isClassTeacher =
    selectedClass?.myClassRole === 'TEACHER' ||
    selectedClassOrgRole === 'ADMIN' ||
    Boolean(user.isHubAdmin && !user.isDemo);

  const [loadError, setLoadError] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [clsList, feedList] = await Promise.all([
        classesApi.listMine(authToken),
        editorialApi.listFeed(authToken, {}),
      ]);
      setClasses(clsList);
      setFeedUnits(feedList.items);
      setSelectedClassId((prev) =>
        prev && clsList.some((c) => c.id === prev) ? prev : '',
      );
      setUnitToShareId((prev) => (prev ? prev : (feedList.items[0]?.id ?? '')));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar turmas';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  const loadClassDetails = useCallback(async () => {
    if (!selectedClass) {
      setSharedUnits([]);
      setMaterials([]);
      setMembers([]);
      return;
    }
    try {
      const [unitsRes, matsRes, membersRes] = await Promise.all([
        editorialApi.listClassUnits(authToken, selectedClass.id),
        classesApi.listMaterials(authToken, selectedClass.organizationId, selectedClass.id),
        classesApi
          .listMembers(authToken, selectedClass.organizationId, selectedClass.id)
          .catch(() => [] as ClassMemberItem[]),
      ]);
      setSharedUnits(unitsRes);
      setMaterials(matsRes);
      setMembers(membersRes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar detalhes da turma');
    }
  }, [authToken, selectedClass, toast]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    void loadClassDetails();
  }, [loadClassDetails]);

  useEffect(() => {
    if (initialInviteCode) {
      setInviteCode(initialInviteCode);
    }
  }, [initialInviteCode]);

  async function handleCreateQuickTeachingSpace() {
    setCreatingOrg(true);
    try {
      const baseSlug = `docente-${user.fullName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24)}-${Date.now().toString(36).slice(-4)}`;
      const createdOrg = await organizationsApi.create(authToken, {
        name: `Espaço Docente — ${user.fullName}`,
        slug: baseSlug,
        type: 'INDEPENDENT',
        description: 'Espaço docente independente criado para gestão de turmas e unidades de estudo.',
      });
      toast.success(`Espaço docente "${createdOrg.name}" criado! Agora você já pode criar suas turmas.`);
      if (onRefreshOrganizations) {
        await onRefreshOrganizations();
      }
      setTargetCreateOrgId(createdOrg.id);
      setShowCreate(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar espaço docente.');
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleJoinByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setJoining(true);
    try {
      const joined = await classesApi.joinByInviteCode(authToken, inviteCode.trim());
      toast.success(isPt ? 'Ingresso na turma confirmado!' : 'Joined class!');
      setInviteCode('');
      if (onRefreshOrganizations) {
        await onRefreshOrganizations();
      }
      await loadClasses();
      setSelectedClassId(joined.classId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao ingressar na turma');
    } finally {
      setJoining(false);
    }
  }

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    const orgIdToUse = targetCreateOrgId || teachingOrgs[0]?.id || activeOrgId;
    if (!orgIdToUse || !newCode.trim() || !newName.trim()) {
      toast.error('Crie ou selecione um Espaço Docente / Instituição antes de criar a turma.');
      return;
    }
    try {
      const mecRefParts = [
        selectedMecUni ? `IES e-MEC: ${selectedMecUni.name}` : null,
        selectedMecCourse ? `Curso e-MEC: ${selectedMecCourse.name}` : null,
      ].filter(Boolean);
      const created = await classesApi.createClass(authToken, orgIdToUse, {
        code: newCode.trim(),
        name: newName.trim(),
        term: newTerm.trim(),
        description: mecRefParts.length > 0 ? mecRefParts.join(' · ') : undefined,
        componentId: newComponentId || undefined,
      });
      toast.success(isPt ? 'Turma criada com sucesso!' : 'Class created!');
      setNewCode('');
      setNewName('');
      setSelectedMecUni(null);
      setSelectedMecCourse(null);
      setShowCreate(false);
      await loadClasses();
      setSelectedClassId(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar turma');
    }
  }

  async function handleShareUnit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass || !unitToShareId) return;
    setSharing(true);
    try {
      await editorialApi.shareUnitToClass(authToken, selectedClass.id, {
        unitId: unitToShareId,
        note: shareNote.trim() || undefined,
      });
      setShareNote('');
      toast.success(isPt ? 'Unidade de Estudo encaminhada para a turma!' : 'Study Unit sent to class!');
      await loadClassDetails();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar Unidade');
    } finally {
      setSharing(false);
    }
  }

  async function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass || !matTitle.trim()) return;
    try {
      await classesApi.createMaterial(authToken, selectedClass.organizationId, selectedClass.id, {
        title: matTitle.trim(),
        materialType: 'LINK',
        url: matUrl.trim() || undefined,
      });
      setMatTitle('');
      setMatUrl('');
      toast.success(isPt ? 'Material externo adicionado.' : 'External material added.');
      await loadClassDetails();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao adicionar material');
    }
  }

  async function handleInviteStudents(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedClass) return;
    const emails = inviteEmailsInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (emails.length === 0) return;
    setInvitingEmails(true);
    try {
      const res = await classesApi.inviteStudents(
        authToken,
        selectedClass.organizationId,
        selectedClass.id,
        emails,
      );
      toast.success(`Convite enviado para ${res.invitedCount} e-mail(s)!`);
      setInviteEmailsInput('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar convites por e-mail.');
    } finally {
      setInvitingEmails(false);
    }
  }

  function handleCopyInviteLink(code: string) {
    const link = `${window.location.origin}/turmas/entrar?codigo=${encodeURIComponent(code)}`;
    void navigator.clipboard.writeText(link);
    toast.success(isPt ? `Link de convite copiado: ${link}` : 'Invite link copied.');
  }

  // Dedicated full-width Class Detail page when a class is selected
  if (selectedClass) {
    const heroCoverUrl = resolveUniqueCoverUrl(
      selectedClass.id,
      selectedClass.componentName || selectedClass.name,
      null,
    );

    return (
      <div className="em-stack-lg">
        <div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setSelectedClassId('')}
          >
            <ArrowLeft size={14} />
            {isPt ? 'Voltar para Minhas Turmas' : 'Back to My Classes'}
          </Button>
        </div>

        <Card padding="none" style={{ overflow: 'hidden' }}>
          <div
            style={{
              position: 'relative',
              height: '200px',
              background: 'linear-gradient(135deg, #0B2E59 0%, #1E3A5F 100%)',
              overflow: 'hidden',
            }}
          >
            <img
              src={heroCoverUrl}
              alt={normalizeEditorialTitle(selectedClass.name)}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(11,46,89,0.28) 0%, rgba(11,46,89,0.78) 100%)',
              }}
            />
            <div
              style={{
                position: 'absolute',
                left: '1.5rem',
                right: '1.5rem',
                bottom: '1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-end',
                flexWrap: 'wrap',
                gap: '0.85rem',
              }}
            >
              <div>
                <div style={{ display: 'flex', gap: '0.45rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
                  <Badge tone="green">
                    <GraduationCap size={12} style={{ marginRight: '0.25rem' }} />
                    {selectedClass.code} · {selectedClass.term}
                  </Badge>
                  {selectedClass.myClassRole && (
                    <Badge tone="neutral">
                      {selectedClass.myClassRole === 'TEACHER' ? 'Docente' : 'Estudante'}
                    </Badge>
                  )}
                  {selectedClass.componentName && (
                    <Badge tone="accent">PPC: {selectedClass.componentName}</Badge>
                  )}
                </div>
                <h1
                  style={{
                    margin: 0,
                    fontFamily: 'var(--em-font-display)',
                    fontSize: 'clamp(1.35rem, 2.6vw, 1.85rem)',
                    lineHeight: 1.2,
                    color: '#FFFFFF',
                  }}
                >
                  {normalizeEditorialTitle(selectedClass.name)}
                </h1>
                {selectedClass.description && (
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: 'rgba(255,255,255,0.88)' }}>
                    {selectedClass.description}
                  </p>
                )}
              </div>

              {selectedClass.inviteCode && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleCopyInviteLink(selectedClass.inviteCode!)}
                >
                  <Copy size={13} />
                  Código: {selectedClass.inviteCode}
                </Button>
              )}
            </div>
          </div>
        </Card>

        {/* Docente: Forward Official Study Unit from Feed */}
        {isClassTeacher && (
          <Card padding="md">
            <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Share2 size={15} />
              {isPt
                ? 'Encaminhar Unidade de Estudo do Feed Oficial'
                : 'Send Official Study Unit to Class'}
            </h3>
            <form onSubmit={(e) => void handleShareUnit(e)} className="em-stack-xs">
              <select
                className="em-input"
                value={unitToShareId}
                onChange={(e) => setUnitToShareId(e.target.value)}
              >
                {feedUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    [{u.code}] {normalizeEditorialTitle(u.title)} (MRAC {u.mracScore.toFixed(2)})
                  </option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  className="em-input"
                  style={{ flex: 1, minWidth: '200px' }}
                  placeholder={isPt ? 'Orientação pedagógica para a turma (opcional)' : 'Teacher note (optional)'}
                  value={shareNote}
                  onChange={(e) => setShareNote(e.target.value)}
                />
                <Button type="submit" size="sm" variant="primary" disabled={sharing}>
                  <Send size={13} />
                  {isPt ? 'Enviar para Turma' : 'Send to Class'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {/* Forwarded Study Units (with Debate access) */}
        <Card padding="md">
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <BookOpen size={16} />
            {isPt ? 'Unidades de Estudo da Turma' : 'Class Study Units'} ({sharedUnits.length})
          </h3>
          {sharedUnits.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>
              {isPt ? 'Nenhuma Unidade encaminhada ainda.' : 'No Study Units forwarded yet.'}
            </p>
          ) : (
            <div className="em-stack-sm">
              {sharedUnits.map((su) => (
                <div
                  key={su.id}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--em-border-hairline)',
                    background: 'var(--em-bg-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                      <Badge tone="green" mono>
                        {su.unit.code}
                      </Badge>
                      <Badge tone="accent">{su.unit.areaName}</Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onOpenUnit(su.unit.code, selectedClass.id)}
                    >
                      <MessageSquare size={13} />
                      {isPt ? 'Ler & Debater' : 'Read & Debate'} ({su.unit.commentCount})
                    </Button>
                  </div>
                  <h4
                    className="em-clamp-2"
                    title={normalizeEditorialTitle(su.unit.title)}
                    style={{ margin: '0.5rem 0 0.25rem', fontSize: '1.05rem' }}
                  >
                    {normalizeEditorialTitle(su.unit.title)}
                  </h4>
                  <p
                    className="em-clamp-3"
                    style={{ margin: '0 0 0.4rem', fontSize: '0.88rem', color: 'var(--em-text-secondary)' }}
                  >
                    {su.unit.summary}
                  </p>
                  {su.note && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--em-accent-text)', fontWeight: 500 }}>
                      Orientação docente ({su.sharedByName}): {su.note}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Membros da Turma & Convite por E-mail */}
        <Card padding="md">
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Users size={16} />
            {isPt ? 'Membros da Turma' : 'Class Members'} ({members.length})
          </h3>
          {isClassTeacher && (
            <form
              onSubmit={(e) => void handleInviteStudents(e)}
              style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}
            >
              <input
                className="em-input"
                style={{ flex: 1, minWidth: '220px' }}
                placeholder="Convidar alunos por e-mail (separados por vírgula)"
                value={inviteEmailsInput}
                onChange={(e) => setInviteEmailsInput(e.target.value)}
              />
              <Button type="submit" size="sm" variant="secondary" disabled={invitingEmails}>
                <Mail size={13} />
                {invitingEmails ? 'Enviando...' : 'Enviar Convite por E-mail'}
              </Button>
            </form>
          )}
          {members.length === 0 ? (
            <p className="em-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
              Nenhum membro listado ainda.
            </p>
          ) : (
            <div className="em-stack-xs">
              {members.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.5rem 0.7rem',
                    borderRadius: '6px',
                    border: '1px solid var(--em-border-hairline)',
                    fontSize: '0.85rem',
                  }}
                >
                  <div>
                    <strong>{m.fullName}</strong>{' '}
                    <span className="em-muted">({m.email})</span>
                  </div>
                  <Badge tone={m.role === 'TEACHER' ? 'accent' : 'neutral'}>
                    {m.role === 'TEACHER' ? 'Docente' : 'Estudante'}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* External Materials */}
        <Card padding="md">
          <h3 style={{ margin: '0 0 0.65rem', fontSize: '1rem' }}>
            {isPt ? 'Materiais Complementares Externos' : 'External Materials'} ({materials.length})
          </h3>
          {isClassTeacher && (
            <form
              onSubmit={(e) => void handleAddMaterial(e)}
              style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}
            >
              <input
                className="em-input"
                style={{ flex: 1, minWidth: '180px' }}
                placeholder="Título do material"
                value={matTitle}
                onChange={(e) => setMatTitle(e.target.value)}
                required
              />
              <input
                className="em-input"
                style={{ flex: 1, minWidth: '180px' }}
                type="url"
                placeholder="https://..."
                value={matUrl}
                onChange={(e) => setMatUrl(e.target.value)}
              />
              <Button type="submit" size="sm" variant="secondary">
                <Plus size={13} />
                Adicionar
              </Button>
            </form>
          )}
          <div className="em-stack-xs">
            {materials.map((m) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--em-border-hairline)',
                  fontSize: '0.88rem',
                }}
              >
                <span>{m.title}</span>
                {m.url && (
                  <a href={m.url} target="_blank" rel="noopener noreferrer">
                    Abrir ↗
                  </a>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="em-stack-lg">
      <InfoNoticeBanner noticeId="emec-alignment-pedagogical-autonomy" />
      <PageHeader
        eyebrow={isPt ? 'ENSINO & DEBATES EM TURMA' : 'TEACHING & CLASS DEBATES'}
        title={isPt ? 'Minhas Turmas' : 'My Classes'}
        description={
          isPt
            ? 'Docentes criam turmas, vinculam ementas/PPC e encaminham Unidades de Estudo oficiais. Estudantes ingressam por código/link e debatem diretamente na página de cada Unidade.'
            : 'Faculty create classes and forward official Study Units; students join via invite code and debate on each Study Unit page.'
        }
        actions={
          canCreateClass ? (
            <Button size="sm" variant="primary" onClick={() => setShowCreate((v) => !v)}>
              <Plus size={14} />
              {isPt ? 'Nova Turma' : 'New Class'}
            </Button>
          ) : undefined
        }
      />

      {/* Aviso acionável para Docente/Admin sem vínculo institucional ainda */}
      {canCreateClass && teachingOrgs.length === 0 && (
        <Card
          padding="md"
          style={{
            border: '1px solid #203D35',
            background: 'rgba(32, 61, 53, 0.06)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
            <div>
              <strong style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.95rem' }}>
                <Building2 size={16} />
                {user.perspective === 'ADMIN'
                  ? 'Vincule sua Universidade para gerenciar turmas e matriz curricular'
                  : 'Ative seu Espaço Docente ou vincule-se a uma Universidade para criar turmas'}
              </strong>
              <p className="em-muted" style={{ margin: '0.25rem 0 0', fontSize: '0.84rem' }}>
                {user.perspective === 'ADMIN'
                  ? 'Como Administrador de Universidade, você gerencia cursos, turmas e PPCs institucionais. Vincule-se ou reivindique sua instituição oficial e-MEC.'
                  : 'Toda turma pertence a uma instituição ou espaço docente independente. Crie um espaço agora em 1 clique ou solicite vínculo à sua universidade.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {user.perspective === 'ADMIN' ? (
                onOpenOrganizations && (
                  <Button size="sm" variant="primary" onClick={onOpenOrganizations}>
                    <Building2 size={14} /> Gerenciar Minha Universidade
                  </Button>
                )
              ) : (
                <>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={creatingOrg}
                    onClick={() => void handleCreateQuickTeachingSpace()}
                  >
                    <Plus size={14} />
                    {creatingOrg ? 'Criando...' : 'Criar Espaço Docente Agora'}
                  </Button>
                  {onOpenOrganizations && (
                    <Button size="sm" variant="secondary" onClick={onOpenOrganizations}>
                      <Building2 size={14} /> Solicitar Vínculo a Universidade
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </Card>
      )}

      {/* Create Class Form (Docente / Admin) */}
      {showCreate && canCreateClass && teachingOrgs.length > 0 && (
        <Card padding="md">
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>
            {isPt ? 'Criar Nova Turma' : 'Create New Class'}
          </h3>
          <form onSubmit={(e) => void handleCreateClass(e)} className="em-stack-sm">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
              {teachingOrgs.length > 1 && (
                <select
                  className="em-input"
                  value={targetCreateOrgId}
                  onChange={(e) => setTargetCreateOrgId(e.target.value)}
                >
                  {teachingOrgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.myRole})
                    </option>
                  ))}
                </select>
              )}
              <input
                className="em-input"
                placeholder="Código (ex.: DIR301-A)"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                required
              />
              <input
                className="em-input"
                placeholder="Nome da Turma"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <input
                className="em-input"
                placeholder="Período (ex.: 2026.2)"
                value={newTerm}
                onChange={(e) => setNewTerm(e.target.value)}
                required
              />
              <select
                className="em-input"
                value={newComponentId}
                onChange={(e) => setNewComponentId(e.target.value)}
              >
                <option value="">{isPt ? 'Vincular Ementa/PPC (opcional)' : 'Link PPC component'}</option>
                {components.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <MecInstitutionCourseSelector
              locale={locale}
              label={
                isPt
                  ? 'Referência Oficial e-MEC (Instituição e Curso — opcional)'
                  : 'Official e-MEC Reference (Institution & Course — optional)'
              }
              selectedUniversity={selectedMecUni}
              selectedCourse={selectedMecCourse}
              onSelectUniversity={setSelectedMecUni}
              onSelectCourse={(course) => {
                setSelectedMecCourse(course);
                if (course && !newName.trim()) {
                  setNewName(course.name);
                }
              }}
            />
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Button type="submit" size="sm" variant="primary">
                {isPt ? 'Criar Turma' : 'Create Class'}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowCreate(false)}>
                {isPt ? 'Cancelar' : 'Cancel'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Join by Invite Code / Link */}
      <Card padding="md">
        <form
          onSubmit={(e) => void handleJoinByCode(e)}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}
        >
          <Link2 size={16} color="var(--em-text-muted)" />
          <strong style={{ fontSize: '0.9rem' }}>
            {isPt ? 'Ingressar em turma por código de convite:' : 'Join class via invite code:'}
          </strong>
          <input
            className="em-input"
            style={{ minWidth: '200px', flex: 1 }}
            placeholder={isPt ? 'Cole o código da turma (ex.: EM-A1B2C3D4)' : 'Paste class invite code'}
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
          />
          <Button type="submit" size="sm" variant="secondary" disabled={joining}>
            {joining ? (isPt ? 'Entrando...' : 'Joining...') : isPt ? 'Entrar na Turma' : 'Join Class'}
          </Button>
        </form>
      </Card>

      {loading ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-muted)' }}>Carregando turmas...</p>
        </Card>
      ) : loadError ? (
        <Card padding="lg">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', alignItems: 'flex-start' }}>
            <strong style={{ color: 'var(--em-danger, #b42318)' }}>
              {isPt ? 'Erro ao carregar suas turmas' : 'Failed to load your classes'}
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--em-text-muted)' }}>{loadError}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadClasses()}>
              {isPt ? 'Tentar novamente' : 'Retry'}
            </Button>
          </div>
        </Card>
      ) : classes.length === 0 ? (
        <Card padding="lg">
          <p style={{ margin: 0, color: 'var(--em-text-secondary)' }}>
            {canCreateClass
              ? isPt
                ? 'Você ainda não possui turmas criadas. Clique em "Nova Turma" acima para criar sua primeira turma ou ingresse em uma turma existente por código.'
                : 'No classes yet. Click "New Class" above to create one.'
              : isPt
                ? 'Você ainda não participa de nenhuma turma. Cole acima o código de convite enviado pelo seu docente.'
                : 'You are not in any class yet. Paste the invite code provided by your instructor.'}
          </p>
        </Card>
      ) : (
        <div className="em-draft-square-grid">
          {(() => {
            const usedClassCoverUrls = new Set<string>();
            return classes.map((cls) => {
            const coverUrl = resolveUniqueCoverUrl(
              cls.id,
              cls.componentName || cls.name,
              null,
              usedClassCoverUrls,
            );
            const cleanName = normalizeEditorialTitle(cls.name);
            return (
              <article
                key={cls.id}
                className="em-draft-square-card"
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedClassId(cls.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedClassId(cls.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <div
                  style={{
                    position: 'relative',
                    height: '52%',
                    minHeight: '148px',
                    background: 'linear-gradient(135deg, #0B2E59 0%, #1E3A5F 100%)',
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={coverUrl}
                    alt={cleanName}
                    loading="lazy"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'linear-gradient(180deg, rgba(11,46,89,0.52) 0%, rgba(11,46,89,0.06) 55%, rgba(11,46,89,0.35) 100%)',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      top: '0.65rem',
                      left: '0.7rem',
                      right: '0.7rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <span
                      style={{
                        background: 'rgba(11, 46, 89, 0.88)',
                        color: '#FAF9F6',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.52rem',
                        borderRadius: '4px',
                        fontFamily: 'var(--font-mono, ui-monospace, monospace)',
                      }}
                    >
                      {cls.code}
                    </span>
                    <span
                      style={{
                        background: '#B95F42',
                        color: '#FFFFFF',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.48rem',
                        borderRadius: '4px',
                      }}
                    >
                      {cls.term}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    flex: 1,
                    padding: '0.9rem 1rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.45rem',
                    minHeight: 0,
                  }}
                >
                  <div style={{ minHeight: 0 }}>
                    <h3
                      className="em-clamp-2"
                      title={cleanName}
                      style={{
                        margin: '0 0 0.35rem',
                        fontSize: '1rem',
                        lineHeight: 1.32,
                        fontWeight: 700,
                        color: 'var(--em-text-primary)',
                        fontFamily: 'var(--em-font-display)',
                      }}
                    >
                      {cleanName}
                    </h3>
                    <p
                      className="em-clamp-2"
                      style={{
                        margin: 0,
                        fontSize: '0.8rem',
                        lineHeight: 1.45,
                        color: 'var(--em-text-secondary)',
                      }}
                    >
                      {cls.componentName ?? (isPt ? 'Turma acadêmica ativa' : 'Active academic class')}
                    </p>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.4rem',
                      fontSize: '0.75rem',
                      color: 'var(--em-text-muted)',
                      paddingTop: '0.45rem',
                      borderTop: '1px solid var(--em-border-hairline)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Users size={12} />
                      {cls.memberCount} {isPt ? 'membros' : 'members'}
                    </span>
                    {cls.myClassRole && (
                      <span style={{ fontWeight: 600, color: '#0B2E59' }}>
                        {cls.myClassRole === 'TEACHER' ? 'Docente' : 'Estudante'}
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          });
          })()}
        </div>
      )}
    </div>
  );
}
