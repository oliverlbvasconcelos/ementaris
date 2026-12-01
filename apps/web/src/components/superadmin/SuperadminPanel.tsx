import { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Cpu,
  Globe,
  Info,
  Lock,
  Server,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import type { Locale } from '@ementaris/types';
import type { AppRoute } from '../../hooks/useAppRoute';
import { editorialApi, superadminApi } from '../../services/api';
import { useToast } from '../ui/ToastProvider';
import { SuperadminCatalogTab } from './SuperadminCatalogTab';
import { SuperadminCurationTab } from './SuperadminCurationTab';
import { SuperadminEnginesTab } from './SuperadminEnginesTab';
import { SuperadminFederationTab } from './SuperadminFederationTab';
import { SuperadminInfrastructureTab } from './SuperadminInfrastructureTab';
import { SuperadminOverviewTab } from './SuperadminOverviewTab';
import { SuperadminUsersTab } from './SuperadminUsersTab';

export type SuperadminSection =
  | 'visao-geral'
  | 'motores'
  | 'curadoria'
  | 'catalogo'
  | 'usuarios'
  | 'federacao'
  | 'infraestrutura';

export function sectionFromRoute(route: AppRoute): SuperadminSection | null {
  switch (route) {
    case '/gestao/visao-geral':
      return 'visao-geral';
    case '/gestao/motores':
      return 'motores';
    case '/gestao/curadoria':
      return 'curadoria';
    case '/gestao/catalogo':
      return 'catalogo';
    case '/gestao/usuarios':
      return 'usuarios';
    case '/gestao/federacao':
      return 'federacao';
    case '/gestao/infraestrutura':
      return 'infraestrutura';
    default:
      return null;
  }
}

const SECTIONS: Array<{
  id: SuperadminSection;
  route: AppRoute;
  label: string;
  icon: typeof Activity;
}> = [
  { id: 'visao-geral', route: '/gestao/visao-geral', label: '1. Visão Geral', icon: Activity },
  { id: 'motores', route: '/gestao/motores', label: '2. Áreas & Motores', icon: Cpu },
  { id: 'curadoria', route: '/gestao/curadoria', label: '3. Curadoria & Moderação', icon: UserCheck },
  { id: 'catalogo', route: '/gestao/catalogo', label: '4. Catálogo & MEC', icon: Building2 },
  { id: 'usuarios', route: '/gestao/usuarios', label: '5. Usuários & RBAC', icon: Users },
  { id: 'federacao', route: '/gestao/federacao', label: '6. Rede Federada & Cloud', icon: Globe },
  { id: 'infraestrutura', route: '/gestao/infraestrutura', label: '7. Infra, Mail & Auditoria', icon: Server },
];

interface SuperadminPanelProps {
  authToken: string;
  locale: Locale;
  adminEmail: string;
  activeSection: SuperadminSection;
  onSelectSection: (section: SuperadminSection, route: AppRoute) => void;
}

export function SuperadminPanel({
  authToken,
  locale,
  adminEmail,
  activeSection,
  onSelectSection,
}: SuperadminPanelProps) {
  const toast = useToast();
  const [isHubInstance, setIsHubInstance] = useState<boolean>(
    import.meta.env.VITE_DEPLOYMENT_MODE === 'cloud',
  );
  const [aiConfigured, setAiConfigured] = useState<boolean>(true);
  const [syncEnabled, setSyncEnabled] = useState<boolean>(true);
  const [syncHubUrl, setSyncHubUrl] = useState<string>(
    'https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io',
  );
  const [fedStatus, setFedStatus] = useState<'CONNECTED' | 'ISOLATED' | 'ERROR' | 'HUB_AUTHORITY'>('CONNECTED');
  const [lastFedSyncAt, setLastFedSyncAt] = useState<string | null>(null);
  const [lastFedError, setLastFedError] = useState<string | null>(null);
  const [togglingFed, setTogglingFed] = useState<boolean>(false);
  const [syncingNow, setSyncingNow] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      superadminApi.getInfrastructureOverview(authToken),
      editorialApi.getLocalFederationStatus(authToken),
    ]).then(([infraRes, fedRes]) => {
      if (!active) return;
      if (infraRes.status === 'fulfilled') {
        setAiConfigured(Boolean(infraRes.value.aiLimits.hasAiApiKey));
      }
      if (fedRes.status === 'fulfilled') {
        setIsHubInstance(fedRes.value.instanceMode === 'hub');
        setFedStatus(fedRes.value.status);
        setSyncEnabled(fedRes.value.syncEnabled);
        setSyncHubUrl(fedRes.value.hubCentralApiUrl);
        setLastFedSyncAt(fedRes.value.lastSyncAt);
        setLastFedError(fedRes.value.lastError);
      }
    });
    return () => {
      active = false;
    };
  }, [authToken]);

  async function handleForceSyncNow() {
    setSyncingNow(true);
    try {
      const res = await editorialApi.forceLocalFederationSync(authToken);
      if (res.ok) {
        toast.success(
          res.isolated
            ? 'Instância em Modo Isolado — nenhum tráfego externo enviado.'
            : `Sincronização concluída! (${res.pulledUnits} unidades e ${res.pulledEngines} motores comunitários verificados)`,
        );
      } else {
        toast.error(res.error || 'Falha na sincronização com o Hub Central.');
      }
      const updated = await editorialApi.getLocalFederationStatus(authToken);
      setFedStatus(updated.status);
      setLastFedSyncAt(updated.lastSyncAt);
      setLastFedError(updated.lastError);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao sincronizar com o Hub Central.');
    } finally {
      setSyncingNow(false);
    }
  }

  async function handleToggleSelfHostedFederation() {
    setTogglingFed(true);
    const next = !syncEnabled;
    try {
      await editorialApi.updateGovernance(authToken, {
        syncEnabled: next,
        syncHubUrl: syncHubUrl || 'https://p7shbjmwkuwnmxwnwo8rlc4l.187.41.100.7.sslip.io',
      });
      setSyncEnabled(next);
      toast.success(
        next
          ? 'Instância conectada ao Hub Central em modo leitura pública (LGPD).'
          : 'Federação pausada — instância operando em Modo Isolado (Intranet LGPD).',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alternar federação.');
    } finally {
      setTogglingFed(false);
    }
  }

  const visibleSections = isHubInstance
    ? SECTIONS
    : SECTIONS.filter((sec) => sec.id !== 'federacao');

  return (
    <div
      style={{
        background: '#FAF9F6',
        border: '1px solid #E5E3DC',
        borderRadius: '10px',
        padding: '1.1rem',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.6rem',
          paddingBottom: '0.85rem',
          marginBottom: '0.9rem',
          borderBottom: '1px solid #E5E3DC',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldCheck size={18} color="#0B2E59" />
          <strong style={{ color: '#0B2E59', fontSize: '0.98rem' }}>
            {isHubInstance
              ? 'Painel Superadmin — Hub Central & Governança Global'
              : 'Painel Administrativo — Instância Self-Hosted (Apache 2.0)'}
          </strong>
        </div>
        <span
          style={{
            fontFamily: '"IBM Plex Mono", monospace',
            fontSize: '0.74rem',
            color: '#0B2E59',
            background: '#FFFFFF',
            border: '1px solid #E5E3DC',
            padding: '0.2rem 0.55rem',
            borderRadius: '5px',
          }}
        >
          {isHubInstance
            ? 'INSTANCE_MODE: hub · Audit Trail Ativo'
            : 'INSTANCE_MODE: self-hosted · Soberania LGPD'}
        </span>
      </div>

      {/* Onboarding Zero-Friction: aviso orientativo quando nenhuma chave de IA está configurada */}
      {!aiConfigured && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            padding: '0.75rem 0.9rem',
            marginBottom: '0.85rem',
            borderRadius: '8px',
            border: '1px solid #C98A4B',
            background: 'rgba(201, 138, 75, 0.1)',
            fontSize: '0.83rem',
            color: '#1E293B',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
            <Info size={16} color="#9A5B13" />
            <span>
              <strong>Configuração Inicial (Modo Determinístico Ativo):</strong> nenhuma chave de IA
              (OpenAI/Gemini) está configurada ainda. O portal e o catálogo já funcionam normalmente —
              cadastre sua chave criptografada em AES-256-GCM e o driver de e-mail (SMTP/Resend) quando desejar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectSection('infraestrutura', '/gestao/infraestrutura')}
            style={{
              padding: '0.38rem 0.72rem',
              borderRadius: '6px',
              border: '1px solid #0B2E59',
              background: '#0B2E59',
              color: '#FFFFFF',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Configurar IA &amp; E-mail →
          </button>
        </div>
      )}

      {/* Nota de Privacidade LGPD & Conexão com o Hub Central (Self-Hosted) */}
      {!isHubInstance && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            padding: '0.72rem 0.9rem',
            marginBottom: '0.9rem',
            borderRadius: '8px',
            border: `1px solid ${syncEnabled ? '#2A594B' : '#64748B'}`,
            background: syncEnabled ? 'rgba(42, 89, 75, 0.08)' : '#F1F5F9',
            fontSize: '0.82rem',
            color: '#1E293B',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
            <Lock size={15} color={syncEnabled ? '#2A594B' : '#475569'} />
            <span>
              <strong>
                {!syncEnabled
                  ? 'Modo Isolado (Intranet LGPD)'
                  : fedStatus === 'ERROR'
                    ? `Erro de Conexão com Hub (${lastFedError ?? 'offline'})`
                    : `Conectado ao Hub Central (${syncHubUrl})`}
              </strong>{' '}
              {lastFedSyncAt && (
                <span>
                  · Última sinc.: {new Date(lastFedSyncAt).toLocaleString('pt-BR')}
                </span>
              )}{' '}
              — Apenas metadados públicos trafegam; alunos, turmas, PPCs internos e chaves de API
              jamais saem desta instância.
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {syncEnabled && (
              <button
                type="button"
                disabled={syncingNow}
                onClick={() => void handleForceSyncNow()}
                style={{
                  padding: '0.36rem 0.7rem',
                  borderRadius: '6px',
                  border: '1px solid #0B2E59',
                  background: '#0B2E59',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {syncingNow ? 'Sincronizando...' : 'Forçar Sincronização Agora'}
              </button>
            )}
            <button
              type="button"
              disabled={togglingFed}
              onClick={() => void handleToggleSelfHostedFederation()}
              style={{
                padding: '0.36rem 0.7rem',
                borderRadius: '6px',
                border: '1px solid #2A594B',
                background: syncEnabled ? '#FFFFFF' : '#2A594B',
                color: syncEnabled ? '#2A594B' : '#FFFFFF',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {togglingFed
                ? 'Atualizando...'
                : syncEnabled
                  ? 'Alternar para Modo Isolado'
                  : 'Conectar ao Hub Central'}
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo Real da Seção Selecionada (navegação exclusiva pela barra lateral) */}
      <div>
        {activeSection === 'visao-geral' && <SuperadminOverviewTab authToken={authToken} />}
        {activeSection === 'motores' && <SuperadminEnginesTab authToken={authToken} />}
        {activeSection === 'curadoria' && <SuperadminCurationTab authToken={authToken} />}
        {activeSection === 'catalogo' && <SuperadminCatalogTab authToken={authToken} />}
        {activeSection === 'usuarios' && <SuperadminUsersTab authToken={authToken} />}
        {activeSection === 'federacao' && isHubInstance && (
          <SuperadminFederationTab authToken={authToken} />
        )}
        {activeSection === 'infraestrutura' && (
          <SuperadminInfrastructureTab authToken={authToken} locale={locale} adminEmail={adminEmail} />
        )}
      </div>
    </div>
  );
}
