import { useState } from 'react';
import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import type {
  AuthUserSummary,
  CatalogCourseItem,
  CatalogUniversityItem,
  Locale,
  Perspective,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { authApi, organizationsApi } from '../services/api';
import { MecInstitutionCourseSelector } from './MecInstitutionCourseSelector';

interface OnboardingWizardProps {
  locale: Locale;
  authToken: string;
  user: AuthUserSummary;
  onCompleted: (updatedUser: AuthUserSummary) => void;
}

const PERSPECTIVES: Array<{
  value: Perspective;
  ptLabel: string;
  enLabel: string;
  ptDesc: string;
  enDesc: string;
}> = [
  {
    value: 'SELF_LEARNER',
    ptLabel: 'Autodidata',
    enLabel: 'Self-Learner',
    ptDesc: 'Personalize áreas no Feed Editorial, favorite Unidades e crie Motores Editoriais.',
    enDesc: 'Personalize areas in the Editorial Feed, star Study Units, and create Editorial Engines.',
  },
  {
    value: 'STUDENT',
    ptLabel: 'Estudante',
    enLabel: 'Student',
    ptDesc: 'Filtre o Feed por curso/componente, ingresse em Minhas Turmas e debata Unidades.',
    enDesc: 'Filter Feed by program/component, join My Classes, and debate Study Units.',
  },
  {
    value: 'FACULTY',
    ptLabel: 'Docente',
    enLabel: 'Faculty',
    ptDesc: 'Crie turmas, vincule ementas/PPC, encaminhe Unidades e modere debates.',
    enDesc: 'Create classes, link PPCs, share Study Units, and moderate class debates.',
  },
  {
    value: 'COLLABORATOR',
    ptLabel: 'Colaborador (Curador Voluntário)',
    enLabel: 'Volunteer Collaborator',
    ptDesc: 'Candidate-se para curadoria humana de rascunhos e acumule 30 min por unidade aprovada.',
    enDesc: 'Apply for human curation of drafts and earn 30 min per approved Study Unit.',
  },
  {
    value: 'ADMIN',
    ptLabel: 'Admin de Universidade',
    enLabel: 'University Administrator',
    ptDesc: 'Gerencie universidade, cursos, PPCs, critérios MRAC e vínculos institucionais.',
    enDesc: 'Manage university, programs, PPCs, MRAC criteria, and institutional affiliations.',
  },
];

const AREA_OPTIONS: Array<{ slug: string; ptLabel: string; enLabel: string }> = [
  { slug: 'administracao', ptLabel: 'Administração', enLabel: 'Business Administration' },
  { slug: 'tecnologia-da-informacao', ptLabel: 'Tecnologia da Informação', enLabel: 'Information Technology' },
  { slug: 'jornalismo', ptLabel: 'Jornalismo', enLabel: 'Journalism' },
  { slug: 'medicina', ptLabel: 'Medicina', enLabel: 'Medicine' },
  { slug: 'direito', ptLabel: 'Direito', enLabel: 'Law' },
];

export function OnboardingWizard({
  locale,
  authToken,
  user,
  onCompleted,
}: OnboardingWizardProps) {
  const isPt = locale === 'pt';
  const [step, setStep] = useState(0);
  const [perspective, setPerspective] = useState<Perspective>(user.perspective);
  const [interests, setInterests] = useState<string[]>(user.interests);
  const [selectedUniversity, setSelectedUniversity] = useState<CatalogUniversityItem | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<CatalogCourseItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleInterest(area: string) {
    setInterests((prev) =>
      prev.includes(area) ? prev.filter((item) => item !== area) : [...prev, area],
    );
  }

  async function handleFinish() {
    setSaving(true);
    setError(null);
    try {
      const updated = await authApi.updatePerspective(authToken, {
        perspective,
        interests,
        universityId: selectedUniversity?.id,
        courseId: selectedCourse?.id,
        onboardingCompleted: true,
      });

      // If user selected a university during onboarding, ensure claim or membership request is submitted
      if (selectedUniversity) {
        if (perspective === 'ADMIN') {
          await organizationsApi
            .claimUniversity(authToken, selectedUniversity.id, {
              institutionalEmail: (user.email ?? '').trim().toLowerCase(),
              requestedRole: 'ADMIN',
              documentationNote: `Administrador institucional cadastrado via Onboarding${selectedCourse ? ` · Curso: ${selectedCourse.name}` : ''}.`,
            })
            .catch(() => undefined);
        } else if (perspective === 'FACULTY' || perspective === 'STUDENT') {
          const requestedRole: 'FACULTY' | 'STUDENT' =
            perspective === 'FACULTY' ? 'FACULTY' : 'STUDENT';
          const courseNote = selectedCourse ? ` · Curso: ${selectedCourse.name}` : '';
          await organizationsApi
            .requestMembership(authToken, selectedUniversity.id, {
              requestedRole,
              justification: `Solicitação enviada via Onboarding (${requestedRole})${courseNote}.`,
            })
            .catch(() => undefined);
        }
      }

      onCompleted(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="em-auth-shell">
      <div className="em-auth-card" style={{ maxWidth: '620px' }}>
        <Card padding="lg" style={{ boxShadow: 'var(--em-shadow-elevated)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <Badge tone="accent" mono>
              {isPt ? `Etapa ${step + 1} de 3` : `Step ${step + 1} of 3`}
            </Badge>
            <span className="em-list-meta" style={{ margin: 0 }}>
              {user.email}
            </span>
          </div>

          {step === 0 && (
            <div>
              <h1 className="em-page-title" style={{ fontSize: '1.55rem', marginBottom: '0.45rem' }}>
                {isPt ? 'Como pretende utilizar o Ementaris?' : 'How do you plan to use Ementaris?'}
              </h1>
              <p className="em-page-desc" style={{ marginBottom: '1.2rem' }}>
                {isPt
                  ? 'A escolha adapta sua experiência inicial. Permissões institucionais dependem de vínculo real aprovado no backend.'
                  : 'This adapts your initial experience. Institutional permissions require real backend affiliation.'}
              </p>

              <div className="em-stack-xs">
                {PERSPECTIVES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`em-list-row em-list-row--interactive ${
                      perspective === item.value ? 'em-list-row--selected' : ''
                    }`}
                    style={{ flexDirection: 'column', gap: '0.2rem' }}
                    onClick={() => setPerspective(item.value)}
                  >
                    <span className="em-list-title">{isPt ? item.ptLabel : item.enLabel}</span>
                    <span className="em-list-meta">{isPt ? item.ptDesc : item.enDesc}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div>
              <h1 className="em-page-title" style={{ fontSize: '1.55rem', marginBottom: '0.45rem' }}>
                {isPt ? 'Quais áreas mais lhe interessam? (Opcional)' : 'Which areas interest you? (Optional)'}
              </h1>
              <p className="em-page-desc" style={{ marginBottom: '1.2rem' }}>
                {isPt ? 'Você pode pular ou alterar depois sem apagar seus dados.' : 'You can skip or change this later without losing data.'}
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                {AREA_OPTIONS.map((area) => {
                  const selected = interests.includes(area.slug);
                  return (
                    <Button
                      key={area.slug}
                      type="button"
                      variant={selected ? 'primary' : 'secondary'}
                      size="sm"
                      onClick={() => toggleInterest(area.slug)}
                    >
                      {isPt ? area.ptLabel : area.enLabel}
                    </Button>
                  );
                })}
              </div>

              <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--em-border-hairline)' }}>
                <MecInstitutionCourseSelector
                  locale={locale}
                  label={
                    isPt
                      ? 'Instituição e Curso (Cadastro Oficial e-MEC — Opcional)'
                      : 'Institution & Course (Official e-MEC Registry — Optional)'
                  }
                  selectedUniversity={selectedUniversity}
                  selectedCourse={selectedCourse}
                  onSelectUniversity={setSelectedUniversity}
                  onSelectCourse={(course) => {
                    setSelectedCourse(course);
                    if (course?.ementarisAreaSlug && !interests.includes(course.ementarisAreaSlug)) {
                      setInterests((prev) => [...prev, course.ementarisAreaSlug!]);
                    }
                  }}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1 className="em-page-title" style={{ fontSize: '1.55rem', marginBottom: '0.75rem' }}>
                {isPt ? 'Revisão e garantia de isolamento' : 'Review & isolation guarantee'}
              </h1>

              <div className="em-stack-xs" style={{ marginBottom: '1rem' }}>
                <div className="em-list-row">
                  <span className="em-list-title">{isPt ? 'Conta Privada' : 'Private Account'}</span>
                  <Badge tone="ok">{isPt ? 'Criado automaticamente' : 'Created automatically'}</Badge>
                </div>
                <div className="em-list-row">
                  <span className="em-list-title">{isPt ? 'Perspectiva escolhida' : 'Selected perspective'}</span>
                  <Badge tone="accent" mono>{perspective}</Badge>
                </div>
              </div>

              <div className="em-banner em-banner--info" style={{ flexDirection: 'column', gap: '0.3rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}>
                  <ShieldCheck size={16} />
                  {isPt ? 'Regra de Segurança' : 'Security Rule'}
                </div>
                <p style={{ fontSize: '0.84rem', margin: 0 }}>
                  {isPt
                    ? 'Alterar sua perspectiva não concede acesso administrativo nem institucional. Para atuar em uma universidade, crie uma organização ou solicite vínculo.'
                    : 'Changing your perspective does not grant admin or institutional access. Create an organization or request membership to collaborate.'}
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="em-banner em-banner--error" role="alert" style={{ marginTop: '1rem' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem' }}>
            <Button
              variant="secondary"
              size="sm"
              disabled={step === 0 || saving}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft size={14} />
              {isPt ? 'Voltar' : 'Back'}
            </Button>

            {step < 2 ? (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {step === 1 && (
                  <Button variant="ghost" size="sm" onClick={() => setStep(2)}>
                    {isPt ? 'Pular' : 'Skip'}
                  </Button>
                )}
                <Button variant="primary" size="sm" onClick={() => setStep((s) => s + 1)}>
                  {isPt ? 'Avançar' : 'Next'}
                  <ArrowRight size={14} />
                </Button>
              </div>
            ) : (
              <Button variant="primary" size="sm" disabled={saving} onClick={() => void handleFinish()}>
                {saving
                  ? isPt
                    ? 'Preparando...'
                    : 'Preparing...'
                  : isPt
                    ? 'Abrir plataforma'
                    : 'Open workspace'}
                <ArrowRight size={14} />
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
