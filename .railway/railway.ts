// Hébergement Railway : un projet, deux environnements (`dev` et `production`), les mêmes services.
// Voir docs/deployment.md. Après une modification : `npx railway config plan`, puis `apply`.
import { defineRailway, github, preserve, project, service } from "railway/iac";

const REPO = "StazzCode/T-DEV-700-LIL-7-1-time_manager-8";

export default defineRailway((ctx) => {
  const branch = ctx.isEnvironment("production") ? "main" : "develop";

  // checkSuites : Railway attend que la CI GitHub du commit soit verte avant de déployer.
  const app = (directory: string) => ({
    source: github(REPO, { branch, rootDirectory: `/${directory}`, checkSuites: true }),
    build: { builder: "DOCKERFILE" as const, watchPatterns: [`/${directory}/**`] },
    deploy: { sleepApplication: true },
  });

  const backend = service("backend", {
    ...app("backend"),
    healthcheck: "/api/v1",
    env: {
      PORT: "3000",
      // Neon : URL poolée de la branche `develop` ou `production`, saisie dans Railway.
      DATABASE_URL: preserve(),
      BETTER_AUTH_SECRET: { generator: "${{secret(48)}}", isSealed: true },
      BETTER_AUTH_URL: "https://${{proxy.RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  const frontend = service("frontend", {
    ...app("frontend"),
    healthcheck: "/",
    env: { PORT: "8080" },
  });

  // Seul service avec un domaine public.
  const proxy = service("proxy", {
    ...app("proxy"),
    healthcheck: "/",
    env: {
      PORT: "8080",
      BACKEND_HOST: backend.env.RAILWAY_PRIVATE_DOMAIN,
      FRONTEND_HOST: frontend.env.RAILWAY_PRIVATE_DOMAIN,
    },
  });

  return project("time-manager", { resources: [backend, frontend, proxy] });
});
