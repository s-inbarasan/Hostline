/**
 * Genuine service iconography resolved from Dashboard Icons CDN
 * (https://dashboardicons.com / https://github.com/homarr-labs/dashboard-icons).
 * Original branding is preserved; fallback slugs guard against slug variants.
 */

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg';

export interface ServiceIconMeta {
  slug: string;
  label: string;
  monogram: string;
  accentBg: string;
  lightUrl: string;
  darkUrl: string;
  fallbackUrls?: string[];
}

export const SERVICE_ICONS: Record<string, ServiceIconMeta> = {
  chatgpt: {
    slug: 'chatgpt',
    label: 'ChatGPT',
    monogram: 'OA',
    accentBg: '#10A37F',
    lightUrl: `${CDN_BASE}/chatgpt.svg`,
    darkUrl: `${CDN_BASE}/chatgpt.svg`,
    fallbackUrls: [`${CDN_BASE}/openai.svg`, `${CDN_BASE}/openai-light.svg`],
  },
  openai: {
    slug: 'openai',
    label: 'OpenAI',
    monogram: 'OA',
    accentBg: '#111827',
    lightUrl: `${CDN_BASE}/openai.svg`,
    darkUrl: `${CDN_BASE}/openai-light.svg`,
    fallbackUrls: [`${CDN_BASE}/chatgpt.svg`],
  },
  codex: {
    slug: 'codex',
    label: 'Codex',
    monogram: 'CX',
    accentBg: '#1F2937',
    lightUrl: `${CDN_BASE}/openai.svg`,
    darkUrl: `${CDN_BASE}/openai-light.svg`,
    fallbackUrls: [`${CDN_BASE}/chatgpt.svg`],
  },
  claude: {
    slug: 'claude',
    label: 'Claude',
    monogram: 'CL',
    accentBg: '#D97757',
    lightUrl: `${CDN_BASE}/claude-ai-icon.svg`,
    darkUrl: `${CDN_BASE}/claude-ai-icon.svg`,
    fallbackUrls: [`${CDN_BASE}/claude.svg`, `${CDN_BASE}/anthropic.svg`],
  },
  gemini: {
    slug: 'gemini',
    label: 'Gemini',
    monogram: 'GM',
    accentBg: '#1A73E8',
    lightUrl: `${CDN_BASE}/google-gemini.svg`,
    darkUrl: `${CDN_BASE}/google-gemini.svg`,
    fallbackUrls: [`${CDN_BASE}/gemini.svg`, `${CDN_BASE}/google.svg`],
  },
  antigravity: {
    slug: 'antigravity',
    label: 'Antigravity CLI',
    monogram: 'AG',
    accentBg: '#1F2937',
    lightUrl: `${CDN_BASE}/antigravity.svg`,
    darkUrl: `${CDN_BASE}/antigravity-light.svg`,
    fallbackUrls: [
      'https://cdn.jsdelivr.net/gh/selfhst/icons/png/google-antigravity.png',
      'https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@latest/icons/antigravity-color.svg',
      'https://cdn.jsdelivr.net/npm/@lobehub/icons-static-svg@latest/icons/antigravity.svg',
      'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/png/antigravity.png',
      `${CDN_BASE}/antigravity-dark.svg`,
    ],
  },
  windows: {
    slug: 'windows',
    label: 'Windows',
    monogram: 'W',
    accentBg: '#0078D4',
    lightUrl: `${CDN_BASE}/windows-11.svg`,
    darkUrl: `${CDN_BASE}/windows-11.svg`,
    fallbackUrls: [`${CDN_BASE}/windows-10.svg`, `${CDN_BASE}/microsoft-windows.svg`, `${CDN_BASE}/windows.svg`],
  },
  chrome: {
    slug: 'chrome',
    label: 'Google Chrome',
    monogram: 'CR',
    accentBg: '#4285F4',
    lightUrl: `${CDN_BASE}/google-chrome.svg`,
    darkUrl: `${CDN_BASE}/google-chrome.svg`,
    fallbackUrls: [`${CDN_BASE}/chrome.svg`],
  },
  powershell: {
    slug: 'powershell',
    label: 'PowerShell',
    monogram: 'PS',
    accentBg: '#5391FE',
    lightUrl: `${CDN_BASE}/powershell.svg`,
    darkUrl: `${CDN_BASE}/powershell.svg`,
  },
  nodejs: {
    slug: 'nodejs',
    label: 'Node.js',
    monogram: 'JS',
    accentBg: '#5FA04E',
    lightUrl: `${CDN_BASE}/nodejs.svg`,
    darkUrl: `${CDN_BASE}/nodejs.svg`,
  },
  git: {
    slug: 'git',
    label: 'Git',
    monogram: 'GT',
    accentBg: '#F05032',
    lightUrl: `${CDN_BASE}/git.svg`,
    darkUrl: `${CDN_BASE}/git.svg`,
  },
  vscode: {
    slug: 'vscode',
    label: 'VS Code',
    monogram: 'VS',
    accentBg: '#007ACC',
    lightUrl: `${CDN_BASE}/visual-studio-code.svg`,
    darkUrl: `${CDN_BASE}/visual-studio-code.svg`,
    fallbackUrls: [`${CDN_BASE}/vscode.svg`],
  },
  docker: {
    slug: 'docker',
    label: 'Docker',
    monogram: 'DK',
    accentBg: '#2496ED',
    lightUrl: `${CDN_BASE}/docker.svg`,
    darkUrl: `${CDN_BASE}/docker.svg`,
  },
  cloudflare: {
    slug: 'cloudflare',
    label: 'Cloudflare',
    monogram: 'CF',
    accentBg: '#F38020',
    lightUrl: `${CDN_BASE}/cloudflare.svg`,
    darkUrl: `${CDN_BASE}/cloudflare.svg`,
  },
  cursor: {
    slug: 'cursor',
    label: 'Cursor',
    monogram: 'CU',
    accentBg: '#111827',
    lightUrl: '/assets/icons/cursor.svg',
    darkUrl: '/assets/icons/cursor-light.svg',
  },
  github: {
    slug: 'github',
    label: 'GitHub',
    monogram: 'GH',
    accentBg: '#181717',
    lightUrl: `${CDN_BASE}/github.svg`,
    darkUrl: `${CDN_BASE}/github-light.svg`,
    fallbackUrls: [`${CDN_BASE}/github-dark.svg`, `${CDN_BASE}/github.svg`],
  },
  buymeacoffee: {
    slug: 'buy-me-a-coffee',
    label: 'Buy Me a Coffee',
    monogram: 'BM',
    accentBg: '#FFDD00',
    lightUrl: 'https://cdn.jsdelivr.net/gh/selfhst/icons/svg/buy-me-a-coffee.svg',
    darkUrl: 'https://cdn.jsdelivr.net/gh/selfhst/icons/svg/buy-me-a-coffee-light.svg',
    fallbackUrls: [
      'https://cdn.jsdelivr.net/gh/selfhst/icons/svg/buy-me-a-coffee.svg',
      'https://cdn.jsdelivr.net/gh/selfhst/icons/svg/buy-me-a-coffee-dark.svg',
      'https://cdn.jsdelivr.net/gh/selfhst/icons/png/buy-me-a-coffee.png',
    ],
  },
};
