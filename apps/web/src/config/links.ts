/**
 * Links externos centralizados da Plataforma Ementaris.
 *
 * Para atualizar o repositório oficial do GitHub sem alterar múltiplos arquivos,
 * defina a variável de ambiente `VITE_GITHUB_REPO_URL` (ex.: na Vercel ou `.env`)
 * ou atualize `DEFAULT_GITHUB_REPO_URL` abaixo.
 */
export const DEFAULT_GITHUB_REPO_URL = 'https://github.com/oliverlbvasconcelos/ementaris';

export const GITHUB_REPO_URL: string =
  (import.meta.env.VITE_GITHUB_REPO_URL as string | undefined)?.trim() ||
  DEFAULT_GITHUB_REPO_URL;
