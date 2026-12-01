import { useEffect, useState, type FormEvent } from 'react';
import { Building2, Check, ChevronLeft, ChevronRight, KeyRound, Plus, Search, ShieldCheck, Users, X } from 'lucide-react';
import type {
  CatalogUniversityItem,
  Locale,
  MembershipRequestItem,
  OrganizationMemberItem,
  OrganizationRole,
  OrganizationSummary,
  OrganizationType,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { catalogApi, organizationsApi } from '../services/api';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/StateViews';
import { useToast } from '../components/ui/ToastProvider';

interface OrganizationsPageProps {
  locale: Locale;
  authToken: string;
  myOrgs: OrganizationSummary[];
  directory: OrganizationSummary[];
  activeOrg: OrganizationSummary | null;
  members: OrganizationMemberItem[];
  requests: MembershipRequestItem[];
  onSelectOrg: (orgId: string) => void;
  onRefreshOrganizations: () => Promise<void>;
  onRefreshOrgDetails: () => Promise<void>;
}

export function OrganizationsPage({
  locale,
  authToken,
  myOrgs,
  directory,
  activeOrg,
  members,
  requests,
  onSelectOrg,
  onRefreshOrganizations,
  onRefreshOrgDetails,
}: OrganizationsPageProps) {
  const isPt = locale === 'pt';
  const toast = useToast();
  const isAdmin = activeOrg?.myRole === 'ADMIN';

  const [orgName, setOrgName] = useState('');
  const [orgSlug, setOrgSlug] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('UNIVERSITY');
  const [inviteTokenInput, setInviteTokenInput] = useState('');
  const [dirSearch, setDirSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dirPage, setDirPage] = useState(1);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirTotalPages, setDirTotalPages] = useState(1);
  const [catalogOrgs, setCatalogOrgs] = useState<CatalogUniversityItem[]>([]);
  const [dirLoading, setDirLoading] = useState(false);
  const [claimOrg, setClaimOrg] = useState<{ id: string; name: string } | null>(null);
  const [claimEmail, setClaimEmail] = useState('');
  const [claimNote, setClaimNote] = useState('');
  const [busy, setBusy] = useState(false);

  const myOrgRoleMap = new Map(myOrgs.map((o) => [o.id, o.myRole]));

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(dirSearch.trim());
      setDirPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [dirSearch]);

  useEffect(() => {
    let active = true;
    setDirLoading(true);
    void catalogApi
      .listUniversities({
        q: debouncedSearch || undefined,
        page: dirPage,
        limit: 10,
      })
      .then((res) => {
        if (!active) return;
        setCatalogOrgs(res.items);
        setDirTotal(res.total);
        setDirTotalPages(res.totalPages);
      })
      .catch(() => {
        if (!active) return;
        setCatalogOrgs([]);
      })
      .finally(() => {
        if (active) setDirLoading(false);
      });
    return () => {
      active = false;
    };
  }, [debouncedSearch, dirPage]);

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');
  const displayOrgs: Array<{
    id: string;
    name: string;
    slug: string;
    subtitle: string;
    myRole: OrganizationRole | null;
  }> =
    catalogOrgs.length > 0
      ? catalogOrgs.map((u) => ({
          id: u.id,
          name: u.acronym ? `${u.acronym} — ${u.name}` : u.name,
          slug: u.slug,
          subtitle: [u.category, u.municipality, u.uf].filter(Boolean).join(' · ') || u.slug,
          myRole: myOrgRoleMap.get(u.id) ?? null,
        }))
      : (dirSearch.trim()
          ? directory.filter(
              (org) =>
                org.name.toLowerCase().includes(dirSearch.toLowerCase()) ||
                org.slug.toLowerCase().includes(dirSearch.toLowerCase()),
            )
          : directory
        ).map((org) => ({
          id: org.id,
          name: org.name,
          slug: org.slug,
          subtitle: `/${org.slug} · ${org.type}`,
          myRole: org.myRole ?? myOrgRoleMap.get(org.id) ?? null,
        }));

  async function handleSubmitClaim(e: FormEvent) {
    e.preventDefault();
    if (!claimOrg || !claimEmail.trim()) return;
    setBusy(true);
    try {
      await organizationsApi.claimUniversity(authToken, claimOrg.id, {
        institutionalEmail: claimEmail.trim(),
        requestedRole: 'ADMIN',
        documentationNote: claimNote.trim() || undefined,
      });
      toast.success(
        isPt
          ? `Reivindicação de gestão enviada para "${claimOrg.name}"! A administração do Hub Central analisará seu pedido.`
          : `Management claim submitted for "${claimOrg.name}"!`,
      );
      setClaimOrg(null);
      setClaimEmail('');
      setClaimNote('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar reivindicação.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await organizationsApi.create(authToken, {
        name: orgName.trim(),
        slug: orgSlug.trim().toLowerCase(),
        type: orgType,
      });
      setOrgName('');
      setOrgSlug('');
      onSelectOrg(created.id);
      await onRefreshOrganizations();
      toast.success(
        isPt
          ? `Organização "${created.name}" criada com papel ADMIN.`
          : `Organization "${created.name}" created as ADMIN.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRequestMembership(
    orgId: string,
    requestedRole: 'STUDENT' | 'FACULTY' | 'CURATOR',
  ) {
    setBusy(true);
    try {
      await organizationsApi.requestMembership(authToken, orgId, { requestedRole });
      await onRefreshOrganizations();
      toast.success(
        isPt ? 'Solicitação enviada ao administrador.' : 'Membership request sent to admin.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptInvite(e: FormEvent) {
    e.preventDefault();
    if (!inviteTokenInput.trim()) return;
    setBusy(true);
    try {
      const res = await organizationsApi.acceptInvitation(authToken, inviteTokenInput.trim());
      setInviteTokenInput('');
      onSelectOrg(res.organizationId);
      await onRefreshOrganizations();
      toast.success(isPt ? 'Convite aceito com sucesso.' : 'Invitation accepted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(memberId: string, role: OrganizationRole) {
    if (!activeOrg) return;
    try {
      await organizationsApi.updateMemberRole(authToken, activeOrg.id, memberId, role);
      await onRefreshOrgDetails();
      toast.success(isPt ? 'Papel atualizado.' : 'Member role updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleDecideRequest(reqId: string, decision: 'APPROVED' | 'REJECTED') {
    if (!activeOrg) return;
    try {
      await organizationsApi.decideRequest(authToken, activeOrg.id, reqId, decision);
      await onRefreshOrgDetails();
      toast.success(
        decision === 'APPROVED'
          ? isPt
            ? 'Solicitação aprovada.'
            : 'Request approved.'
          : isPt
            ? 'Solicitação recusada.'
            : 'Request rejected.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="em-stack-lg">
      <PageHeader
        title={isPt ? 'Organizações & Vínculos' : 'Organizations & Affiliations'}
        description={
          isPt
            ? 'Gerencie vínculos institucionais, solicite ingresso em universidades ou crie sua própria organização acadêmica.'
            : 'Manage institutional affiliations, request university membership, or create your own academic organization.'
        }
        meta={
          <Badge tone="green" mono>
            {myOrgs.length} {isPt ? 'vínculo(s)' : 'membership(s)'}
          </Badge>
        }
      />

      <div className="em-grid-2">
        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              <Building2 size={17} />
              {isPt ? 'Criar organização' : 'Create organization'}
            </h2>
          </div>

          <form onSubmit={(e) => void handleCreateOrg(e)} className="em-form">
            <label className="em-field">
              <span className="em-field-label">
                {isPt ? 'Nome da instituição' : 'Institution name'}{' '}
                <span className="em-field-req">*</span>
              </span>
              <input
                type="text"
                required
                minLength={2}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder={isPt ? 'Ex.: Universidade Federal do Ceará' : 'e.g. Open University'}
              />
            </label>

            <div className="em-form-row-2">
              <label className="em-field">
                <span className="em-field-label">
                  Slug <span className="em-field-req">*</span>
                </span>
                <input
                  type="text"
                  required
                  pattern="[a-z0-9-]+"
                  value={orgSlug}
                  onChange={(e) => setOrgSlug(e.target.value.toLowerCase())}
                  placeholder="ufc-computacao"
                  className="em-mono"
                />
              </label>

              <label className="em-field">
                <span className="em-field-label">{isPt ? 'Tipo' : 'Type'}</span>
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value as OrganizationType)}
                >
                  <option value="UNIVERSITY">{isPt ? 'Universidade' : 'University'}</option>
                  <option value="RESEARCH_GROUP">
                    {isPt ? 'Grupo de Pesquisa' : 'Research Group'}
                  </option>
                  <option value="INDEPENDENT">{isPt ? 'Independente' : 'Independent'}</option>
                </select>
              </label>
            </div>

            <Button type="submit" variant="primary" size="sm" disabled={busy}>
              <Plus size={14} />
              {isPt ? 'Criar organização' : 'Create organization'}
            </Button>
          </form>

          <div
            style={{
              marginTop: '1.35rem',
              paddingTop: '1.15rem',
              borderTop: '1px solid var(--em-border-hairline)',
            }}
          >
            <h3 className="em-list-title" style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <KeyRound size={15} />
              {isPt ? 'Aceitar convite institucional' : 'Accept institutional invitation'}
            </h3>
            <form onSubmit={(e) => void handleAcceptInvite(e)} style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                className="em-input em-mono"
                placeholder={isPt ? 'Cole o token de convite...' : 'Paste invitation token...'}
                value={inviteTokenInput}
                onChange={(e) => setInviteTokenInput(e.target.value)}
                aria-label={isPt ? 'Token de convite' : 'Invitation token'}
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busy}>
                {isPt ? 'Aceitar' : 'Accept'}
              </Button>
            </form>
          </div>
        </Card>

        <Card padding="lg">
          <div className="em-section-head">
            <h2 className="em-section-heading">
              {isPt
                ? `Diretório de Instituições (${dirTotal > 0 ? dirTotal.toLocaleString('pt-BR') : displayOrgs.length})`
                : `Institution Directory (${dirTotal > 0 ? dirTotal : displayOrgs.length})`}
            </h2>
            <div style={{ position: 'relative', minWidth: '200px' }}>
              <Search
                size={14}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: '0.6rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--em-text-muted)',
                }}
              />
              <input
                type="search"
                className="em-input"
                style={{ paddingLeft: '1.9rem' }}
                value={dirSearch}
                onChange={(e) => setDirSearch(e.target.value)}
                placeholder={isPt ? 'Buscar IES e-MEC (ex.: UFBA, USP)...' : 'Search directory...'}
                aria-label={isPt ? 'Buscar instituição' : 'Search directory'}
              />
            </div>
          </div>

          {claimOrg && (
            <form
              onSubmit={(e) => void handleSubmitClaim(e)}
              style={{
                padding: '0.85rem',
                marginBottom: '0.85rem',
                borderRadius: '8px',
                border: '1px solid #203D35',
                background: 'rgba(32, 61, 53, 0.06)',
                display: 'grid',
                gap: '0.55rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ShieldCheck size={15} /> Reivindicar Gestão Institucional: {claimOrg.name}
                </strong>
                <button
                  type="button"
                  onClick={() => setClaimOrg(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer' }}
                >
                  <X size={15} />
                </button>
              </div>
              <input
                className="em-input"
                type="email"
                required
                placeholder="Seu e-mail institucional (ex.: coordenacao@universidade.edu.br)"
                value={claimEmail}
                onChange={(e) => setClaimEmail(e.target.value)}
              />
              <input
                className="em-input"
                placeholder="Cargo / Departamento / Link de comprovação institucional (opcional)"
                value={claimNote}
                onChange={(e) => setClaimNote(e.target.value)}
              />
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <Button type="submit" size="sm" variant="primary" disabled={busy}>
                  Enviar Reivindicação ao Hub Central
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setClaimOrg(null)}>
                  Cancelar
                </Button>
              </div>
            </form>
          )}

          {dirLoading ? (
            <p className="em-muted" style={{ fontSize: '0.86rem' }}>Buscando instituições no catálogo e-MEC...</p>
          ) : displayOrgs.length === 0 ? (
            <EmptyState
              icon={<Building2 size={20} />}
              title={isPt ? 'Nenhuma organização encontrada' : 'No organizations found'}
              description={
                isPt
                  ? 'Crie a primeira organização ao lado ou ajuste sua busca.'
                  : 'Create the first organization alongside or adjust your search.'
              }
            />
          ) : (
            <div className="em-stack-sm">
              {displayOrgs.map((org) => (
                <div key={org.id} className="em-list-row">
                  <div>
                    <p className="em-list-title">{org.name}</p>
                    <p className="em-list-meta em-mono">{org.subtitle}</p>
                  </div>
                  {org.myRole ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Badge tone="ok" mono>
                        {org.myRole}
                      </Badge>
                      {activeOrg?.id !== org.id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => onSelectOrg(org.id)}
                        >
                          {isPt ? 'Selecionar' : 'Select'}
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleRequestMembership(org.id, 'STUDENT')}
                      >
                        {isPt ? 'Aluno' : 'Student'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleRequestMembership(org.id, 'FACULTY')}
                      >
                        {isPt ? 'Docente' : 'Faculty'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setClaimOrg({ id: org.id, name: org.name })}
                      >
                        <ShieldCheck size={13} />
                        {isPt ? 'Reivindicar Gestão' : 'Claim Admin'}
                      </Button>
                    </div>
                  )}
                </div>
              ))}

              {dirTotalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem' }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={dirPage <= 1 || dirLoading}
                    onClick={() => setDirPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} /> Anterior
                  </Button>
                  <span className="em-muted" style={{ fontSize: '0.8rem' }}>
                    Página {dirPage} de {dirTotalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={dirPage >= dirTotalPages || dirLoading}
                    onClick={() => setDirPage((p) => Math.min(dirTotalPages, p + 1))}
                  >
                    Próxima <ChevronRight size={14} />
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      {activeOrg && (
        <div className={isAdmin ? 'em-grid-2' : ''}>
          <Card padding="lg">
            <div className="em-section-head">
              <div>
                <h2 className="em-section-heading">
                  <Users size={17} />
                  {isPt ? `Membros de ${activeOrg.name}` : `Members of ${activeOrg.name}`}
                </h2>
                <p className="em-section-sub">
                  {members.length} {isPt ? 'membro(s) ativo(s)' : 'active member(s)'}
                </p>
              </div>
              <Badge tone="green" mono>
                /{activeOrg.slug}
              </Badge>
            </div>

            <div className="em-table-wrap">
              <table className="em-table">
                <thead>
                  <tr>
                    <th>{isPt ? 'Nome' : 'Name'}</th>
                    <th>E-mail</th>
                    <th>{isPt ? 'Papel' : 'Role'}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td style={{ fontWeight: 500 }}>{m.fullName}</td>
                      <td className="em-mono" style={{ fontSize: '0.8rem', color: 'var(--em-text-secondary)' }}>
                        {m.email}
                      </td>
                      <td>
                        {isAdmin ? (
                          <select
                            aria-label={`${isPt ? 'Papel de' : 'Role for'} ${m.fullName}`}
                            className="em-select em-mono"
                            style={{ width: 'auto', padding: '0.3rem 0.5rem', fontSize: '0.78rem' }}
                            value={m.role}
                            onChange={(e) =>
                              void handleRoleChange(m.id, e.target.value as OrganizationRole)
                            }
                          >
                            <option value="ADMIN">ADMIN</option>
                            <option value="FACULTY">FACULTY</option>
                            <option value="STUDENT">STUDENT</option>
                            <option value="CURATOR">CURATOR</option>
                          </select>
                        ) : (
                          <Badge tone="accent" mono>
                            {m.role}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {isAdmin && (
            <Card padding="lg">
              <div className="em-section-head">
                <h2 className="em-section-heading">
                  {isPt ? 'Solicitações pendentes' : 'Pending requests'}
                </h2>
                <Badge tone={pendingRequests.length > 0 ? 'warn' : 'neutral'} mono>
                  {pendingRequests.length}
                </Badge>
              </div>

              {pendingRequests.length === 0 ? (
                <EmptyState
                  title={isPt ? 'Nenhuma solicitação pendente' : 'No pending requests'}
                  description={
                    isPt
                      ? 'Novos pedidos de vínculo para esta instituição aparecerão aqui.'
                      : 'New membership requests for this institution will appear here.'
                  }
                />
              ) : (
                <div className="em-stack-sm">
                  {pendingRequests.map((req) => (
                    <div key={req.id} className="em-list-row">
                      <div>
                        <p className="em-list-title">{req.userFullName}</p>
                        <p className="em-list-meta">
                          {req.userEmail} · <strong className="em-mono">{req.requestedRole}</strong>
                        </p>
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <Button
                          size="sm"
                          variant="primary"
                          aria-label={isPt ? `Aprovar ${req.userFullName}` : `Approve ${req.userFullName}`}
                          onClick={() => void handleDecideRequest(req.id, 'APPROVED')}
                        >
                          <Check size={14} />
                          {isPt ? 'Aprovar' : 'Approve'}
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          aria-label={isPt ? `Recusar ${req.userFullName}` : `Reject ${req.userFullName}`}
                          onClick={() => void handleDecideRequest(req.id, 'REJECTED')}
                        >
                          <X size={14} />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
