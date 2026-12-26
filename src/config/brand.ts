/**
 * Centralized brand identity configuration.
 * Change product name, domain, visual assets, ports, and release metadata here
 * to rebrand the entire site, documentation, installer download page, and dashboard.
 */

export const BRAND = {
  name: 'Hostline',
  legalName: 'Hostline Systems',
  url: 'https://hostline.vercel.app/',
  domain: 'hostline.vercel.app',
  securityUrl: 'https://github.com/s-inbarasan/Hostline/security/advisories',
  repositoryUrl: 'https://github.com/s-inbarasan/Hostline',
  supportUrl: 'https://buymeacoffee.com/inbarasan',
  tagline: 'Local-first Windows orchestration for AI clients.',
  summary:
    'Connect ChatGPT, Claude, Codex, Gemini, and compatible MCP clients to a Windows workstation through an authenticated, loopback-only local agent.',
  version: '0.5.0',
  protocolVersion: '2025-11-05',
  mcpTransportSpec: 'Streamable HTTP (MCP 2025-11-05)',
  releaseChannel: 'Preview',
  releaseDate: '2026-12-18',
  defaultPort: 48721,
  loopbackHost: '127.0.0.1',
  installDirWindows: '%LOCALAPPDATA%\\Hostline',
  serviceNameWindows: 'HostlineAgent',
  installerFilename: 'hostline-setup.bat',
  installerPath: '/installers/hostline-setup.bat',
  uninstallerFilename: 'hostline-uninstall.bat',
  uninstallerPath: '/installers/hostline-uninstall.bat',
  installerSha256Placeholder:
    'Preview only: no signed release manifest or trusted installer hash has been published.',
  assets: {
    faviconSvg: '/favicon.svg',
    windowsIco: '/hostline.ico',
    logoSvg: '/hostline-logo.svg',
    heroWorkstation: '/src/assets/images/hero_workstation_orchestration_1798027305434.jpg',
    socialPreview: '/src/assets/images/hostline_social_preview_1798027305873.jpg',
    appMark: '/src/assets/images/hostline_app_mark_1798027305962.jpg',
  },
  colors: {
    accentLight: '#18181b',
    accentDark: '#f3f4f6',
  },
  copyrightYear: 2026,
} as const;

export type BrandConfig = typeof BRAND;
