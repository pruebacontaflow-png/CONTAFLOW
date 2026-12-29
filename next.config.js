/** @type {import('next').NextConfig} */
const nextConfig = {
  // NEXT_DIST_DIR permite levantar un segundo servidor de pruebas (otra base) sin pisar la carpeta .next del principal
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: {
    serverComponentsExternalPackages: ['@libsql/client'],
  },
};

module.exports = nextConfig;
