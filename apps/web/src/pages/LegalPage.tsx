import { ArrowLeft, Cookie, FileText, ShieldCheck } from 'lucide-react';
import type { Locale } from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { PolarisMark } from '../components/EditorialDiagrams';

export type LegalDocType = 'terms' | 'privacy' | 'cookies';

interface LegalPageProps {
  doc: LegalDocType;
  locale: Locale;
  onSelectDoc: (doc: LegalDocType) => void;
  onBack: () => void;
}

const LAST_UPDATED_PT = '29 de novembro de 2026';
const LAST_UPDATED_EN = 'November 29, 2026';

export function LegalPage({ doc, locale, onSelectDoc, onBack }: LegalPageProps) {
  const isPt = locale === 'pt';

  const tabs: Array<{ id: LegalDocType; pt: string; en: string; Icon: typeof FileText }> = [
    { id: 'terms', pt: 'Termos de Uso', en: 'Terms of Use', Icon: FileText },
    { id: 'privacy', pt: 'Política de Privacidade', en: 'Privacy Policy', Icon: ShieldCheck },
    { id: 'cookies', pt: 'Política de Cookies', en: 'Cookie Policy', Icon: Cookie },
  ];

  return (
    <div className="em-page" style={{ minHeight: '100vh' }}>
      <header className="em-header">
        <div className="em-container em-header-inner">
          <button
            type="button"
            className="em-brand-link"
            style={{ background: 'transparent', border: 'none', cursor: 'pointer' }}
            onClick={onBack}
          >
            <PolarisMark />
            <span className="em-brand-name">Ementaris</span>
          </button>

          <Button variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft size={14} />
            {isPt ? 'Voltar à plataforma' : 'Back to platform'}
          </Button>
        </div>
      </header>

      <main className="em-container" style={{ padding: '2.5rem 1.5rem 4rem', maxWidth: '900px' }}>
        <div className="em-stack-lg">
          <div>
            <p className="em-eyebrow">{isPt ? 'DOCUMENTAÇÃO LEGAL & LGPD' : 'LEGAL DOCUMENTATION'}</p>
            <h1 className="em-section-title" style={{ marginBottom: '0.5rem' }}>
              {doc === 'terms'
                ? isPt
                  ? 'Termos de Uso da Plataforma Ementaris'
                  : 'Ementaris Terms of Use'
                : doc === 'privacy'
                  ? isPt
                    ? 'Política de Privacidade e Proteção de Dados (LGPD)'
                    : 'Privacy & Data Protection Policy'
                  : isPt
                    ? 'Política de Cookies e Armazenamento Local'
                    : 'Cookie & Local Storage Policy'}
            </h1>
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <Badge tone="neutral" mono>
                v2026.11
              </Badge>
              <span style={{ fontSize: '0.85rem', color: 'var(--em-text-muted)' }}>
                {isPt ? `Última atualização: ${LAST_UPDATED_PT}` : `Last updated: ${LAST_UPDATED_EN}`}
              </span>
            </div>
          </div>

          <div className="em-tabs" role="tablist" aria-label={isPt ? 'Documentos legais' : 'Legal documents'}>
            {tabs.map(({ id, pt, en, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={doc === id}
                className={`em-tab ${doc === id ? 'em-tab--active' : ''}`}
                onClick={() => onSelectDoc(id)}
              >
                <Icon size={15} />
                {isPt ? pt : en}
              </button>
            ))}
          </div>

          <Card padding="lg">
            {doc === 'terms' && <TermsContent isPt={isPt} />}
            {doc === 'privacy' && <PrivacyContent isPt={isPt} />}
            {doc === 'cookies' && <CookiesContent isPt={isPt} />}
          </Card>
        </div>
      </main>
    </div>
  );
}

function TermsContent({ isPt }: { isPt: boolean }) {
  if (!isPt) {
    return (
      <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>1. Acceptance and Scope</h2>
          <p style={{ margin: 0 }}>
            By creating an account or using the Ementaris platform, you agree to these Terms of Use, our Privacy
            Policy, and our Cookie Policy. Ementaris is an open-source academic platform licensed under the{' '}
            <strong>Apache License 2.0</strong>, designed to serve as an open compass between emerging science and
            university curricula through evidence-based editorial engines, automated primary source ingestion, and
            rigorous human-in-the-loop curation of Study Units.
          </p>
        </section>

        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
            2. Faculty Autonomy and Non-Substitution of Official Curricula
          </h2>
          <p style={{ margin: 0 }}>
            Study Units and editorial findings provided by Ementaris are strictly advisory, complementary, and educational.
            They do not replace official Pedagogical Course Projects (PPCs) approved by university collegiate bodies, do
            not alter academic calendars, do not record student grades or attendance, and strictly safeguard academic
            freedom and faculty autonomy guaranteed by applicable legislation.
          </p>
        </section>

        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>3. Accounts and Public Profiles</h2>
          <p style={{ margin: 0 }}>
            Access to public platform resources (editorial feed, official e-MEC university directory, published study
            units, and open audit logs) does not require authentication. Creating an account allows bookmarking units,
            building custom editorial engines, joining university classes, or applying as a volunteer curator. You are
            responsible for maintaining the confidentiality of your credentials and the accuracy of provided information.
            Institutional profiles may only be administered by authorized institutional representatives.
          </p>
        </section>

        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
            4. Epistemic Rigor, Traceability and Human Curation (MRAC)
          </h2>
          <p style={{ margin: 0 }}>
            Ementaris operates under a strict Human-in-the-Loop paradigm. All AI-assisted drafts enter the public Drafts
            queue with an explicit pending status and require human verification before publication. Users and curators
            must never fabricate primary citations, hallucinate persistent identifiers (DOI, URN LexML, PMID), or bypass
            MRAC evaluation thresholds. Every editorial transition is immutably recorded in open audit logs.
          </p>
        </section>

        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
            5. Intellectual Property and Open Licensing
          </h2>
          <p style={{ margin: 0 }}>
            <strong>Platform Software:</strong> The Ementaris software and source code are released under the{' '}
            <strong>Apache License, Version 2.0</strong>.<br />
            <strong>Open Educational Resources:</strong> Study Units, community engine templates, and editorial summaries
            generated on the platform are shared under the{' '}
            <strong>Creative Commons Attribution 4.0 International license (CC BY 4.0)</strong>, requiring explicit
            attribution to the authors, volunteer curators, affiliated institutions, and cited primary sources.<br />
            <strong>Primary Sources:</strong> Primary scientific literature, legal statutes, and public datasets are
            indexed and referenced according to academic fair use, citation norms, and individual repository licenses.
          </p>
        </section>

        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>6. Suspension and Updates</h2>
          <p style={{ margin: 0 }}>
            Accounts or content violating academic integrity, privacy rules, or applicable law may be suspended. Material
            changes to these terms will be communicated with a revised version and effective date.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>1. Aceitação e Escopo</h2>
        <p style={{ margin: 0 }}>
          Ao criar uma conta ou utilizar a Plataforma Ementaris, você concorda integralmente com estes Termos de Uso,
          com a Política de Privacidade e com a Política de Cookies. A Ementaris é uma plataforma acadêmica de código
          aberto (licenciada sob a <strong>Apache License 2.0</strong>) voltada a atuar como bússola aberta entre a ciência
          emergente e o currículo universitário, viabilizando a atualização curricular contínua por meio de motores editoriais
          automatizados e curadoria humana (Human-in-the-Loop) de Unidades de Estudo baseadas em fontes primárias verificáveis.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          2. Autonomia Docente e Não Substituição do PPC Oficial
        </h2>
        <p style={{ margin: 0 }}>
          As Unidades de Estudo, mapeamentos de relevância acadêmica (MRAC) e sugestões geradas pela Ementaris possuem
          caráter estritamente complementar, consultivo e informativo. Elas não substituem os Projetos Pedagógicos de Curso
          (PPCs) aprovados pelos colegiados das instituições de ensino superior, não alteram o calendário acadêmico oficial,
          não lançam notas ou frequência e não restringem a liberdade de cátedra e a autonomia docente asseguradas pelo
          art. 206, II da Constituição Federal e pela Lei de Diretrizes e Bases da Educação Nacional (Lei nº 9.394/1996).
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          3. Cadastro, Contas e Perfis Públicos
        </h2>
        <p style={{ margin: 0 }}>
          O acesso aos recursos públicos da Ementaris (feed editorial, catálogo de instituições e-MEC, unidades de estudo
          publicadas e logs públicos de auditoria) independe de cadastro. O cadastro voluntário permite salvar unidades favoritas,
          criar e personalizar motores editoriais, vincular turmas acadêmicas ou candidatar-se ao programa de curadoria voluntária.
          Você é responsável pela veracidade das informações fornecidas e pela guarda segura de suas credenciais. Perfis
          institucionais somente podem ser administrados por representantes autorizados pela respectiva instituição de ensino.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          4. Rigor Epistêmico, Rastreabilidade e Curadoria Humana (MRAC)
        </h2>
        <p style={{ margin: 0 }}>
          Todo material coletado e sintetizado com apoio de Inteligência Artificial ingressa obrigatoriamente na fila pública de
          Rascunhos com selo explícito de pendência e só é publicado no Feed Editorial após revisão humana auditável por curador
          aprovado. A plataforma distingue formalmente autoria e curadoria. É terminantemente proibido fabricar citações, forjar
          identificadores persistentes (DOI, URN LexML, PMID), fraudar checklists do método MRAC ou contornar as pontuações mínimas
          de relevância e evidência. Cada decisão editorial é registrada em trilha de auditoria aberta e imutável.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          5. Propriedade Intelectual e Licenciamento Aberto
        </h2>
        <p style={{ margin: 0 }}>
          <strong>Software da Plataforma:</strong> O código-fonte da Ementaris é distribuído sob a licença de software livre e
          código aberto <strong>Apache License, Version 2.0</strong>.<br />
          <strong>Recursos Educacionais Abertos (REA):</strong> As Unidades de Estudo, matrizes de competência e modelos de motores
          gerados e compartilhados na plataforma são disponibilizados sob a licença{' '}
          <strong>Creative Commons Atribuição 4.0 Internacional (CC BY 4.0)</strong>, assegurando livre compartilhamento e adaptação,
          desde que preservada a atribuição nominal aos autores, curadores, instituições vinculadas e fontes primárias.<br />
          <strong>Fontes Primárias:</strong> As legislações, artigos científicos e conjuntos de dados abertos indexados pela
          plataforma respeitam os direitos autorais e termos de uso de seus respectivos repositórios originais (Scielo, OpenAlex,
          LexML, Portal de Dados Abertos, etc.), atuando a Ementaris dentro dos limites do direito de citação e acesso público à informação.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          6. Moderação, Disponibilidade e Atualizações
        </h2>
        <p style={{ margin: 0 }}>
          A administração da instância poderá suspender conteúdos ou contas que violem estes Termos, fraudem verificações
          editoriais ou infrinjam a legislação vigente. Alterações materiais nestes Termos serão comunicadas na plataforma com
          indicação de nova versão e data de vigência.
        </p>
      </section>
    </div>
  );
}

function PrivacyContent({ isPt }: { isPt: boolean }) {
  if (!isPt) {
    return (
      <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>1. Data We Collect</h2>
          <p style={{ margin: 0 }}>
            We collect only the data necessary to operate your account and academic features: full name, email address,
            hashed password, language preference, public profile details you choose to provide (biography, photo,
            academic links, areas of interest), institutional memberships, and audit records of editorial actions.
          </p>
        </section>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>2. Privacy Controls</h2>
          <p style={{ margin: 0 }}>
            Private account data (email address, authentication credentials, active sessions, internal identifiers) is
            never exposed publicly. You may set your personal profile to private or hide specific fields at any time in
            Settings. Private profiles are excluded from public pages and Explore search results.
          </p>
        </section>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>3. LGPD Rights</h2>
          <p style={{ margin: 0 }}>
            Under the Brazilian General Data Protection Law (LGPD — Law No. 13.709/2018), you have the right to access,
            correct, restrict visibility of, export, or request deletion/anonymization of your personal data, subject to
            legal and academic audit retention obligations.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          1. Compromisso com a LGPD (Lei nº 13.709/2018)
        </h2>
        <p style={{ margin: 0 }}>
          A Ementaris trata dados pessoais em conformidade com a Lei Geral de Proteção de Dados Pessoais (LGPD),
          adotando os princípios de finalidade, adequação, necessidade, transparência e segurança. Em implantações
          self-hosted, a instituição operadora atua como controladora dos dados da sua instância.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>2. Dados Coletados e Finalidade</h2>
        <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
          <li>
            <strong>Dados de conta:</strong> nome completo, e-mail, senha armazenada exclusivamente em hash criptográfico
            e registro de aceite dos termos.
          </li>
          <li>
            <strong>Dados de perfil público (opcionais):</strong> identificador público (slug), foto de perfil,
            biografia, curso/área de atuação, interesses acadêmicos e links profissionais (Lattes, GitHub, LinkedIn).
          </li>
          <li>
            <strong>Dados acadêmicos e editoriais:</strong> vínculos institucionais, motores editoriais, autoria e
            curadoria de Unidades de Estudo, comentários e logs de auditoria.
          </li>
          <li>
            <strong>Dados técnicos de sessão:</strong> endereço IP parcial/origem, User-Agent e validade do token de
            sessão para segurança e revogação de acessos.
          </li>
        </ul>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          3. Visibilidade Pública e Proteção de Dados Privados
        </h2>
        <p style={{ margin: 0 }}>
          E-mail privado, credenciais de autenticação, tokens de sessão e identificadores internos nunca são exibidos em
          páginas públicas ou endpoints de descoberta. Você pode ativar ou desativar a visibilidade pública do seu
          perfil e de campos específicos a qualquer momento em Configurações. Perfis privados não aparecem no Explorar.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>4. Direitos do Titular</h2>
        <p style={{ margin: 0 }}>
          Você pode acessar e corrigir seus dados diretamente nas configurações da conta, revogar sessões ativas,
          ajustar a visibilidade pública de suas informações e solicitar a desativação da conta respeitando as regras de
          integridade e auditoria acadêmica aplicáveis.
        </p>
      </section>
    </div>
  );
}

function CookiesContent({ isPt }: { isPt: boolean }) {
  if (!isPt) {
    return (
      <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>1. Essential Cookies Only</h2>
          <p style={{ margin: 0 }}>
            Ementaris uses strictly necessary cookies and local browser storage to keep you signed in securely and
            remember interface preferences. We do not use third-party advertising trackers or cross-site behavioral
            cookies.
          </p>
        </section>
        <section>
          <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>2. Technologies Used</h2>
          <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
            <li>
              <code>ementaris_session</code> (HttpOnly, SameSite=Lax cookie): authenticates your active session securely
              without exposing tokens to browser scripts.
            </li>
            <li>
              <code>ementaris.locale</code> (localStorage): remembers your selected interface language (PT/EN).
            </li>
            <li>
              <code>ementaris.theme</code> and <code>ementaris.sidebarCollapsed</code> (localStorage): remember your
              interface appearance and sidebar layout.
            </li>
          </ul>
        </section>
      </div>
    );
  }

  return (
    <div className="em-stack-md" style={{ lineHeight: 1.7, color: 'var(--em-text-secondary)' }}>
      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          1. Uso Estritamente Necessário de Cookies
        </h2>
        <p style={{ margin: 0 }}>
          A Plataforma Ementaris utiliza apenas cookies estritamente necessários à autenticação segura e armazenamento
          local do navegador para preferências de interface. Não utilizamos cookies de publicidade, rastreadores de
          terceiros ou perfilamento comercial entre sites.
        </p>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>
          2. Cookies e Chaves de Armazenamento Utilizados
        </h2>
        <ul style={{ margin: 0, paddingLeft: '1.25rem' }}>
          <li>
            <code>ementaris_session</code> (Cookie <code>HttpOnly</code>, <code>SameSite=Lax</code>): mantém sua sessão
            autenticada de forma segura, inacessível a scripts JavaScript no navegador.
          </li>
          <li>
            <code>ementaris.locale</code> (localStorage): memoriza o idioma escolhido para a interface (Português ou
            Inglês).
          </li>
          <li>
            <code>ementaris.theme</code> e <code>ementaris.sidebarCollapsed</code> (localStorage): preservam o tema da
            área logada e o estado da barra lateral.
          </li>
        </ul>
      </section>

      <section>
        <h2 style={{ color: 'var(--em-text-primary)', margin: '0 0 0.5rem' }}>3. Gerenciamento</h2>
        <p style={{ margin: 0 }}>
          Você pode encerrar sua sessão e remover o cookie de autenticação a qualquer momento pelo botão &ldquo;Sair&rdquo;
          ou revogar sessões anteriores em Configurações &gt; Segurança. O bloqueio de cookies essenciais no navegador
          impedirá o login na plataforma.
        </p>
      </section>
    </div>
  );
}
