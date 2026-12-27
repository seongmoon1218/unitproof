/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the whole app is plain HTML/JS/CSS. The workbook is parsed
  // with SheetJS in the browser tab — there is no server runtime to upload to.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // CORS for the public agentic-web JSON files (public/agent-manifest.json etc.).
  // - Amplify Hosting (classic) reads `customHeaders` in amplify.yml.
  // - Amplify Gen 3 applies Next.js `headers()` in next.config at its edge (static files
  //   included), so the same rules are declared here as well. See docs/architecture.md.
  async headers() {
    const jsonHeaders = [
      { key: 'Access-Control-Allow-Origin', value: '*' },
      { key: 'Cache-Control', value: 'public, max-age=300' },
    ];
    const xlsxHeaders = [{ key: 'Cache-Control', value: 'public, max-age=3600' }];
    return [
      { source: '/agent-manifest.json', headers: jsonHeaders },
      { source: '/links.json', headers: jsonHeaders },
      { source: '/unitproof.network.json', headers: jsonHeaders },
      { source: '/agent-mcp.json', headers: jsonHeaders },
      { source: '/bridge/agent-manifest.json', headers: jsonHeaders },
      { source: '/.well-known/nsdeploy.json', headers: jsonHeaders },
      { source: '/.well-known/nsdeploy-agent.json', headers: jsonHeaders },
      { source: '/samples/insulated-cup.xlsx', headers: xlsxHeaders },
      { source: '/samples/beam-check.xlsx', headers: xlsxHeaders },
      { source: '/samples/circuit-power.xlsx', headers: xlsxHeaders },
    ];
  },
};

export default nextConfig;
