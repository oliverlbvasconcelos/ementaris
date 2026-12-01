import { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Filter,
  GraduationCap,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { CatalogCourseItem, CatalogUniversityItem, Locale } from '@ementaris/types';
import { Badge, Button } from '@ementaris/ui';
import { catalogApi } from '../services/api';

interface MecInstitutionCourseSelectorProps {
  locale: Locale;
  selectedUniversity: CatalogUniversityItem | null;
  selectedCourse: CatalogCourseItem | null;
  onSelectUniversity: (uni: CatalogUniversityItem | null) => void;
  onSelectCourse: (course: CatalogCourseItem | null) => void;
  label?: string;
}

export function MecInstitutionCourseSelector({
  locale,
  selectedUniversity,
  selectedCourse,
  onSelectUniversity,
  onSelectCourse,
  label,
}: MecInstitutionCourseSelectorProps) {
  const isPt = locale === 'pt';

  const [uniQuery, setUniQuery] = useState('');
  const [uniResults, setUniResults] = useState<CatalogUniversityItem[]>([]);
  const [uniLoading, setUniLoading] = useState(false);
  const [searchedUni, setSearchedUni] = useState(false);

  const [courseQuery, setCourseQuery] = useState('');
  const [selectedDegree, setSelectedDegree] = useState<string>('');
  const [selectedModality, setSelectedModality] = useState<string>('');
  const [courseResults, setCourseResults] = useState<CatalogCourseItem[]>([]);
  const [courseLoading, setCourseLoading] = useState(false);
  const [searchedCourse, setSearchedCourse] = useState(false);

  // Debounced 300ms university search (limit 20, unaccent/case-insensitive)
  useEffect(() => {
    if (selectedUniversity) return;
    const trimmed = uniQuery.trim();
    if (trimmed.length < 2) {
      setUniResults([]);
      setSearchedUni(false);
      return;
    }

    const timer = setTimeout(() => {
      setUniLoading(true);
      void catalogApi
        .listUniversities({ q: trimmed, limit: 20, page: 1 })
        .then((res) => {
          setUniResults(res.items);
          setSearchedUni(true);
        })
        .catch(() => {
          setUniResults([]);
          setSearchedUni(true);
        })
        .finally(() => setUniLoading(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [uniQuery, selectedUniversity]);

  // Debounced 300ms course search for selected university (limit 30, with degree & modality filters)
  useEffect(() => {
    if (!selectedUniversity || selectedCourse) {
      setCourseResults([]);
      setSearchedCourse(false);
      return;
    }

    const timer = setTimeout(() => {
      setCourseLoading(true);
      void catalogApi
        .listUniversityCourses(selectedUniversity.id, {
          q: courseQuery.trim() || undefined,
          degree: selectedDegree || undefined,
          modality: selectedModality || undefined,
          limit: 30,
          page: 1,
        })
        .then((res) => {
          setCourseResults(res.items);
          setSearchedCourse(true);
        })
        .catch(() => {
          setCourseResults([]);
          setSearchedCourse(true);
        })
        .finally(() => setCourseLoading(false));
    }, 300);

    return () => clearTimeout(timer);
  }, [selectedUniversity, selectedCourse, courseQuery, selectedDegree, selectedModality]);

  return (
    <div className="em-stack-xs" style={{ marginTop: '0.5rem' }}>
      {label && (
        <label style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--em-text-primary)' }}>
          {label}
        </label>
      )}

      {/* Step 1: Seleção de Instituição (IES) */}
      {!selectedUniversity ? (
        <div>
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              style={{
                position: 'absolute',
                left: '0.7rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--em-text-muted)',
              }}
            />
            <input
              className="em-input"
              style={{ paddingLeft: '2.1rem' }}
              placeholder={
                isPt
                  ? 'Buscar IES no cadastro e-MEC (ex.: UFC, USP, UnB, Universidade Federal do Ceará)...'
                  : 'Search official e-MEC university (e.g., UFC, USP, UnB)...'
              }
              value={uniQuery}
              onChange={(e) => setUniQuery(e.target.value)}
            />
          </div>

          {uniLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--em-text-muted)', marginTop: '0.35rem' }}>
              <Loader2 size={13} className="em-spin" />
              {isPt ? 'Consultando cadastro oficial e-MEC...' : 'Searching official e-MEC catalog...'}
            </div>
          )}

          {!uniLoading && searchedUni && uniResults.length === 0 && (
            <div
              style={{
                marginTop: '0.35rem',
                padding: '0.65rem 0.85rem',
                borderRadius: '6px',
                border: '1px dashed var(--em-border-hairline)',
                background: 'var(--em-bg-subtle, #f8f9fa)',
                fontSize: '0.8rem',
                color: 'var(--em-text-muted)',
              }}
            >
              {isPt
                ? `Nenhuma Instituição encontrada para "${uniQuery}". Tente buscar por sigla (ex.: UFC, USP, UFRJ) ou nome por extenso.`
                : `No institution found for "${uniQuery}". Try acronym (e.g. UFC, USP, UFRJ) or full name.`}
            </div>
          )}

          {!uniLoading && uniResults.length > 0 && (
            <div
              className="em-stack-xs"
              style={{
                marginTop: '0.45rem',
                maxHeight: '230px',
                overflowY: 'auto',
                border: '1px solid var(--em-border-hairline)',
                borderRadius: '8px',
                padding: '0.35rem',
                background: 'var(--em-bg-surface)',
              }}
            >
              {uniResults.map((uni) => (
                <button
                  key={uni.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '0.2rem', padding: '0.5rem 0.65rem', width: '100%', textAlign: 'left' }}
                  onClick={() => {
                    onSelectUniversity(uni);
                    setUniQuery('');
                    setUniResults([]);
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', width: '100%', flexWrap: 'wrap' }}>
                    <Building2 size={14} color="var(--em-text-muted)" />
                    <strong style={{ fontSize: '0.85rem' }}>
                      {uni.acronym ? `${uni.acronym} — ` : ''}
                      {uni.name}
                    </strong>
                    {uni.mecIesCode && (
                      <Badge tone="green" mono style={{ fontSize: '0.68rem' }}>
                        e-MEC #{uni.mecIesCode}
                      </Badge>
                    )}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)', paddingLeft: '1.25rem' }}>
                    {[uni.category, uni.municipality, uni.uf].filter(Boolean).join(' · ')}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            padding: '0.55rem 0.8rem',
            borderRadius: '8px',
            border: '1px solid var(--em-border-hairline)',
            background: 'var(--em-bg-subtle, #f8f9fa)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <Building2 size={15} color="var(--em-text-primary)" />
              <strong style={{ fontSize: '0.87rem' }}>
                {selectedUniversity.acronym ? `${selectedUniversity.acronym} — ` : ''}
                {selectedUniversity.name}
              </strong>
              {selectedUniversity.mecIesCode && (
                <Badge tone="green" mono style={{ fontSize: '0.68rem' }}>
                  e-MEC #{selectedUniversity.mecIesCode}
                </Badge>
              )}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--em-text-muted)', marginTop: '0.15rem' }}>
              {[selectedUniversity.category, selectedUniversity.municipality, selectedUniversity.uf]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              onSelectUniversity(null);
              onSelectCourse(null);
              setCourseQuery('');
            }}
            title={isPt ? 'Trocar Instituição' : 'Change Institution'}
          >
            <X size={14} />
          </Button>
        </div>
      )}

      {/* Step 2: Seleção Dependente de Curso */}
      {selectedUniversity && !selectedCourse && (
        <div style={{ marginTop: '0.45rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
              <GraduationCap
                size={14}
                style={{
                  position: 'absolute',
                  left: '0.7rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--em-text-muted)',
                }}
              />
              <input
                className="em-input"
                style={{ paddingLeft: '2.1rem' }}
                placeholder={
                  isPt
                    ? `Filtrar curso em ${selectedUniversity.acronym || selectedUniversity.name} (ex.: Direito, Sistemas)...`
                    : `Filter course at ${selectedUniversity.acronym || selectedUniversity.name}...`
                }
                value={courseQuery}
                onChange={(e) => setCourseQuery(e.target.value)}
              />
            </div>

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '130px', fontSize: '0.8rem' }}
              value={selectedDegree}
              onChange={(e) => setSelectedDegree(e.target.value)}
            >
              <option value="">{isPt ? 'Todos os graus' : 'All degrees'}</option>
              <option value="Bacharelado">Bacharelado</option>
              <option value="Licenciatura">Licenciatura</option>
              <option value="Tecnológico">Tecnológico</option>
            </select>

            <select
              className="em-input"
              style={{ width: 'auto', minWidth: '130px', fontSize: '0.8rem' }}
              value={selectedModality}
              onChange={(e) => setSelectedModality(e.target.value)}
            >
              <option value="">{isPt ? 'Todas as modalidades' : 'All modalities'}</option>
              <option value="Presencial">Presencial</option>
              <option value="Educação a Distância - EaD">EaD</option>
            </select>
          </div>

          {courseLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--em-text-muted)', marginTop: '0.3rem' }}>
              <Loader2 size={13} className="em-spin" />
              {isPt ? 'Carregando cursos oficiais e-MEC...' : 'Loading official courses...'}
            </div>
          )}

          {!courseLoading && searchedCourse && courseResults.length === 0 && (
            <div
              style={{
                marginTop: '0.3rem',
                padding: '0.55rem 0.8rem',
                borderRadius: '6px',
                border: '1px dashed var(--em-border-hairline)',
                background: 'var(--em-bg-subtle, #f8f9fa)',
                fontSize: '0.8rem',
                color: 'var(--em-text-muted)',
              }}
            >
              {isPt
                ? 'Nenhum curso localizado com esses critérios nesta instituição.'
                : 'No course found with these filters at this university.'}
            </div>
          )}

          {!courseLoading && courseResults.length > 0 && (
            <div
              className="em-stack-xs"
              style={{
                marginTop: '0.35rem',
                maxHeight: '210px',
                overflowY: 'auto',
                border: '1px solid var(--em-border-hairline)',
                borderRadius: '8px',
                padding: '0.35rem',
                background: 'var(--em-bg-surface)',
              }}
            >
              {courseResults.map((course) => (
                <button
                  key={course.id}
                  type="button"
                  className="em-list-row em-list-row--interactive"
                  style={{ justifyContent: 'space-between', padding: '0.45rem 0.65rem', gap: '0.5rem', width: '100%', textAlign: 'left' }}
                  onClick={() => onSelectCourse(course)}
                >
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ fontWeight: 600, fontSize: '0.84rem' }}>{course.name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)' }}>
                      {[course.degree, course.modality, course.municipality].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {course.mecCourseCode && (
                    <Badge tone="neutral" mono style={{ fontSize: '0.68rem' }}>
                      #{course.mecCourseCode}
                    </Badge>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Curso Selecionado */}
      {selectedCourse && (
        <div
          style={{
            padding: '0.5rem 0.8rem',
            borderRadius: '8px',
            border: '1px solid var(--em-border-hairline)',
            background: 'var(--em-bg-subtle, #f8f9fa)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
              <GraduationCap size={15} color="var(--em-text-primary)" />
              <strong style={{ fontSize: '0.85rem' }}>{selectedCourse.name}</strong>
              {selectedCourse.mecCourseCode && (
                <Badge tone="neutral" mono style={{ fontSize: '0.68rem' }}>
                  e-MEC #{selectedCourse.mecCourseCode}
                </Badge>
              )}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--em-text-muted)', marginTop: '0.15rem' }}>
              {[selectedCourse.degree, selectedCourse.modality, selectedCourse.municipality]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onSelectCourse(null)}
            title={isPt ? 'Trocar Curso' : 'Change Course'}
          >
            <X size={14} />
          </Button>
        </div>
      )}
    </div>
  );
}
