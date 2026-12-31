import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Les migrations sont lues au démarrage quand la base est locale.
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*"] },
  poweredByHeader: false,
  // Les anciens liens d'invitation mènent à la page publique du menu.
  redirects: async () => [{ source: "/rejoindre/:token", destination: "/menu/:token", permanent: true }],
};

export default nextConfig;
