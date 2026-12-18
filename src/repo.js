/**
 * Works out which GitHub repository this site was built from, so a fork's
 * setup links point to the fork, not to the original project.
 *   https://alice.github.io/selfqr/  ->  alice/selfqr
 *   https://alice.github.io/         ->  alice/alice.github.io
 */
export const UPSTREAM = 'https://github.com/ilgaraydogan/selfqr';

export function repoInfo() {
  const host = location.hostname;
  const m = host.match(/^([a-z0-9-]+)\.github\.io$/i);
  if (!m) return null;
  const owner = m[1];
  const base = (import.meta.env.BASE_URL || '/').replace(/^\/|\/$/g, '');
  const repo = base || `${owner}.github.io`;
  const url = `https://github.com/${owner}/${repo}`;
  return {
    owner,
    repo,
    url,
    newVariable: `${url}/settings/variables/actions/new`,
    variables: `${url}/settings/variables/actions`,
    pages: `${url}/settings/pages`,
    deploy: `${url}/actions/workflows/deploy.yml`,
  };
}
