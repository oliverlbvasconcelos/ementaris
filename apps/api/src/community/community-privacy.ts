export function scanForPrivateInformation(
  title: string,
  summary: string,
  content: string,
): string[] {
  const combined = `${title}\n${summary}\n${content}`;
  const warnings: string[] = [];

  if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(combined)) {
    warnings.push('Possível endereço de e-mail detectado no conteúdo.');
  }

  if (/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.test(combined)) {
    warnings.push('Possível número de CPF detectado no conteúdo.');
  }

  if (/(?:documento interno|uso interno|confidencial|nota de aluno|notas dos alunos|lista de matr[ií]culas)/i.test(combined)) {
    warnings.push('Termo sensível institucional/acadêmico detectado (ex.: documento interno ou dados de alunos).');
  }

  return warnings;
}
