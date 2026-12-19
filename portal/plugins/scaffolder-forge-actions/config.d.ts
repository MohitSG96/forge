export interface Config {
  /**
   * Settings for the Forge scaffolder actions (forge:*). Every key is optional so the portal
   * starts without them; an action that needs a missing key fails with a clear error when it
   * runs (dry-runs fall back to the local defaults).
   */
  forge?: {
    /** Used by forge:keycloak:create-client. */
    keycloak?: {
      /** Keycloak base URL, e.g. https://keycloak.forge.localtest.me */
      baseUrl?: string;
      /** Realm the service clients are created in. Default: forge */
      realm?: string;
      /** Confidential client whose service account manages clients. Default: forge-scaffolder */
      clientId?: string;
      /**
       * Secret of that client (from a Kubernetes Secret).
       * @visibility secret
       */
      clientSecret?: string;
    };
    /** Used by forge:grafana:create-dashboard. */
    grafana?: {
      /** Grafana base URL, e.g. https://grafana.forge.localtest.me */
      baseUrl?: string;
      /**
       * Grafana service account token (role Editor).
       * @visibility secret
       */
      token?: string;
      /** Folder dashboards are created in, created if missing. Default: Services */
      folder?: string;
    };
    /** Used by forge:gitops:add-app. */
    gitops?: {
      /** GitOps repository in scaffolder repoUrl form: github.com?owner=<org>&repo=<repo> */
      repoUrl?: string;
      /** Branch Argo CD reads from. Default: main */
      defaultBranch?: string;
    };
  };
}
