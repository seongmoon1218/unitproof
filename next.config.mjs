/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the whole app is plain HTML/JS/CSS. The workbook is parsed
  // with SheetJS in the browser tab — there is no server runtime to upload to.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // CORS for the public agentic-web JSON files (public/agent-manifest.json etc.)
  // is configured in amplify.yml `customHeaders` on Amplify Hosting, because
  // static export does not apply next.config headers(). See docs/architecture.md.
};

export default nextConfig;
