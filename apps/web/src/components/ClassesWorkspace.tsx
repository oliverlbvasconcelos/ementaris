import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpenCheck, ClipboardList, ExternalLink, GraduationCap, KeyRound, Plus } from 'lucide-react';
import type {
  ActivityType,
  CourseClassItem,
  CurriculumComponentItem,
  LearningActivityItem,
  Locale,
  MaterialType,
  TeachingMaterialItem,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { classesApi } from '../services/api';
import { sanitizeHttpUrl } from '../utils/url';
import { PageHeader } from './ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from './ui/StateViews';
import { useToast } from './ui/ToastProvider';

interface ClassesWorkspaceProps {
  locale: Locale;
  authToken: string;
  activeOrgId: string;
  canCreateClass: boolean;
  components: CurriculumComponentItem[];
}

export function ClassesWorkspace({
  locale,
  authToken,
  activeOrgId,
  canCreateClass,
  components,
}: ClassesWorkspaceProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const [classes, setClasses] = useState<CourseClassItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [materials, setMaterials] = useState<TeachingMaterialItem[]>([]);
  const [activities, setActivities] = useState<LearningActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [term, setTerm] = useState('2026.2');
  const [compId, setCompId] = useState('');
  const [inviteInput, setInviteInput] = useState('');

  const [matTitle, setMatTitle] = useState('');
  const [matType, setMatType] = useState<MaterialType>('READING');
  const [matUrl, setMatUrl] = useState('');
  const [matContent, setMatContent] = useState('');

  const [actTitle, setActTitle] = useState('');
  const [actType, setActType] = useState<ActivityType>('EXERCISE');
  const [actInstructions, setActInstructions] = useState('');

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;
  const canManageSelected = canCreateClass || selectedClass?.myClassRole === 'TEACHER';

  const loadClasses = useCallback(async () => {
    if (!activeOrgId) {
      setClasses([]);
      setSelectedClassId('');
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const list = await classesApi.listClasses(authToken, activeOrgId);
      setClasses(list);
      if (list.length === 0) {
        setSelectedClassId('');
      } else if (!list.some((c) => c.id === selectedClassId)) {
        setSelectedClassId(list[0]!.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load classes');
    } finally {
      setLoading(false);
    }
  }, [authToken, activeOrgId, selectedClassId]);

  const loadClassDetails = useCallback(async () => {
    if (!activeOrgId || !selectedClassId) {
      setMaterials([]);
      setActivities([]);
      return;
    }
    try {
      const [mats, acts] = await Promise.all([
        classesApi.listMaterials(authToken, activeOrgId, selectedClassId),
        classesApi.listActivities(authToken, activeOrgId, selectedClassId),
      ]);
      setMaterials(mats);
      setActivities(acts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load class content');
    }
  }, [authToken, activeOrgId, selectedClassId, toast]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  useEffect(() => {
    void loadClassDetails();
  }, [loadClassDetails]);

  async function handleCreateClass(e: FormEvent) {
    e.preventDefault();
    if (!activeOrgId) return;
    setBusy(true);
    try {
      const created = await classesApi.createClass(authToken, activeOrgId, {
        code: code.trim(),
        name: name.trim(),
        term: term.trim(),
        componentId: compId || undefined,
      });
      setCode('');
      setName('');
      setSelectedClassId(created.id);
      toast.success(
        isPt
          ? `Turma criada. Código de ingresso: ${created.inviteCode}`
          : `Class created. Invite code: ${created.inviteCode}`,
      );
      await loadClasses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinByInvite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await classesApi.joinByInviteCode(authToken, inviteInput.trim());
      setInviteInput('');
      setSelectedClassId(res.classId);
      toast.success(isPt ? 'Ingresso na turma confirmado.' : 'Joined class as student.');
      await loadClasses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateMaterial(e: FormEvent) {
    e.preventDefault();
    if (!activeOrgId || !selectedClassId) return;
    setBusy(true);
    try {
      await classesApi.createMaterial(authToken, activeOrgId, selectedClassId, {
        title: matTitle.trim(),
        materialType: matType,
        url: matUrl.trim() || undefined,
        content: matContent.trim() || undefined,
      });
      setMatTitle('');
      setMatUrl('');
      setMatContent('');
      toast.success(isPt ? 'Material disponibilizado.' : 'Material published.');
      await loadClassDetails();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateActivity(e: FormEvent) {
    e.preventDefault();
    if (!activeOrgId || !selectedClassId) return;
    setBusy(true);
    try {
      await classesApi.createActivity(authToken, activeOrgId, selectedClassId, {
        title: actTitle.trim(),
        activityType: actType,
        instructions: actInstructions.trim(),
      });
      setActTitle('');
      setActInstructions('');
      toast.success(isPt ? 'Atividade disponibilizada.' : 'Activity published.');
      await loadClassDetails();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Turmas & Materiais Didáticos' : 'Classes & Teaching Materials'}
        description={
          isPt
            ? 'Disponibilização e consulta de materiais didáticos e atividades orientadoras (sem entrega de tarefas ou gestão de notas).'
            : 'Publish and consult teaching materials and study activities (no submissions or grading).'
        }
        meta={
          <Badge tone="green" mono>
            {classes.length} {isPt ? 'turma(s)' : 'class(es)'}
          </Badge>
        }
      />

      {error && (
        <ErrorState
          title={isPt ? 'Erro ao carregar turmas' : 'Failed to load classes'}
          message={error}
          onRetry={() => void loadClasses()}
        />
      )}

      <div className={canCreateClass ? 'em-grid-2' : ''}>
        {canCreateClass && (
          <Card padding="lg">
            <div className="em-section-head">
              <h2 className="em-section-heading">
                <GraduationCap size={17} />
                {isPt ? 'Criar turma docente' : 'Create course class'}
              </h2>
            </div>
            <form onSubmit={(e) => void handleCreateClass(e)} className="em-form">
              <div className="em-form-row-2">
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Código' : 'Code'}</span>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="TURMA-01"
                    className="em-mono"
                    required
                  />
                </label>
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Período' : 'Term'}</span>
                  <input
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="2026.2"
                    className="em-mono"
                    required
                  />
                </label>
              </div>
              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Nome da turma' : 'Class name'}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label className="em-field">
                <span className="em-field-label">
                  {isPt ? 'Componente curricular (opcional)' : 'Curriculum component (optional)'}
                </span>
                <select value={compId} onChange={(e) => setCompId(e.target.value)}>
                  <option value="">{isPt ? '— Nenhum —' : '— None —'}</option>
                  {components.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                <Plus size={14} />
                {isPt ? 'Criar turma' : 'Create class'}
              </Button>
            </form>
          </Card>
        )}

        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <KeyRound size={17} />
              {isPt ? 'Ingressar em turma por código' : 'Join class by invite code'}
            </h2>
          </div>
          <form onSubmit={(e) => void handleJoinByInvite(e)} style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              className="em-input em-mono"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="EM-XXXXXX"
              required
              aria-label={isPt ? 'Código de ingresso da turma' : 'Class invite code'}
            />
            <Button type="submit" variant="secondary" size="sm" disabled={busy}>
              {isPt ? 'Ingressar' : 'Join'}
            </Button>
          </form>
          <p className="em-list-meta" style={{ marginTop: '0.65rem' }}>
            {isPt
              ? 'O código é fornecido pelo docente responsável e funciona apenas dentro da mesma organização.'
              : 'Provided by the course instructor and valid only within the same organization.'}
          </p>
        </Card>
      </div>

      {loading ? (
        <LoadingState rows={2} />
      ) : classes.length === 0 ? (
        <EmptyState
          icon={<GraduationCap size={20} />}
          title={isPt ? 'Nenhuma turma disponível' : 'No classes available'}
          description={
            canCreateClass
              ? isPt
                ? 'Crie uma turma acima para começar a compartilhar materiais e atividades.'
                : 'Create a class above to start sharing materials and activities.'
              : isPt
                ? 'Ingresse em uma turma utilizando o código fornecido pelo seu docente.'
                : 'Join a class using the invite code provided by your instructor.'
          }
        />
      ) : (
        <>
          <Card padding="md">
            <label className="em-field">
              <span className="em-field-label">{isPt ? 'Turma selecionada' : 'Selected class'}</span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} ({c.term}) — {c.name}
                    {c.inviteCode ? ` [${isPt ? 'Convite' : 'Invite'}: ${c.inviteCode}]` : ''}
                  </option>
                ))}
              </select>
            </label>
          </Card>

          {selectedClass && (
            <div className="em-grid-2">
              <Card padding="lg">
                <div className="em-section-head">
                  <h2 className="em-section-heading">
                    <BookOpenCheck size={17} />
                    {isPt ? 'Materiais Didáticos' : 'Teaching Materials'}
                  </h2>
                  <Badge mono>{materials.length}</Badge>
                </div>

                {canManageSelected && (
                  <form
                    onSubmit={(e) => void handleCreateMaterial(e)}
                    className="em-form"
                    style={{
                      paddingBottom: '1rem',
                      marginBottom: '1rem',
                      borderBottom: '1px solid var(--em-border-hairline)',
                    }}
                  >
                    <div className="em-form-row-2">
                      <label className="em-field">
                        <span className="em-field-label">{isPt ? 'Título' : 'Title'}</span>
                        <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} required />
                      </label>
                      <label className="em-field">
                        <span className="em-field-label">{isPt ? 'Tipo' : 'Type'}</span>
                        <select
                          value={matType}
                          onChange={(e) => setMatType(e.target.value as MaterialType)}
                        >
                          <option value="READING">READING</option>
                          <option value="SLIDES">SLIDES</option>
                          <option value="VIDEO">VIDEO</option>
                          <option value="LINK">LINK</option>
                          <option value="REPOSITORY">REPOSITORY</option>
                          <option value="GUIDE">GUIDE</option>
                        </select>
                      </label>
                    </div>
                    <label className="em-field">
                      <span className="em-field-label">URL ({isPt ? 'opcional' : 'optional'})</span>
                      <input
                        type="url"
                        value={matUrl}
                        onChange={(e) => setMatUrl(e.target.value)}
                        placeholder="https://..."
                      />
                    </label>
                    <label className="em-field">
                      <span className="em-field-label">{isPt ? 'Roteiro / Resumo' : 'Summary'}</span>
                      <textarea rows={2} value={matContent} onChange={(e) => setMatContent(e.target.value)} />
                    </label>
                    <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                      <Plus size={14} />
                      {isPt ? 'Disponibilizar material' : 'Publish material'}
                    </Button>
                  </form>
                )}

                {materials.length === 0 ? (
                  <p className="em-list-meta">
                    {isPt ? 'Nenhum material disponível nesta turma.' : 'No materials published yet.'}
                  </p>
                ) : (
                  <div className="em-stack-sm">
                    {materials.map((m) => {
                      const safeUrl = sanitizeHttpUrl(m.url);
                      return (
                        <article key={m.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.35rem' }}>
                          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                            <h3 className="em-list-title">{m.title}</h3>
                            <Badge mono>{m.materialType}</Badge>
                          </div>
                          {m.content && <p className="em-list-body">{m.content}</p>}
                          {safeUrl && (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                fontSize: '0.8rem',
                                color: 'var(--em-accent-text)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                wordBreak: 'break-all',
                              }}
                            >
                              {safeUrl}
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card padding="lg">
                <div className="em-section-head">
                  <h2 className="em-section-heading">
                    <ClipboardList size={17} />
                    {isPt ? 'Atividades Orientadoras' : 'Learning Activities'}
                  </h2>
                  <Badge mono>{activities.length}</Badge>
                </div>

                {canManageSelected && (
                  <form
                    onSubmit={(e) => void handleCreateActivity(e)}
                    className="em-form"
                    style={{
                      paddingBottom: '1rem',
                      marginBottom: '1rem',
                      borderBottom: '1px solid var(--em-border-hairline)',
                    }}
                  >
                    <div className="em-form-row-2">
                      <label className="em-field">
                        <span className="em-field-label">{isPt ? 'Título' : 'Title'}</span>
                        <input value={actTitle} onChange={(e) => setActTitle(e.target.value)} required />
                      </label>
                      <label className="em-field">
                        <span className="em-field-label">{isPt ? 'Tipo' : 'Type'}</span>
                        <select
                          value={actType}
                          onChange={(e) => setActType(e.target.value as ActivityType)}
                        >
                          <option value="EXERCISE">EXERCISE</option>
                          <option value="SEMINAR">SEMINAR</option>
                          <option value="PROJECT_GUIDE">PROJECT_GUIDE</option>
                          <option value="READING_GUIDE">READING_GUIDE</option>
                          <option value="DISCUSSION">DISCUSSION</option>
                        </select>
                      </label>
                    </div>
                    <label className="em-field">
                      <span className="em-field-label">{isPt ? 'Instruções' : 'Instructions'}</span>
                      <textarea
                        rows={2}
                        value={actInstructions}
                        onChange={(e) => setActInstructions(e.target.value)}
                        required
                      />
                    </label>
                    <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                      <Plus size={14} />
                      {isPt ? 'Disponibilizar atividade' : 'Publish activity'}
                    </Button>
                  </form>
                )}

                {activities.length === 0 ? (
                  <p className="em-list-meta">
                    {isPt ? 'Nenhuma atividade disponível nesta turma.' : 'No activities published yet.'}
                  </p>
                ) : (
                  <div className="em-stack-sm">
                    {activities.map((a) => (
                      <article key={a.id} className="em-list-row" style={{ flexDirection: 'column', gap: '0.35rem' }}>
                        <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <h3 className="em-list-title">{a.title}</h3>
                          <Badge mono>{a.activityType}</Badge>
                        </div>
                        <p className="em-list-body">{a.instructions}</p>
                      </article>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
