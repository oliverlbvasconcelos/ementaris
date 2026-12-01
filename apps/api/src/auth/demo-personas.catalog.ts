import type {
  CollaboratorStatus,
  DemoPersonaKey,
  DemoPersonaSummary,
  Perspective,
} from '@ementaris/types';

export interface DemoPersonaBlueprint {
  personaKey: DemoPersonaKey;
  shortLabel: string;
  fullName: string;
  initials: string;
  email: string;
  username: string;
  perspective: Perspective;
  roleLabel: string;
  institutionName: string | null;
  courseOrArea: string;
  headline: string;
  bio: string;
  interests: string[];
  isHubAdmin: boolean;
  collaboratorStatus: CollaboratorStatus;
  collaboratorAreas: string[];
  lattesUrl: string | null;
  githubUrl: string | null;
  linkedinUrl: string | null;
  orcidUrl: string | null;
  orgRole: 'ADMIN' | 'FACULTY' | 'STUDENT' | null;
  summary: DemoPersonaSummary;
}

export const DEMO_PERSONA_KEYS: DemoPersonaKey[] = [
  'demo_estudante',
  'demo_colaborador',
  'demo_docente',
  'demo_admin_ies',
  'demo_admin_hub',
  'demo_autodidata',
];

export const DEMO_PERSONA_CATALOG: Record<DemoPersonaKey, DemoPersonaBlueprint> = {
  demo_autodidata: {
    personaKey: 'demo_autodidata',
    shortLabel: 'Autodidata',
    fullName: 'Mariana Mendes',
    initials: 'MM',
    email: 'mariana.autodidata@demo.ementaris.org',
    username: 'mariana-mendes-demo',
    perspective: 'SELF_LEARNER',
    roleLabel: 'Autodidata',
    institutionName: null,
    courseOrArea: 'Ciência de Dados e Políticas Públicas',
    headline: 'Autodidata em Ciência de Dados e Políticas Públicas',
    bio: 'Analista independente que acompanha pesquisas abertas em Ciência de Dados, Inteligência Artificial aplicada e governança pública para manter estudos atualizados.',
    interests: ['tecnologia-da-informacao', 'administracao'],
    isHubAdmin: false,
    collaboratorStatus: 'NONE',
    collaboratorAreas: [],
    lattesUrl: null,
    githubUrl: 'https://github.com/mariana-mendes-demo',
    linkedinUrl: 'https://www.linkedin.com/in/mariana-mendes-demo',
    orcidUrl: null,
    orgRole: null,
    summary: {
      shortLabel: 'Autodidata',
      roleTitle: 'Aprendiz Autodidata (Sem Vínculo Institucional)',
      academicAffiliation: 'Estudo independente — Ciência de Dados e Políticas Públicas',
      description:
        'Perfil aberto focado em leitura do Feed Editorial, exploração do catálogo público e acompanhamento da fila transparente de rascunhos. Não possui privilégios de aprovação editorial ou gestão de turmas.',
      activePermissions: [
        'Ler Unidades de Estudo publicadas e marcar estrelas no Feed Editorial',
        'Explorar catálogo público de áreas, fontes científicas e perfis',
        'Visualizar a fila aberta de rascunhos e candidatar-se a Colaborador/Curador',
        'Testar rascunhos e motores pessoais no Estúdio Editorial',
      ],
      recommendedActions: [
        {
          label: 'Explorar o Feed Editorial',
          route: '/feed',
          hint: 'Filtre por Tecnologia da Informação ou Administração e abra uma Unidade com diff de curadoria.',
        },
        {
          label: 'Inspecionar a Fila de Rascunhos',
          route: '/rascunhos',
          hint: 'Veja como rascunhos de IA ficam aguardando revisão humana e o banner de candidatura a colaborador.',
        },
        {
          label: 'Navegar pelo Catálogo Aberto',
          route: '/explorar',
          hint: 'Conheça instituições e-MEC, motores comunitários e fontes indexadas.',
        },
      ],
      defaultRoute: '/feed',
    },
  },
  demo_estudante: {
    personaKey: 'demo_estudante',
    shortLabel: 'Estudante',
    fullName: 'Lucas Oliveira',
    initials: 'LO',
    email: 'lucas.estudante@demo.ementaris.org',
    username: 'lucas-oliveira-demo',
    perspective: 'STUDENT',
    roleLabel: 'Estudante de Graduação',
    institutionName: 'Universidade Federal do Ceará (UFC)',
    courseOrArea: 'Sistemas de Informação',
    headline: 'Graduando em Sistemas de Informação — UFC',
    bio: 'Estudante de graduação na Universidade Federal do Ceará (UFC), matriculado em turmas com ementas oficiais e-MEC e participante de debates sobre engenharia de software e inovação digital.',
    interests: ['tecnologia-da-informacao', 'administracao'],
    isHubAdmin: false,
    collaboratorStatus: 'NONE',
    collaboratorAreas: [],
    lattesUrl: null,
    githubUrl: 'https://github.com/lucas-oliveira-ufc-demo',
    linkedinUrl: 'https://www.linkedin.com/in/lucas-oliveira-ufc-demo',
    orcidUrl: null,
    orgRole: 'STUDENT',
    summary: {
      shortLabel: 'Estudante',
      roleTitle: 'Estudante de Graduação (Vinculado à UFC)',
      academicAffiliation: 'Universidade Federal do Ceará (UFC) — Sistemas de Informação',
      description:
        'Perfil discente matriculado em turmas reais vinculadas ao cadastro oficial e-MEC. Permite acompanhar Unidades de Estudo recomendadas pelo docente e participar de debates pedagógicos.',
      activePermissions: [
        'Acessar Minhas Turmas vinculadas à UFC e referências curriculares e-MEC',
        'Comentar e debater Unidades de Estudo compartilhadas nas turmas',
        'Visualizar Feed Editorial, Rascunhos e Comunidade',
        'Candidatar-se a Colaborador/Curador para acumular horas complementares certificadas',
      ],
      recommendedActions: [
        {
          label: 'Abrir Minhas Turmas',
          route: '/turmas',
          hint: 'Veja as 2 turmas da UFC (2026.2) com Unidades vinculadas e comentários pedagógicos.',
        },
        {
          label: 'Ler Unidades do Feed',
          route: '/feed',
          hint: 'Abra uma Unidade publicada e confira as fontes primárias verificadas e a atividade prática.',
        },
        {
          label: 'Ver Perfil e Trilha',
          route: '/perfil',
          hint: 'Confira o vínculo institucional com a UFC e áreas de interesse.',
        },
      ],
      defaultRoute: '/feed',
    },
  },
  demo_colaborador: {
    personaKey: 'demo_colaborador',
    shortLabel: 'Colaborador Voluntário',
    fullName: 'Beatriz Costa (Curadora Demo)',
    initials: 'BC',
    email: 'colaborador@demo.ementaris.org',
    username: 'beatriz-colaboradora-demo',
    perspective: 'COLLABORATOR',
    roleLabel: 'Colaborador Voluntário (Curador)',
    institutionName: 'Universidade Federal do Ceará (UFC)',
    courseOrArea: 'Curadoria Epistêmica Multidisciplinar',
    headline: 'Colaboradora Voluntária Habilitada — Curadoria Humana & Certificação',
    bio: 'Curadora voluntária aprovada na Plataforma Ementaris. Revisa rascunhos gerados por IA na Bancada de Curadoria, valida fontes primárias verificáveis (DOI/URI), registra notas metodológicas e acumula horas complementares certificadas.',
    interests: [
      'tecnologia-da-informacao',
      'administracao',
      'direito',
      'medicina',
      'jornalismo',
    ],
    isHubAdmin: false,
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: [
      'tecnologia-da-informacao',
      'administracao',
      'direito',
      'medicina',
      'jornalismo',
    ],
    lattesUrl: 'http://lattes.cnpq.br/2244668800113355',
    githubUrl: 'https://github.com/beatriz-colaboradora-demo',
    linkedinUrl: 'https://www.linkedin.com/in/beatriz-colaboradora-demo',
    orcidUrl: 'https://orcid.org/0000-0002-3109-8842',
    orgRole: null,
    summary: {
      shortLabel: 'Colaborador Voluntário',
      roleTitle: 'Colaborador Voluntário Habilitado (Curador Aprovado)',
      academicAffiliation: 'Rede Aberta de Curadoria Ementaris — UFC / Comunidade',
      description:
        'Perfil dedicado à curadoria humana (Human-in-the-Loop). Possui selo de curador aprovado, horas complementares acumuladas e acesso integral à Fila e Bancada de Curadoria com registro de diff e certificação auditável.',
      activePermissions: [
        'Acesso total à Fila de Trabalho de Curadoria e Bancada de Edição Completa',
        'Editar texto, adicionar Nota Metodológica do Curador e publicar Unidades no Feed',
        'Acumular +30 min (0,5h) por Unidade aprovada com extrato e hash verificável',
        'Visualizar Feed Editorial, Rascunhos, Catálogo e Estúdio Editorial',
      ],
      recommendedActions: [
        {
          label: 'Abrir Bancada de Curadoria',
          route: '/estudio-editorial/curadoria',
          hint: 'Escolha um rascunho pendente, faça edições no texto, marque o checklist e publique com diff.',
        },
        {
          label: 'Conferir Extrato de Horas',
          route: '/perfil',
          hint: 'Veja seus créditos nominais, horas acumuladas e código hash verificável de certificação.',
        },
        {
          label: 'Inspecionar Rascunhos Abertos',
          route: '/rascunhos',
          hint: 'Veja a fila em cards quadrados com atalho direto para revisar e curar.',
        },
      ],
      defaultRoute: '/estudio-editorial/curadoria',
    },
  },
  demo_docente: {
    personaKey: 'demo_docente',
    shortLabel: 'Docente',
    fullName: 'Prof. Dr. Carlos Eduardo Nogueira',
    initials: 'CN',
    email: 'carlos.docente@demo.ementaris.org',
    username: 'prof-carlos-nogueira-demo',
    perspective: 'FACULTY',
    roleLabel: 'Docente & Curador',
    institutionName: 'Universidade Federal do Ceará (UFC)',
    courseOrArea: 'Sistemas de Informação',
    headline: 'Docente Titular & Pesquisador em Engenharia de Software — UFC',
    bio: 'Professor Doutor vinculado à Universidade Federal do Ceará (UFC). Coordena turmas de Engenharia de Software e Gestão da Inovação, mantém Motores Editoriais e atua como curador habilitado em Tecnologia da Informação e Administração.',
    interests: ['tecnologia-da-informacao', 'administracao'],
    isHubAdmin: false,
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: ['tecnologia-da-informacao', 'administracao'],
    lattesUrl: 'http://lattes.cnpq.br/1029384756102938',
    githubUrl: 'https://github.com/prof-carlos-nogueira-demo',
    linkedinUrl: 'https://www.linkedin.com/in/carlos-eduardo-nogueira-ufc',
    orcidUrl: 'https://orcid.org/0000-0002-1825-0097',
    orgRole: 'FACULTY',
    summary: {
      shortLabel: 'Docente',
      roleTitle: 'Docente Titular & Curador Habilitado (UFC)',
      academicAffiliation: 'Universidade Federal do Ceará (UFC) — Departamento de Computação / SI',
      description:
        'Perfil docente completo com autonomia pedagógica para gerir turmas vinculadas ao e-MEC, criar e observar Motores Editoriais (4 workers) e realizar curadoria humana na Bancada com registro de diff e crédito nominal.',
      activePermissions: [
        'Criar e gerenciar Motores Editoriais e inspecionar os 4 workers no Kanban',
        'Acessar a Bancada de Curadoria, editar texto completo e aprovar rascunhos com diff',
        'Gerenciar turmas na UFC, compartilhar Unidades e mediar debates com estudantes',
        'Emitir extrato auditável de horas complementares com hash público verificável',
      ],
      recommendedActions: [
        {
          label: 'Abrir Estúdio Editorial > Motores',
          route: '/estudio-editorial',
          hint: 'Inspecione o Observatório de IA e Engenharia de Software e abra o Kanban dos 4 workers.',
        },
        {
          label: 'Testar Bancada de Curadoria',
          route: '/estudio-editorial/curadoria',
          hint: 'Abra um rascunho pendente, faça edições no texto, adicione nota do curador e publique.',
        },
        {
          label: 'Gerenciar Minhas Turmas',
          route: '/turmas',
          hint: 'Veja as turmas 2026.2 vinculadas à UFC e as Unidades recomendadas aos alunos.',
        },
      ],
      defaultRoute: '/turmas',
    },
  },
  demo_admin_ies: {
    personaKey: 'demo_admin_ies',
    shortLabel: 'Admin IES',
    fullName: 'Profa. Dra. Helena Vasconcelos',
    initials: 'HV',
    email: 'helena.adminies@demo.ementaris.org',
    username: 'profa-helena-vasconcelos-demo',
    perspective: 'ADMIN',
    roleLabel: 'Admin de Universidade',
    institutionName: 'Universidade Federal do Ceará (UFC)',
    courseOrArea: 'Coordenação de Inovação Curricular',
    headline: 'Coordenadora de Inovação Curricular & Admin Institucional — UFC',
    bio: 'Gestora acadêmica da Universidade Federal do Ceará (UFC) responsável pela governança de PPCs, matrizes curriculares e-MEC, pesos MRAC institucionais e homologação de docentes e curadores da instituição.',
    interests: ['administracao', 'tecnologia-da-informacao', 'direito'],
    isHubAdmin: false,
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: ['administracao', 'tecnologia-da-informacao'],
    lattesUrl: 'http://lattes.cnpq.br/5647382910564738',
    githubUrl: null,
    linkedinUrl: 'https://www.linkedin.com/in/helena-vasconcelos-ufc',
    orcidUrl: 'https://orcid.org/0000-0001-5109-3700',
    orgRole: 'ADMIN',
    summary: {
      shortLabel: 'Admin IES',
      roleTitle: 'Administração Universitária (UFC)',
      academicAffiliation: 'Universidade Federal do Ceará (UFC) — Pró-Reitoria de Graduação / Inovação',
      description:
        'Perfil de gestão institucional com acesso ao painel da universidade: vínculos acadêmicos, cursos e matriz curricular e-MEC, PPCs, documentos oficiais e governança MRAC dos motores da instituição.',
      activePermissions: [
        'Administrar perfil institucional, vínculos e solicitações da UFC',
        'Gerenciar cursos, matrizes curriculares e-MEC e importação de PPCs',
        'Configurar governança MRAC e acompanhar Motores Editoriais da instituição',
        'Revisar e aprovar rascunhos na Bancada de Curadoria',
      ],
      recommendedActions: [
        {
          label: 'Abrir Painel da Universidade',
          route: '/gestao/instituicao',
          hint: 'Visualize a estrutura da UFC, membros ativos e nota de soberania LGPD.',
        },
        {
          label: 'Ver Governança MRAC & Motores',
          route: '/gestao/governanca-academica',
          hint: 'Acompanhe o Radar de Governança, Inovação e Gestão Pública e pesos MRAC.',
        },
        {
          label: 'Inspecionar Cursos & Matriz',
          route: '/gestao/cursos',
          hint: 'Explore cursos e componentes curriculares vinculados ao cadastro oficial.',
        },
      ],
      defaultRoute: '/gestao/instituicao',
    },
  },
  demo_admin_hub: {
    personaKey: 'demo_admin_hub',
    shortLabel: 'Admin Hub',
    fullName: 'Rafael Alencar',
    initials: 'RA',
    email: 'rafael.adminhub@demo.ementaris.org',
    username: 'rafael-alencar-hub-demo',
    perspective: 'HUB_ADMIN',
    roleLabel: 'Admin do Hub Central',
    institutionName: 'Hub Central Ementaris',
    courseOrArea: 'Governança Global e Federação Open-Core',
    headline: 'Administrador do Hub Central Ementaris',
    bio: 'Responsável pela governança global do ecossistema Ementaris, observabilidade de Motores Editoriais da Comunidade, homologação de curadores, sincronização oficial e-MEC e monitoramento da rede federada.',
    interests: ['tecnologia-da-informacao', 'administracao', 'direito', 'medicina', 'jornalismo'],
    isHubAdmin: true,
    collaboratorStatus: 'APPROVED',
    collaboratorAreas: [
      'tecnologia-da-informacao',
      'administracao',
      'direito',
      'medicina',
      'jornalismo',
    ],
    lattesUrl: 'http://lattes.cnpq.br/9081726354908172',
    githubUrl: 'https://github.com/rafael-alencar-ementaris-demo',
    linkedinUrl: 'https://www.linkedin.com/in/rafael-alencar-ementaris',
    orcidUrl: 'https://orcid.org/0000-0003-4421-9012',
    orgRole: null,
    summary: {
      shortLabel: 'Admin Hub',
      roleTitle: 'Superadmin do Hub Central (Leitura Segura no Modo Demo)',
      academicAffiliation: 'Hub Central Ementaris — Governança Aberta (Apache 2.0)',
      description:
        'Visão executiva completa de toda a plataforma: observabilidade de motores, ranking de curadores, catálogo oficial e-MEC, rede federada e infraestrutura. Ações destrutivas ou de chaves de API são bloqueadas por segurança no Modo Demonstração.',
      activePermissions: [
        'Inspecionar Painel Superadmin global, métricas de cobertura e logs auditáveis',
        'Visualizar gestão de Motores Oficiais, fila da Comunidade e Curadoria global',
        'Explorar Catálogo e-MEC, Usuários & Papéis e Rede Federada',
        'Proteção ativa (403): chaves de API, SMTP/Resend, senhas e exclusões globais são bloqueadas no modo demo',
      ],
      recommendedActions: [
        {
          label: 'Abrir Painel Superadmin',
          route: '/gestao/visao-geral',
          hint: 'Veja métricas executivas reais do ecossistema populado pelo pipeline.',
        },
        {
          label: 'Inspecionar Rede & Federação',
          route: '/gestao/federacao',
          hint: 'Confira a arquitetura Open-Core Hub vs. Self-Hosted e a conformidade LGPD.',
        },
        {
          label: 'Ver Gestão de Motores Globais',
          route: '/gestao/motores',
          hint: 'Acompanhe os 5 motores reais executados e a observabilidade de workers.',
        },
      ],
      defaultRoute: '/gestao/visao-geral',
    },
  },
};

export function isValidDemoPersonaKey(value: string | undefined | null): value is DemoPersonaKey {
  if (!value) return false;
  return (DEMO_PERSONA_KEYS as string[]).includes(value);
}
