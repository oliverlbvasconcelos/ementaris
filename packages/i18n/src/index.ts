import type { Locale } from '@ementaris/types';

export interface TranslationDictionary {
  brand: {
    name: string;
  };
  nav: {
    hybrid: string;
    pipeline: string;
    curation: string;
    profiles: string;
    scope: string;
    login: string;
    exploreDemo: string;
  };
  controls: {
    language: string;
    openMenu: string;
    closeMenu: string;
    close: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    ctaPrimary: string;
    ctaSecondary: string;
    metrics: Array<{
      value: string;
      label: string;
      detail: string;
    }>;
  };
  hybrid: {
    eyebrow: string;
    title: string;
    subtitle: string;
    cards: Array<{
      code: string;
      heading: string;
      body: string;
    }>;
  };
  pipeline: {
    eyebrow: string;
    title: string;
    subtitle: string;
    concepts: Array<{
      code: string;
      heading: string;
      body: string;
    }>;
    mracFormulaLabel: string;
    mracCriteriaTitle: string;
    mracCriteria: Array<{ label: string; weight: string }>;
  };
  curation: {
    eyebrow: string;
    title: string;
    subtitle: string;
    antiAbuseTitle: string;
    antiAbuseBody: string;
  };
  profiles: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{
      name: string;
      tag: string;
      description: string;
      backendRule: string;
    }>;
  };
  audit: {
    eyebrow: string;
    title: string;
    subtitle: string;
    pillars: Array<{
      code: string;
      heading: string;
      body: string;
    }>;
    logTitle: string;
    scopeFooterNote: string;
  };
  ctaFinal: {
    title: string;
    btnDemo: string;
    btnGithub: string;
    btnSpec: string;
  };
  noticeModal: {
    badge: string;
    demoTitle: string;
    demoBody: string;
    authTitle: string;
    authBody: string;
  };
  footer: {
    brandLine: string;
    lgpdLine: string;
  };
}

export const dictionaries: Record<Locale, TranslationDictionary> = {
  pt: {
    brand: {
      name: 'Ementaris',
    },
    nav: {
      hybrid: 'Arquitetura',
      pipeline: 'Pipeline',
      curation: 'Curadoria',
      profiles: 'Perfis',
      scope: 'Auditoria',
      login: 'Entrar',
      exploreDemo: 'Demonstração',
    },
    controls: {
      language: 'Idioma',
      openMenu: 'Abrir menu',
      closeMenu: 'Fechar menu',
      close: 'Fechar',
    },
    hero: {
      eyebrow: 'CÓDIGO ABERTO · HUMAN-IN-THE-LOOP · HUB CENTRAL & SELF-HOSTED',
      title: 'A bússola aberta entre a ciência emergente e o currículo universitário.',
      subtitle:
        'O Ementaris monitora fontes científicas, normativas e técnicas de forma automatizada, cruza evidências com Projetos Pedagógicos de Curso (PPCs) e converte tendências em Unidades de Estudo revisadas por colaboradores humanos — sem substituir o PPC oficial, o calendário acadêmico ou a autonomia docente.',
      ctaPrimary: 'Explorar Demonstração',
      ctaSecondary: 'Instalar Self-Hosted (GitHub)',
      metrics: [
        {
          value: 'Open Source',
          label: 'Licença Apache 2.0',
          detail: 'Código aberto, auditável e transparente para toda a comunidade acadêmica',
        },
        {
          value: 'Self-Hosted',
          label: 'Soberania Institucional',
          detail: 'Implante em servidor próprio com banco local, chaves próprias e conformidade LGPD',
        },
        {
          value: 'Descentralizado',
          label: 'Conhecimento Acadêmico Descentralizado',
          detail: 'Rede federada de instituições, docentes e curadores revisando evidências',
        },
      ],
    },
    hybrid: {
      eyebrow: '01 · MODELO OPEN-CORE HÍBRIDO',
      title: 'Dois modos de operação. Um único ecossistema aberto.',
      subtitle:
        'Equilibramos soberania institucional (LGPD), escala colaborativa e sustentabilidade de processamento de IA em uma arquitetura híbrida:',
      cards: [
        {
          code: 'MODO A · SELF-HOSTED',
          heading: 'Instância Independente (Gratuita)',
          body: 'Baixe o código aberto e rode em servidor próprio com banco de dados local e suas chaves de API. Funciona 100% autônomo — inclusive em rede fechada ao desligar a sincronização com o Hub.',
        },
        {
          code: 'MODO B · HUB CENTRAL ONLINE',
          heading: 'Nuvem Gerenciada',
          body: 'Acesse pela web sem instalar nada. Leitura do feed aprovado, fila de pautas, participação em turmas e curadoria voluntária são abertos à comunidade.',
        },
        {
          code: 'CONTRIBUIÇÃO ABERTA',
          heading: 'Motores Editoriais & Curadoria',
          body: 'Motores Editoriais próprios operam em instâncias self-hosted ou planos na Cloud. Por padrão, as pautas geradas alimentam o Hub Central passando sempre por curadoria humana.',
        },
      ],
    },
    pipeline: {
      eyebrow: '02 · PIPELINE HUMAN-IN-THE-LOOP',
      title: 'Da fonte primária à Unidade de Estudo em 7 etapas auditáveis.',
      subtitle:
        'A inteligência artificial estrutura evidências e sugere vínculos curriculares, mas jamais publica sozinha.',
      mracFormulaLabel: 'R = Σ (wᵢ × sᵢ / 4)',
      mracCriteriaTitle: 'Critérios ponderados da Matriz MRAC',
      mracCriteria: [
        { label: 'Relevância formativa', weight: '25%' },
        { label: 'Qualidade da evidência', weight: '25%' },
        { label: 'Impacto potencial', weight: '20%' },
        { label: 'Complementação curricular', weight: '15%' },
        { label: 'Potencial pedagógico', weight: '10%' },
        { label: 'Atualidade', weight: '5%' },
      ],
      concepts: [
        {
          code: 'MRAC · ADERÊNCIA',
          heading: 'Matriz de Relevância Acadêmico-Curricular',
          body: 'Cruza evidências com os componentes do PPC e classifica o vínculo como Explícito, Parcial, Implícito, Não localizado ou Indeterminado. Itens com evidência < 2 são retidos automaticamente.',
        },
        {
          code: 'RIGOR EPISTÊMICO',
          heading: 'Separação Obrigatória',
          body: 'Toda Unidade de Estudo separa claramente o que é Fato Verificado na fonte primária, o que é Interpretação e o que permanece como Incerteza.',
        },
        {
          code: 'FILA ABERTA',
          heading: 'Transparência Radical nas Pautas',
          body: 'Todo material gerado pela IA entra primeiro na seção pública de Pautas com selo destacado de pendente — qualquer visitante pode inspecionar o que foi gerado e o que foi retido.',
        },
      ],
    },
    curation: {
      eyebrow: '03 · PROGRAMA DE COLABORADORES VOLUNTÁRIOS',
      title: 'Curadoria acadêmica feita por quem vive a universidade.',
      subtitle:
        'Qualquer usuário pode candidatar-se a colaborador voluntário (mediante aprovação da administração do Hub Central ou da universidade vinculada) — reunindo estudantes bolsistas, ligas acadêmicas, grupos PET, mestrandos, doutorandos, docentes e egressos.',
      antiAbuseTitle: 'Trava Anti-Abuso e Certificado Auditável',
      antiAbuseBody:
        'O cômputo dos 30 minutos de hora complementar por Unidade validada só é liberado após o preenchimento integral do checklist de verificação de fontes e vínculo curricular, gerando um extrato público auditável para submissão à coordenação de curso ou pró-reitoria de extensão.',
    },
    profiles: {
      eyebrow: '04 · PERFIS E PERMISSÕES',
      title: 'Uma plataforma, seis papéis bem definidos.',
      subtitle:
        'No primeiro acesso, você escolhe sua perspectiva de uso — mas todas as permissões institucionais são validadas no backend por vínculo real.',
      items: [
        {
          name: 'Visitante',
          tag: 'Acesso público',
          description:
            'Explora a página institucional, consulta informações sobre a arquitetura aberta e pode criar uma conta gratuita ou acessar o Modo Demonstração.',
          backendRule: 'Acesso público somente leitura; criação de conta necessária para participar da plataforma.',
        },
        {
          name: 'Autodidata',
          tag: 'Estudo independente',
          description:
            'Personaliza o feed por áreas de interesse, atribui estrelas às melhores Unidades e cria Motores Editoriais próprios (via self-hosted ou plano Cloud).',
          backendRule: 'Dados privados isolados por conta; sem acesso a organizações de terceiros.',
        },
        {
          name: 'Estudante',
          tag: 'Turmas & Curso',
          description:
            'Filtra por curso e disciplinas, ingressa nas turmas de suas cadeiras por convite, debate Unidades enviadas pelo professor com fontes próprias e pode candidatar-se a Colaborador.',
          backendRule: 'Escopo restrito às turmas e organizações com matrícula aprovada.',
        },
        {
          name: 'Docente',
          tag: 'Autonomia pedagógica',
          description:
            'Vincula-se opcionalmente a uma universidade, sobe seu PPC/ementa, cria turmas, envia Unidades do feed ou referências externas, posta materiais e modera discussões na página da Unidade.',
          backendRule: 'Permissões docentes validadas por organization_membership no backend.',
        },
        {
          name: 'Colaborador (Curador)',
          tag: '30 min / unidade',
          description:
            'Monitora a Fila de Curadoria de suas áreas, valida checklists, publica Unidades de Estudo, submete Motores para a aba Comunidade e acumula créditos + certificado de 30 min/unidade.',
          backendRule: 'Aprovação administrativa obrigatória e checklist completo auditado em log.',
        },
        {
          name: 'Admin (Universidade / Hub)',
          tag: 'Governança',
          description:
            'Admin de Universidade gerencia cursos, PPCs, aprova motores de docentes e monitora custos de API. Admin do Hub Central aprova colaboradores, valida motores da comunidade e modera instâncias conectadas.',
          backendRule: 'Trilha de auditoria imutável para toda alteração administrativa e de vínculo.',
        },
      ],
    },
    audit: {
      eyebrow: '05 · RASTREABILIDADE, LOGS E AUDITORIA ABERTA',
      title: 'Cada Unidade de Estudo carrega sua própria caixa-preta aberta.',
      subtitle:
        'Transparência editorial exige que qualquer docente, estudante ou auditor externo consiga reconstruir exatamente de onde veio cada dado, qual prompt foi executado e quem aprovou a publicação.',
      pillars: [
        {
          code: 'LOG IMUTÁVEL',
          heading: 'Histórico Completo de Decisões',
          body: 'Cada etapa do pipeline registra timestamp, modelo de IA, versão do prompt, pontuação MRAC e todas as ações humanas (aprovação, edição ou suspensão com justificativa).',
        },
        {
          code: 'PORTABILIDADE ABERTA',
          heading: 'Exportação JSON, Markdown e GitHub',
          body: 'Exporte e importe configurações completas de Motores Editoriais entre instituições, ou arquive pacotes de auditoria em formato aberto diretamente no GitHub.',
        },
        {
          code: 'FRONTEIRA LGPD',
          heading: 'Auditoria Pública sem Dados Pessoais',
          body: 'Logs públicos expõem apenas fontes, trechos, scores e curadoria voluntária. Dados de alunos, chaves de API e documentos privados nunca entram nos registros exportáveis.',
        },
      ],
      logTitle: 'Exemplo de Registro de Auditoria Pública (Unidade #EU-2026-0418)',
      scopeFooterNote:
        'Escopo institucional preservado: o Ementaris não lança notas, não registra frequência, não impõe calendário oficial e não substitui o SIGAA ou sistemas acadêmicos.',
    },
    ctaFinal: {
      title: 'Explore as 5 áreas ativas ou implante na sua instituição.',
      btnDemo: 'Abrir Demonstração Interativa',
      btnGithub: 'Baixar Código (Self-Hosted)',
      btnSpec: 'Ver API & OpenAPI',
    },
    noticeModal: {
      badge: 'Construção Incremental · Próximas Fases',
      demoTitle: 'Demonstração Interativa (Fase 11)',
      demoBody:
        'A demonstração com 4 perspectivas isoladas persistidas no PostgreSQL está planejada na Fase 11 do roteiro oficial. Neste momento a fundação (Fase 0) e a Landing Page institucional estão operacionais.',
      authTitle: 'Autenticação e Espaços (Fase 1)',
      authBody:
        'O cadastro real, login, verificação de e-mail e sessões revogáveis mantêm 100% de segurança e isolamento no backend.',
    },
    footer: {
      brandLine:
        'Plataforma Ementaris — Código aberto (Apache 2.0) para atualização curricular e aprendizagem complementar com Inteligência Artificial.',
      lgpdLine: 'Conformidade com a LGPD (Lei nº 13.709/2018).',
    },
  },
  en: {
    brand: {
      name: 'Ementaris',
    },
    nav: {
      hybrid: 'Architecture',
      pipeline: 'Pipeline',
      curation: 'Curation',
      profiles: 'Profiles',
      scope: 'Audit',
      login: 'Sign in',
      exploreDemo: 'Demo',
    },
    controls: {
      language: 'Language',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
      close: 'Close',
    },
    hero: {
      eyebrow: 'OPEN SOURCE · HUMAN-IN-THE-LOOP · CENTRAL HUB & SELF-HOSTED',
      title: 'The open compass between emerging science and university curriculum.',
      subtitle:
        'Ementaris automatically monitors scientific, regulatory, and technical sources, maps evidence to academic syllabi, and turns emerging findings into Study Units reviewed by human curators — without replacing official curriculum, academic calendars, or faculty autonomy.',
      ctaPrimary: 'Explore Demo',
      ctaSecondary: 'Deploy Self-Hosted (GitHub)',
      metrics: [
        {
          value: 'Open Source',
          label: 'Apache 2.0 License',
          detail: 'Open, auditable, and transparent codebase for the academic community',
        },
        {
          value: 'Self-Hosted',
          label: 'Institutional Sovereignty',
          detail: 'Deploy on your own infrastructure with local database, own keys, and privacy compliance',
        },
        {
          value: 'Decentralized',
          label: 'Decentralized Academic Knowledge',
          detail: 'Federated network of institutions, faculty, and curators reviewing evidence',
        },
      ],
    },
    hybrid: {
      eyebrow: '01 · HYBRID OPEN-CORE MODEL',
      title: 'Two deployment modes. One open ecosystem.',
      subtitle:
        'We balance institutional data sovereignty, collaborative scale, and sustainable AI processing within a single open-source core:',
      cards: [
        {
          code: 'MODE A · SELF-HOSTED',
          heading: 'Independent Instance (Free)',
          body: 'Download the open-source codebase and run it on your own server with a local database and your own API keys. Operates 100% autonomously, even in air-gapped networks.',
        },
        {
          code: 'MODE B · CENTRAL HUB',
          heading: 'Managed Cloud Instance',
          body: 'Access via web with zero installation. Reading the approved feed, inspecting the briefs queue, joining classes, and volunteer curation are open.',
        },
        {
          code: 'OPEN CONTRIBUTION',
          heading: 'Editorial Engines & Curation',
          body: 'Custom Editorial Engines run on self-hosted instances or Cloud plans. By default, generated briefs feed the Central Hub after mandatory human curation.',
        },
      ],
    },
    pipeline: {
      eyebrow: '02 · HUMAN-IN-THE-LOOP PIPELINE',
      title: 'From primary source to Study Unit in 7 auditable stages.',
      subtitle:
        'Artificial intelligence structures evidence and suggests curriculum links, but never publishes on its own.',
      mracFormulaLabel: 'R = Σ (wᵢ × sᵢ / 4)',
      mracCriteriaTitle: 'Weighted MRAC Matrix Criteria',
      mracCriteria: [
        { label: 'Formative relevance', weight: '25%' },
        { label: 'Evidence quality', weight: '25%' },
        { label: 'Potential impact', weight: '20%' },
        { label: 'Curriculum complementation', weight: '15%' },
        { label: 'Pedagogical potential', weight: '10%' },
        { label: 'Timeliness', weight: '5%' },
      ],
      concepts: [
        {
          code: 'MRAC · ALIGNMENT',
          heading: 'Academic-Curriculum Relevance Matrix',
          body: 'Cross-references evidence against syllabus components and classifies links as Explicit, Partial, Implicit, Not Found, or Undetermined. Items with evidence < 2 are automatically held.',
        },
        {
          code: 'EPISTEMIC RIGOR',
          heading: 'Mandatory Separation',
          body: 'Every Study Unit explicitly separates Verified Facts from primary sources, Interpretations, and remaining Uncertainties.',
        },
        {
          code: 'OPEN QUEUE',
          heading: 'Radical Briefs Transparency',
          body: 'Every AI-generated item first enters the public Briefs section with a prominent pending badge — any visitor can inspect both generated and held items.',
        },
      ],
    },
    curation: {
      eyebrow: '03 · VOLUNTEER CURATOR PROGRAM',
      title: 'Academic curation led by the university community.',
      subtitle:
        'Any user may apply to become a volunteer curator (subject to Central Hub or university admin approval) — bringing together fellows, student societies, graduate researchers, faculty, and alumni.',
      antiAbuseTitle: 'Anti-Abuse Guard & Auditable Certificate',
      antiAbuseBody:
        'The 30-minute complementary activity credit per validated Study Unit is only issued after completing the full source and syllabus verification checklist, producing an auditable public transcript.',
    },
    profiles: {
      eyebrow: '04 · PROFILES & PERMISSIONS',
      title: 'One platform, six well-defined roles.',
      subtitle:
        'On first access you choose your usage perspective — yet all institutional permissions are strictly enforced on the backend by verified affiliation.',
      items: [
        {
          name: 'Visitor',
          tag: 'Public access',
          description:
            'Explores the institutional portal, learns about the open architecture, and can create a free account or try the interactive Demo Mode.',
          backendRule: 'Read-only public landing; account creation required to participate in the platform.',
        },
        {
          name: 'Self-Learner',
          tag: 'Independent study',
          description:
            'Customizes the feed by areas of interest, stars useful Study Units, and runs custom Editorial Engines (via self-hosted or Cloud).',
          backendRule: 'Private data isolated per account; zero access to external organizations.',
        },
        {
          name: 'Student',
          tag: 'Classes & Degree',
          description:
            'Filters by degree and courses, joins classes via invite, discusses Study Units with cited sources, and can apply to become a Curator.',
          backendRule: 'Scope restricted to enrolled classes and approved organization memberships.',
        },
        {
          name: 'Faculty',
          tag: 'Pedagogical autonomy',
          description:
            'Optionally links to a university, uploads syllabi, creates classes, shares Study Units or external references, posts materials, and moderates discussions.',
          backendRule: 'Faculty permissions verified by institutional membership on the backend.',
        },
        {
          name: 'Volunteer Curator',
          tag: '30 min / unit',
          description:
            'Reviews the curation queue for assigned areas, completes verification checklists, publishes Study Units, submits Community engines, and earns auditable 30-min certificates.',
          backendRule: 'Requires admin approval and completed checklist logged in the audit trail.',
        },
        {
          name: 'Admin (University / Hub)',
          tag: 'Governance',
          description:
            'University Admins manage programs, syllabi, approve faculty engines, and track API costs. Central Hub Admins approve curators, validate community engines, and moderate connected instances.',
          backendRule: 'Immutable audit trail for every administrative and membership change.',
        },
      ],
    },
    audit: {
      eyebrow: '05 · TRACEABILITY, LOGS & OPEN AUDIT',
      title: 'Every Study Unit includes a complete, open audit trail.',
      subtitle:
        'Editorial transparency requires that any faculty member, student, or external auditor can trace where every claim came from, which prompt ran, and who approved publication.',
      pillars: [
        {
          code: 'IMMUTABLE LOG',
          heading: 'Full Decision History',
          body: 'Every pipeline stage logs timestamps, AI model, prompt version, MRAC score, and all human actions (approval, edit, or suspension with justification).',
        },
        {
          code: 'OPEN PORTABILITY',
          heading: 'JSON, Markdown & GitHub Export',
          body: 'Export and import complete Editorial Engine configurations across institutions, or archive open-format audit bundles directly on GitHub.',
        },
        {
          code: 'PRIVACY BOUNDARY',
          heading: 'Public Audit without Personal Data',
          body: 'Public logs expose only sources, excerpts, scores, and volunteer curation. Student records, API keys, and private documents never enter exportable logs.',
        },
      ],
      logTitle: 'Sample Public Audit Record (Study Unit #EU-2026-0418)',
      scopeFooterNote:
        'Institutional scope preserved: Ementaris does not record grades, track attendance, enforce official calendars, or replace official academic systems.',
    },
    ctaFinal: {
      title: 'Explore the 5 active areas or deploy at your institution.',
      btnDemo: 'Open Interactive Demo',
      btnGithub: 'Download Code (Self-Hosted)',
      btnSpec: 'View API & OpenAPI',
    },
    noticeModal: {
      badge: 'Incremental Build · Upcoming Phases',
      demoTitle: 'Interactive Demo (Phase 11)',
      demoBody:
        'The 4-perspective isolated demo persisted in PostgreSQL is scheduled for Phase 11 of the official roadmap. Currently the foundation (Phase 0) and full institutional Landing Page are live.',
      authTitle: 'Authentication & Spaces (Phase 1)',
      authBody:
        'Real registration, login, email verification, and revocable sessions operate with strict backend isolation.',
    },
    footer: {
      brandLine:
        'Ementaris Platform — Open source (Apache 2.0) for curriculum updates and AI-assisted complementary learning.',
      lgpdLine: 'Compliant with Brazilian Data Protection Law (LGPD — Law No. 13.709/2018).',
    },
  },
};

export function getDictionary(locale: Locale): TranslationDictionary {
  return dictionaries[locale] ?? dictionaries.pt;
}
