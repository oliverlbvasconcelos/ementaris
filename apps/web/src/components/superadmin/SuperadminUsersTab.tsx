import { useCallback, useEffect, useState } from 'react';
import { KeyRound, MailCheck, Search, Shield, UserCheck, UserX, X } from 'lucide-react';
import type {
  Perspective,
  SuperadminUserDetailResponse,
  SuperadminUsersPageResponse,
} from '@ementaris/types';
import { Badge, Button, Card } from '@ementaris/ui';
import { useToast } from '../ui/ToastProvider';
import { superadminApi } from '../../services/api';

interface Props {
  authToken: string;
}

const cardStyle = { background: '#FFFFFF', border: '1px solid #E5E3DC', borderRadius: '8px' };
const monoStyle = { fontFamily: '"IBM Plex Mono", monospace' };

export function SuperadminUsersTab({ authToken }: Props) {
  const toast = useToast();
  const [data, setData] = useState<SuperadminUsersPageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // User Detail Drawer
  const [selectedUser, setSelectedUser] = useState<SuperadminUserDetailResponse | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await superadminApi.listUsers(authToken, {
        q: q.trim() || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
        page,
        pageSize: 15,
      });
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao listar usuários.');
    } finally {
      setLoading(false);
    }
  }, [authToken, q, roleFilter, statusFilter, page, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openDrawer(userId: string) {
    setDrawerLoading(true);
    try {
      const detail = await superadminApi.getUserDetail(authToken, userId);
      setSelectedUser(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar detalhes do usuário.');
    } finally {
      setDrawerLoading(false);
    }
  }

  async function handleUpdateRole(payload: {
    isHubAdmin?: boolean;
    perspective?: Perspective;
    collaboratorStatus?: 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
    cloudPlanActive?: boolean;
  }) {
    if (!selectedUser) return;
    setBusyAction(true);
    try {
      const updated = await superadminApi.updateUserRole(authToken, selectedUser.id, payload);
      setSelectedUser(updated);
      toast.success('Permissões RBAC atualizadas e registradas em audit_logs.');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar permissões.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleToggleStatus() {
    if (!selectedUser) return;
    setBusyAction(true);
    try {
      const nextActive = !selectedUser.isActive;
      await superadminApi.updateUserStatus(
        authToken,
        selectedUser.id,
        nextActive,
        nextActive ? 'Reativação administrativa.' : 'Suspensão administrativa de conta.',
      );
      toast.success(nextActive ? 'Conta reativada.' : 'Conta suspensa e sessões revogadas.');
      await openDrawer(selectedUser.id);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar status da conta.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleForceVerify() {
    if (!selectedUser) return;
    setBusyAction(true);
    try {
      await superadminApi.forceVerifyEmail(authToken, selectedUser.id);
      toast.success('Verificação de e-mail concluída manualmente.');
      await openDrawer(selectedUser.id);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao verificar e-mail.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSendPasswordReset() {
    if (!selectedUser) return;
    setBusyAction(true);
    try {
      await superadminApi.sendPasswordResetLink(authToken, selectedUser.id);
      toast.success('Link de redefinição de senha enfileirado para envio.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao enviar link de redefinição.');
    } finally {
      setBusyAction(false);
    }
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: selectedUser ? 'minmax(0, 1.4fr) minmax(320px, 1fr)' : '1fr', gap: '1rem', alignItems: 'start' }}>
      <Card style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', marginBottom: '0.9rem' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', color: '#0B2E59' }}>
            Usuários, Perfis &amp; Permissões RBAC ({data?.total ?? 0})
          </h3>
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            <input
              className="em-input"
              placeholder="Buscar nome, e-mail ou IES..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              style={{ width: '210px' }}
            />
            <select
              className="em-input"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os papéis</option>
              <option value="superadmin">Superadmin</option>
              <option value="admin_universidade">Admin Universidade</option>
              <option value="colaborador">Colaborador</option>
              <option value="docente">Docente</option>
              <option value="estudante">Estudante</option>
              <option value="autodidata">Autodidata</option>
            </select>
            <select
              className="em-input"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os status</option>
              <option value="ativo">Ativo</option>
              <option value="suspenso">Suspenso</option>
              <option value="pendente_verificacao">Pendente verificação</option>
            </select>
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              <Search size={13} /> Buscar
            </Button>
          </div>
        </div>

        {loading && !data ? (
          <p className="em-muted">Carregando usuários...</p>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #E5E3DC', textAlign: 'left' }}>
                    <th style={{ padding: '0.45rem 0.35rem' }}>Usuário</th>
                    <th style={{ padding: '0.45rem 0.35rem' }}>Papéis / Jornada</th>
                    <th style={{ padding: '0.45rem 0.35rem' }}>Status</th>
                    <th style={{ padding: '0.45rem 0.35rem', textAlign: 'right' }}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.items ?? []).map((u) => (
                    <tr
                      key={u.id}
                      style={{
                        borderBottom: '1px solid #F1EFEA',
                        background: selectedUser?.id === u.id ? '#FAF9F6' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '0.5rem 0.35rem' }}>
                        <strong>{u.fullName}</strong>
                        <div className="em-muted" style={{ fontSize: '0.75rem' }}>{u.email}</div>
                      </td>
                      <td style={{ padding: '0.5rem 0.35rem' }}>
                        <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                          {u.isHubAdmin && <Badge tone="accent">superadmin</Badge>}
                          <Badge tone="neutral">{u.perspective}</Badge>
                          {u.collaboratorStatus === 'APPROVED' && <Badge tone="ok">Colaborador</Badge>}
                          {u.cloudPlanActive && <Badge tone="info">Cloud</Badge>}
                        </div>
                      </td>
                      <td style={{ padding: '0.5rem 0.35rem' }}>
                        {!u.isActive ? (
                          <Badge tone="error">Suspenso</Badge>
                        ) : !u.emailVerified ? (
                          <Badge tone="warning">Pendente e-mail</Badge>
                        ) : (
                          <Badge tone="ok">Ativo</Badge>
                        )}
                      </td>
                      <td style={{ padding: '0.5rem 0.35rem', textAlign: 'right' }}>
                        <Button variant="secondary" size="sm" onClick={() => void openDrawer(u.id)}>
                          Inspecionar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.85rem', fontSize: '0.8rem' }}>
              <span className="em-muted" style={monoStyle}>
                Página {page} de {totalPages} ({data?.total ?? 0} registros)
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  Anterior
                </Button>
                <Button variant="secondary" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Próxima
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* Drawer de Detalhes do Usuário */}
      {selectedUser && (
        <Card style={{ ...cardStyle, borderColor: '#0B2E59' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '0.98rem', color: '#0B2E59' }}>{selectedUser.fullName}</h3>
              <div className="em-muted" style={{ fontSize: '0.78rem' }}>{selectedUser.email}</div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>
              <X size={15} />
            </Button>
          </div>

          {drawerLoading ? (
            <p className="em-muted">Atualizando...</p>
          ) : (
            <div className="em-stack" style={{ gap: '0.85rem', fontSize: '0.82rem' }}>
              <div style={{ padding: '0.65rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  <Shield size={14} color="#0B2E59" />
                  <strong>Controles RBAC &amp; Segurança</strong>
                </div>

                <div style={{ display: 'grid', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.78rem' }}>
                    Jornada / Perspectiva
                    <select
                      className="em-input"
                      disabled={busyAction}
                      value={selectedUser.perspective}
                      onChange={(e) => void handleUpdateRole({ perspective: e.target.value as Perspective })}
                    >
                      <option value="SELF_LEARNER">Autodidata</option>
                      <option value="STUDENT">Estudante</option>
                      <option value="FACULTY">Docente</option>
                      <option value="COLLABORATOR">Colaborador</option>
                      <option value="ADMIN">Admin Universidade</option>
                      <option value="HUB_ADMIN">Admin Hub Central</option>
                    </select>
                  </label>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <Button
                      variant={selectedUser.isHubAdmin ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleUpdateRole({ isHubAdmin: !selectedUser.isHubAdmin })}
                    >
                      {selectedUser.isHubAdmin ? 'Remover Superadmin' : 'Promover a Superadmin'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyAction}
                      onClick={() => void handleToggleStatus()}
                    >
                      {selectedUser.isActive ? (
                        <>
                          <UserX size={13} /> Suspender Conta
                        </>
                      ) : (
                        <>
                          <UserCheck size={13} /> Reativar Conta
                        </>
                      )}
                    </Button>
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    {!selectedUser.emailVerified && (
                      <Button variant="secondary" size="sm" disabled={busyAction} onClick={() => void handleForceVerify()}>
                        <MailCheck size={13} /> Forçar Verificação E-mail
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" disabled={busyAction} onClick={() => void handleSendPasswordReset()}>
                      <KeyRound size={13} /> Enviar Redefinição de Senha
                    </Button>
                  </div>
                </div>
              </div>

              <div>
                <strong>Vínculos Institucionais ({selectedUser.organizations.length})</strong>
                <div className="em-muted" style={{ fontSize: '0.78rem', marginTop: '0.2rem' }}>
                  {selectedUser.organizations.length === 0
                    ? 'Nenhum vínculo institucional.'
                    : selectedUser.organizations.map((o) => `${o.name} (${o.role})`).join(' · ')}
                </div>
              </div>

              <div>
                <strong>Turmas ({selectedUser.classes.length}) · Motores ({selectedUser.engines.length}) · Curadorias ({selectedUser.curationHistory.length})</strong>
              </div>

              <div>
                <strong>Sessões Recentes ({selectedUser.sessions.length})</strong>
                <div style={{ maxHeight: '140px', overflowY: 'auto', display: 'grid', gap: '0.3rem', marginTop: '0.3rem' }}>
                  {selectedUser.sessions.map((s) => (
                    <div key={s.id} style={{ ...monoStyle, fontSize: '0.72rem', padding: '0.35rem 0.5rem', background: '#FAF9F6', border: '1px solid #E5E3DC', borderRadius: '4px' }}>
                      {new Date(s.createdAt).toLocaleString('pt-BR')} · IP: {s.ipAddress || 'n/a'}{' '}
                      {s.revokedAt ? '(revogada)' : '(ativa)'}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
