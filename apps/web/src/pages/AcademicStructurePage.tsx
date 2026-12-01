import { useState, type FormEvent } from 'react';
import { BookOpen, FileClock, Layers, Link2, Plus } from 'lucide-react';
import type {
  AcademicProgramItem,
  AuditLogItem,
  CurriculumComponentItem,
  CurriculumStatus,
  CurriculumVersionItem,
  Locale,
  OrganizationSummary,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { academicApi } from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/StateViews';
import { useToast } from '../components/ui/ToastProvider';

interface AcademicStructurePageProps {
  locale: Locale;
  authToken: string;
  activeOrg: OrganizationSummary;
  programs: AcademicProgramItem[];
  activeProgramId: string;
  onSelectProgram: (id: string) => void;
  curricula: CurriculumVersionItem[];
  activeCurriculumId: string;
  onSelectCurriculum: (id: string) => void;
  components: CurriculumComponentItem[];
  auditLogs: AuditLogItem[];
  onRefreshOrgDetails: () => Promise<void>;
  onRefreshCurricula: () => Promise<void>;
  onRefreshComponents: () => Promise<void>;
}

export function AcademicStructurePage({
  locale,
  authToken,
  activeOrg,
  programs,
  activeProgramId,
  onSelectProgram,
  curricula,
  activeCurriculumId,
  onSelectCurriculum,
  components,
  auditLogs,
  onRefreshOrgDetails,
  onRefreshCurricula,
  onRefreshComponents,
}: AcademicStructurePageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const isAdmin = activeOrg.myRole === 'ADMIN';
  const canEdit = activeOrg.myRole === 'ADMIN' || activeOrg.myRole === 'FACULTY';

  const [progCode, setProgCode] = useState('');
  const [progName, setProgName] = useState('');
  const [progLevel, setProgLevel] = useState('Bacharelado');

  const [cvCode, setCvCode] = useState('2026.1');
  const [cvTitle, setCvTitle] = useState('');
  const [cvYear, setCvYear] = useState(2026);

  const [compCode, setCompCode] = useState('');
  const [compName, setCompName] = useState('');
  const [compSem, setCompSem] = useState(1);
  const [compHours, setCompHours] = useState(60);
  const [compSyllabus, setCompSyllabus] = useState('');

  const [prereqTargetId, setPrereqTargetId] = useState('');
  const [prereqSourceId, setPrereqSourceId] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleCreateProgram(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await academicApi.createProgram(authToken, activeOrg.id, {
        code: progCode.trim(),
        name: progName.trim(),
        degreeLevel: progLevel.trim(),
      });
      setProgCode('');
      setProgName('');
      onSelectProgram(created.id);
      await onRefreshOrgDetails();
      toast.success(isPt ? 'Curso criado.' : 'Academic program created.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCurriculum(e: FormEvent) {
    e.preventDefault();
    if (!activeProgramId) return;
    setBusy(true);
    try {
      const created = await academicApi.createCurriculum(
        authToken,
        activeOrg.id,
        activeProgramId,
        {
          versionCode: cvCode.trim(),
          title: cvTitle.trim(),
          effectiveYear: Number(cvYear),
        },
      );
      setCvTitle('');
      onSelectCurriculum(created.id);
      await onRefreshCurricula();
      toast.success(isPt ? 'Versão de PPC criada.' : 'Curriculum version created.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCurriculumStatus(curriculumId: string, status: CurriculumStatus) {
    setBusy(true);
    try {
      await academicApi.updateCurriculumStatus(authToken, activeOrg.id, curriculumId, status);
      await onRefreshCurricula();
      toast.success(isPt ? `Status do PPC atualizado para ${status}.` : `PPC status updated to ${status}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateComponent(e: FormEvent) {
    e.preventDefault();
    if (!activeCurriculumId) return;
    setBusy(true);
    try {
      await academicApi.createComponent(authToken, activeOrg.id, activeCurriculumId, {
        code: compCode.trim(),
        name: compName.trim(),
        semester: Number(compSem),
        workloadHours: Number(compHours),
        credits: Math.max(1, Math.round(Number(compHours) / 15)),
        syllabus: compSyllabus.trim(),
      });
      setCompCode('');
      setCompName('');
      setCompSyllabus('');
      await onRefreshComponents();
      toast.success(isPt ? 'Componente curricular adicionado.' : 'Component added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPrerequisite(e: FormEvent) {
    e.preventDefault();
    if (!prereqTargetId || !prereqSourceId) return;
    setBusy(true);
    try {
      await academicApi.addPrerequisite(authToken, activeOrg.id, prereqTargetId, prereqSourceId);
      setPrereqTargetId('');
      setPrereqSourceId('');
      await onRefreshComponents();
      toast.success(isPt ? 'Pré-requisito vinculado.' : 'Prerequisite linked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Estrutura Acadêmica' : 'Academic Structure'}
        description={
          isPt
            ? `Cursos, versões de Projeto Pedagógico (PPC), componentes curriculares e pré-requisitos de ${activeOrg.name}.`
            : `Programs, curriculum versions (PPCs), components, and prerequisites for ${activeOrg.name}.`
        }
        meta={
          <Badge tone={canEdit ? 'accent' : 'neutral'} mono>
            {canEdit ? (isPt ? 'EDIÇÃO HABILITADA' : 'EDITABLE') : isPt ? 'SOMENTE LEITURA' : 'READ-ONLY'}
          </Badge>
        }
      />

      <div className="em-grid-2">
        {/* Academic Programs */}
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <BookOpen size={17} />
              {isPt ? 'Cursos' : 'Academic Programs'}
            </h2>
            <Badge mono>{programs.length}</Badge>
          </div>

          {programs.length === 0 ? (
            <EmptyState
              title={isPt ? 'Nenhum curso cadastrado' : 'No programs yet'}
              description={
                canEdit
                  ? isPt
                    ? 'Cadastre o primeiro curso abaixo para estruturar versões de PPC.'
                    : 'Create the first program below to structure PPC versions.'
                  : isPt
                    ? 'Nenhum curso disponível nesta organização.'
                    : 'No programs available in this organization.'
              }
            />
          ) : (
            <div className="em-stack-xs" style={{ marginBottom: canEdit ? '1.1rem' : 0 }}>
              {programs.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`em-list-row em-list-row--interactive ${
                    activeProgramId === p.id ? 'em-list-row--selected' : ''
                  }`}
                  onClick={() => onSelectProgram(p.id)}
                >
                  <div>
                    <p className="em-list-title">
                      <span className="em-mono">{p.code}</span> — {p.name}
                    </p>
                    <p className="em-list-meta">{p.degreeLevel}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {canEdit && (
            <form
              onSubmit={(e) => void handleCreateProgram(e)}
              className="em-form"
              style={{
                paddingTop: '1rem',
                borderTop: '1px solid var(--em-border-hairline)',
              }}
            >
              <div className="em-form-row-2">
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Código' : 'Code'}</span>
                  <input
                    type="text"
                    required
                    placeholder="CC-01"
                    className="em-mono"
                    value={progCode}
                    onChange={(e) => setProgCode(e.target.value)}
                  />
                </label>
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Grau' : 'Degree level'}</span>
                  <input
                    type="text"
                    required
                    value={progLevel}
                    onChange={(e) => setProgLevel(e.target.value)}
                  />
                </label>
              </div>
              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Nome do curso' : 'Program name'}</span>
                <input
                  type="text"
                  required
                  placeholder={isPt ? 'Ciência da Computação' : 'Computer Science'}
                  value={progName}
                  onChange={(e) => setProgName(e.target.value)}
                />
              </label>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                <Plus size={14} />
                {isPt ? 'Criar curso' : 'Create program'}
              </Button>
            </form>
          )}
        </Card>

        {/* Curriculum Versions */}
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Layers size={17} />
              {isPt ? 'Versões de PPC' : 'Curriculum Versions'}
            </h2>
            <Badge mono>{curricula.length}</Badge>
          </div>

          {!activeProgramId ? (
            <EmptyState
              title={isPt ? 'Selecione um curso' : 'Select a program'}
              description={
                isPt
                  ? 'Escolha um curso à esquerda para visualizar ou criar versões de PPC.'
                  : 'Choose a program on the left to view or create PPC versions.'
              }
            />
          ) : (
            <>
              {curricula.length === 0 ? (
                <p className="em-list-meta" style={{ marginBottom: '1rem' }}>
                  {isPt ? 'Nenhuma versão de PPC cadastrada neste curso.' : 'No PPC versions yet.'}
                </p>
              ) : (
                <div className="em-stack-xs" style={{ marginBottom: canEdit ? '1.1rem' : 0 }}>
                  {curricula.map((cv) => (
                    <div
                      key={cv.id}
                      className={`em-list-row ${
                        activeCurriculumId === cv.id ? 'em-list-row--selected' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectCurriculum(cv.id)}
                        style={{
                          flex: 1,
                          textAlign: 'left',
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: 'inherit',
                        }}
                      >
                        <p className="em-list-title">
                          <span className="em-mono">{cv.versionCode}</span> — {cv.title}
                        </p>
                        <p className="em-list-meta em-mono">
                          {cv.effectiveYear} · {cv.status}
                        </p>
                      </button>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Badge tone={cv.status === 'ACTIVE' ? 'ok' : 'neutral'} mono>
                          {cv.status}
                        </Badge>
                        {isAdmin && cv.status !== 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void handleCurriculumStatus(cv.id, 'ACTIVE')}
                          >
                            {isPt ? 'Ativar' : 'Activate'}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canEdit && (
                <form
                  onSubmit={(e) => void handleCreateCurriculum(e)}
                  className="em-form"
                  style={{
                    paddingTop: '1rem',
                    borderTop: '1px solid var(--em-border-hairline)',
                  }}
                >
                  <div className="em-form-row-2">
                    <label className="em-field">
                      <span className="em-field-label">{isPt ? 'Versão' : 'Version code'}</span>
                      <input
                        type="text"
                        required
                        className="em-mono"
                        value={cvCode}
                        onChange={(e) => setCvCode(e.target.value)}
                      />
                    </label>
                    <label className="em-field">
                      <span className="em-field-label">{isPt ? 'Ano vigente' : 'Effective year'}</span>
                      <input
                        type="number"
                        required
                        value={cvYear}
                        onChange={(e) => setCvYear(Number(e.target.value))}
                      />
                    </label>
                  </div>
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Título do PPC' : 'PPC title'}</span>
                    <input
                      type="text"
                      required
                      placeholder={isPt ? 'PPC Ciência da Computação 2026' : 'Computer Science PPC 2026'}
                      value={cvTitle}
                      onChange={(e) => setCvTitle(e.target.value)}
                    />
                  </label>
                  <Button type="submit" variant="primary" size="sm" disabled={busy}>
                    <Plus size={14} />
                    {isPt ? 'Nova versão de PPC' : 'New PPC version'}
                  </Button>
                </form>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Curriculum Components & Syllabi */}
      {activeCurriculumId && (
        <Card padding="lg">
          <div className="em-section-head">
            <div>
              <h2 className="em-section-heading">
                {isPt ? 'Componentes Curriculares & Ementas' : 'Curriculum Components & Syllabi'}
              </h2>
              <p className="em-section-sub">
                {components.length}{' '}
                {isPt ? 'componente(s) na versão selecionada' : 'component(s) in selected version'}
              </p>
            </div>
          </div>

          {components.length === 0 ? (
            <EmptyState
              title={isPt ? 'Nenhum componente nesta versão' : 'No components in this version'}
              description={
                canEdit
                  ? isPt
                    ? 'Adicione disciplinas manualmente abaixo ou importe um PPC na seção Importação de PPC.'
                    : 'Add subjects manually below or import a PPC document.'
                  : isPt
                    ? 'Esta versão ainda não possui componentes cadastrados.'
                    : 'This version has no components yet.'
              }
            />
          ) : (
            <div className="em-stack-sm" style={{ marginBottom: canEdit ? '1.5rem' : 0 }}>
              {components.map((comp) => (
                <article key={comp.id} className="em-list-row" style={{ flexDirection: 'column' }}>
                  <div
                    style={{
                      width: '100%',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                    }}
                  >
                    <h3 className="em-list-title">
                      <span className="em-mono">{comp.code}</span> — {comp.name}
                    </h3>
                    <Badge tone="neutral" mono>
                      {comp.semester}º sem · {comp.workloadHours}h · {comp.credits} cr
                    </Badge>
                  </div>
                  <p className="em-list-body">{comp.syllabus}</p>
                  {comp.prerequisites.length > 0 && (
                    <p className="em-list-meta" style={{ color: 'var(--em-accent-text)' }}>
                      <strong>{isPt ? 'Pré-requisitos:' : 'Prerequisites:'}</strong>{' '}
                      {comp.prerequisites.map((p) => `${p.code} (${p.name})`).join(', ')}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}

          {canEdit && (
            <div
              className="em-grid-2"
              style={{
                paddingTop: '1.25rem',
                borderTop: '1px solid var(--em-border-hairline)',
              }}
            >
              <form onSubmit={(e) => void handleCreateComponent(e)} className="em-form">
                <h3 className="em-section-heading" style={{ fontSize: '1.05rem' }}>
                  {isPt ? 'Adicionar componente' : 'Add component'}
                </h3>
                <div className="em-form-row-2">
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Código' : 'Code'}</span>
                    <input
                      type="text"
                      required
                      placeholder="MAT101"
                      className="em-mono"
                      value={compCode}
                      onChange={(e) => setCompCode(e.target.value)}
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Disciplina' : 'Subject name'}</span>
                    <input
                      type="text"
                      required
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                    />
                  </label>
                </div>
                <div className="em-form-row-2">
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Semestre' : 'Semester'}</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={compSem}
                      onChange={(e) => setCompSem(Number(e.target.value))}
                    />
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Carga horária (h)' : 'Hours'}</span>
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={compHours}
                      onChange={(e) => setCompHours(Number(e.target.value))}
                    />
                  </label>
                </div>
                <label className="em-field">
                  <span className="em-field-label">{isPt ? 'Ementa' : 'Syllabus'}</span>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    value={compSyllabus}
                    onChange={(e) => setCompSyllabus(e.target.value)}
                  />
                </label>
                <Button type="submit" variant="primary" size="sm" disabled={busy}>
                  <Plus size={14} />
                  {isPt ? 'Adicionar componente' : 'Add component'}
                </Button>
              </form>

              {components.length >= 2 && (
                <form onSubmit={(e) => void handleAddPrerequisite(e)} className="em-form">
                  <h3 className="em-section-heading" style={{ fontSize: '1.05rem' }}>
                    <Link2 size={15} />
                    {isPt ? 'Vincular pré-requisito' : 'Link prerequisite'}
                  </h3>
                  <label className="em-field">
                    <span className="em-field-label">{isPt ? 'Disciplina alvo' : 'Target component'}</span>
                    <select
                      value={prereqTargetId}
                      onChange={(e) => setPrereqTargetId(e.target.value)}
                      required
                    >
                      <option value="">{isPt ? 'Selecione...' : 'Select...'}</option>
                      {components.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="em-field">
                    <span className="em-field-label">
                      {isPt ? 'Exige pré-requisito' : 'Requires prerequisite'}
                    </span>
                    <select
                      value={prereqSourceId}
                      onChange={(e) => setPrereqSourceId(e.target.value)}
                      required
                    >
                      <option value="">{isPt ? 'Selecione...' : 'Select...'}</option>
                      {components.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                    {isPt ? 'Vincular pré-requisito' : 'Link prerequisite'}
                  </Button>
                </form>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Admin Audit Trail */}
      {isAdmin && auditLogs.length > 0 && (
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <FileClock size={17} />
              {isPt ? 'Trilha de Auditoria da Organização' : 'Organization Audit Trail'}
            </h2>
            <Badge tone="neutral" mono>
              {auditLogs.length} {isPt ? 'evento(s)' : 'event(s)'}
            </Badge>
          </div>

          <div className="em-table-wrap">
            <table className="em-table">
              <thead>
                <tr>
                  <th>{isPt ? 'Ação' : 'Action'}</th>
                  <th>{isPt ? 'Ator' : 'Actor'}</th>
                  <th>{isPt ? 'Alvo' : 'Target'}</th>
                  <th>{isPt ? 'Data' : 'Timestamp'}</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 12).map((log) => (
                  <tr key={log.id}>
                    <td className="em-mono" style={{ fontWeight: 500 }}>
                      {log.action}
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--em-text-secondary)' }}>
                      {log.actorEmail ?? 'system'}
                    </td>
                    <td className="em-mono" style={{ fontSize: '0.78rem', color: 'var(--em-text-muted)' }}>
                      {log.targetType} ({log.targetId.slice(0, 10)})
                    </td>
                    <td className="em-mono" style={{ fontSize: '0.76rem', color: 'var(--em-text-muted)' }}>
                      {new Date(log.createdAt).toLocaleString(isPt ? 'pt-BR' : 'en-US')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
