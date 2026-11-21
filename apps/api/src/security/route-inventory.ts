import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

export type SecurityRoute = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  access: "public" | "authenticated";
  authorization: "none" | "platform" | "agency-owner" | "service-policy";
  tenantScope: "none" | "platform" | "agency" | "agency-and-branch";
  dataClass: "public" | "operations" | "personal" | "financial";
  changesState: boolean;
  rateLimit: string;
  requestBodyLimit: "2mb" | "none";
  source: string;
  middleware: string[];
  implicitMethods: string[];
};

const mounts: Record<string, string> = {
  "auth.routes.ts": "/api/auth",
  "admin-auth.routes.ts": "/api/super-admin/auth",
  "billing.routes.ts": "/api",
  "booking.routes.ts": "/api",
  "bulk.routes.ts": "/api",
  "contact.routes.ts": "/api/contact",
  "finance.routes.ts": "/api",
  "global-search.routes.ts": "/api",
  "health.routes.ts": "/api/health",
  "management.routes.ts": "/api",
  "newsletter.routes.ts": "/api/newsletter",
  "platform-reports.routes.ts": "/api",
  "privacy.routes.ts": "/api",
  "public-share.routes.ts": "/api",
  "push.routes.ts": "/api/notifications/push",
  "roles.routes.ts": "/api",
  "stage4.routes.ts": "/api",
  "tenant.routes.ts": "/api/tenants",
  "transport.routes.ts": "/api",
  "user-documents.routes.ts": "/api",
};

const publicRoutes = new Set([
  "POST /api/super-admin/auth/login",
  "POST /api/super-admin/auth/forgot-password",
  "POST /api/super-admin/auth/forgot-password/verify",
  "POST /api/super-admin/auth/forgot-password/reset",
  "GET /api/health",
  "GET /api/health/live",
  "GET /api/billing/plans",
  "POST /api/webhooks/razorpay",
  "POST /api/auth/login",
  "POST /api/auth/login/mfa",
  "POST /api/auth/register",
  "POST /api/auth/forgot-password",
  "POST /api/auth/forgot-password/verify",
  "POST /api/auth/forgot-password/reset",
  "POST /api/auth/verify-email",
  "GET /api/auth/invitations/:token",
  "POST /api/auth/invitations/accept",
  "POST /api/auth/logout",
  "POST /api/contact",
  "POST /api/newsletter/subscribe",
  "POST /api/newsletter/confirm",
  "POST /api/newsletter/unsubscribe",
  "POST /api/privacy/public-requests",
  "GET /api/india-cities",
  "GET /api/public/tickets/:pnr",
  "GET /api/public/trips/:tripCode",
]);

function rootDirectory() {
  const cwd = process.cwd();
  return existsSync(join(cwd, "apps/api/src/routes"))
    ? cwd
    : resolve(cwd, "../..");
}

function pathLiteral(node: ts.Node | undefined) {
  return node && ts.isStringLiteral(node) ? node.text : null;
}

function classify(
  method: SecurityRoute["method"],
  path: string,
  source: string,
): SecurityRoute {
  const key = `${method} ${path}`;
  const access = publicRoutes.has(key) ? "public" : "authenticated";
  const authorization =
    access === "public"
      ? "none"
      : path.startsWith("/api/super-admin/") ||
          path.startsWith("/api/admin/") ||
          path.startsWith("/api/platform/")
        ? "platform"
        : path.startsWith("/api/billing/") ||
            path === "/api/billing" ||
            ((method === "PUT" || method === "POST") &&
              path.startsWith("/api/agency/settings"))
          ? "agency-owner"
          : "service-policy";
  const tenantScope =
    access === "public"
      ? "none"
      : authorization === "platform"
        ? "platform"
        : authorization === "agency-owner"
          ? "agency"
          : "agency-and-branch";
  const dataClass =
    /billing|finance|payment|refund|settlement|invoice|ledger|report/.test(path)
      ? "financial"
      : /auth|agent|customer|passenger|document|privacy|notification|booking/.test(
            path,
          )
        ? "personal"
        : access === "public"
          ? "public"
          : "operations";
  let rateLimit = "general:300/5m";
  if (path.startsWith("/api/super-admin/auth/"))
    rateLimit =
      "persistent-admin:60/ip/15m; login:5/account+10/ip/15m; mfa:5/challenge+10/account/15m; reset-request:3/account+5/ip/1h; reset-code:5/account+10/ip/15m";
  else if (path === "/api/webhooks/razorpay")
    rateLimit = "webhook:120/1m + nginx-api";
  else if (path === "/api/auth/login")
    rateLimit = "general + login-ip:20/15m + login-account:10/15m";
  else if (path === "/api/auth/register")
    rateLimit = "general + register-ip:3/1h";
  else if (path === "/api/auth/forgot-password")
    rateLimit = "general + reset-ip:10/1h + reset-account:3/1h";
  else if (path.startsWith("/api/auth/forgot-password/"))
    rateLimit = "general + otp-ip:20/15m + otp-account:5/15m";
  else if (path === "/api/privacy/public-requests")
    rateLimit = "general + privacy-ip:3/1d + privacy-contact:3/1d";
  else if (path === "/api/contact") rateLimit = "general + contact-ip:5/1h";
  else if (path === "/api/newsletter/subscribe")
    rateLimit = "general + newsletter-subscribe-ip:5/1h";
  else if (path.startsWith("/api/newsletter/"))
    rateLimit = "general + newsletter-token-ip:20/1h";
  else if (
    [
      "/api/auth/verify-email",
      "/api/auth/verify-email/resend",
      "/api/auth/profile/email-change",
    ].includes(path)
  )
    rateLimit = "general + email-verification-ip:10/15m";
  else if (path === "/api/india-cities") rateLimit = "nginx-api + public-cache";
  else if (path === "/api/notifications/test-email")
    rateLimit = "general + persistent-user:1/2m";
  return {
    method,
    path,
    access,
    authorization,
    tenantScope,
    dataClass,
    changesState: !["GET"].includes(method),
    rateLimit,
    requestBodyLimit: method === "GET" ? "none" : "2mb",
    source,
    middleware: [],
    implicitMethods: method === "GET" ? ["HEAD"] : [],
  };
}

export function discoverSecurityRoutes() {
  const root = rootDirectory();
  const routesDirectory = join(root, "apps/api/src/routes");
  const routes: SecurityRoute[] = [];
  const appSource = ts.createSourceFile(
    "app.ts",
    readFileSync(join(root, "apps/api/src/app.ts"), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const imports = new Map<string, string>();
  for (const statement of appSource.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier)
    )
      continue;
    const file = statement.moduleSpecifier.text
      .split("/")
      .pop()
      ?.replace(/\.js$/, ".ts");
    const bindings = statement.importClause?.namedBindings;
    if (file?.endsWith(".routes.ts") && bindings && ts.isNamedImports(bindings))
      for (const binding of bindings.elements)
        imports.set(binding.name.text, file);
  }
  function inspectApp(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.getText(appSource) === "app"
    ) {
      const operation = node.expression.name.text;
      if (operation === "use") {
        for (const argument of node.arguments) {
          const file = ts.isIdentifier(argument)
            ? imports.get(argument.text)
            : undefined;
          if (file && pathLiteral(node.arguments[0]) !== mounts[file])
            throw new Error(`Review changed router mount for ${file}`);
        }
      } else if (
        ["get", "post", "put", "patch", "delete"].includes(operation)
      ) {
        const path = pathLiteral(node.arguments[0]);
        if (!path)
          throw new Error(
            "Nonliteral app route requires a security classification",
          );
        routes.push(
          classify(
            operation.toUpperCase() as SecurityRoute["method"],
            path,
            "apps/api/src/app.ts",
          ),
        );
      } else if (["all", "route", "head", "options"].includes(operation))
        throw new Error(`Review unsupported app routing method: ${operation}`);
    }
    ts.forEachChild(node, inspectApp);
  }
  inspectApp(appSource);
  for (const file of readdirSync(routesDirectory).filter((name) =>
    name.endsWith(".routes.ts"),
  )) {
    const mount = mounts[file];
    if (!mount) throw new Error(`Unclassified router file: ${file}`);
    const source = ts.createSourceFile(
      file,
      readFileSync(join(routesDirectory, file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    const inherited: Array<{ paths: string[]; guards: string[] }> = [];
    const routerNames = new Set<string>();
    const findRouterNames = (node: ts.Node) => {
      if (
        ts.isVariableDeclaration(node) &&
        ts.isIdentifier(node.name) &&
        node.initializer &&
        ts.isCallExpression(node.initializer) &&
        node.initializer.expression.getText(source) === "Router"
      )
        routerNames.add(node.name.text);
      ts.forEachChild(node, findRouterNames);
    };
    findRouterNames(source);
    if (!routerNames.size)
      throw new Error(`No supported router declaration found in ${file}`);
    const guards = (args: readonly ts.Expression[]) =>
      args
        .map((arg) => arg.getText(source).replace(/\s+/g, " "))
        .filter((text) =>
          /^(authenticate|requireRole\(|requirePermission\(|requireTenantAccess\(|adminLimit\(|rateLimit\(|\.?\.?\.?\w+Limit)/.test(
            text,
          ),
        );
    const matchesPrefix = (pattern: string, path: string) => {
      const expected = pattern.split("/").filter(Boolean);
      const actual = path.split("/").filter(Boolean);
      return expected.every(
        (part, index) =>
          Boolean(actual[index]) &&
          (part.startsWith(":") || part === actual[index]),
      );
    };
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression)
      ) {
        const method = node.expression.name.text.toUpperCase();
        const receiver = node.expression.expression;
        if (
          ts.isIdentifier(receiver) &&
          routerNames.has(receiver.text) &&
          method === "USE"
        ) {
          const first = node.arguments[0];
          const paths =
            first && ts.isArrayLiteralExpression(first)
              ? first.elements.map(pathLiteral)
              : [pathLiteral(first)];
          inherited.push({
            paths: paths.filter((path): path is string => path !== null).length
              ? paths.filter((path): path is string => path !== null)
              : ["/"],
            guards: guards(node.arguments),
          });
        }
        if (
          ts.isIdentifier(receiver) &&
          routerNames.has(receiver.text) &&
          ["ALL", "ROUTE", "HEAD", "OPTIONS"].includes(method)
        )
          throw new Error(
            `Review unsupported router method ${method} in ${file}`,
          );
        if (
          ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method) &&
          ts.isIdentifier(receiver) &&
          routerNames.has(receiver.text)
        ) {
          const routePath = pathLiteral(node.arguments[0]);
          if (routePath === null)
            throw new Error(`Nonliteral route path in ${file}`);
          const entry = classify(
            method as SecurityRoute["method"],
            `${mount}${routePath}`.replace(/\/$/, ""),
            `apps/api/src/routes/${file}`,
          );
          entry.middleware = [
            ...new Set([
              ...inherited
                .filter((item) =>
                  item.paths.some((pattern) =>
                    matchesPrefix(pattern, routePath),
                  ),
                )
                .flatMap((item) => item.guards),
              ...guards(node.arguments.slice(1)),
            ]),
          ];
          routes.push(entry);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  const nextHandlers = readdirSync(join(root, "apps/web/app"), {
    recursive: true,
  })
    .map(String)
    .filter((path) => /(^|[\\/])route\.[jt]sx?$/.test(path));
  if (
    nextHandlers.length !== 1 ||
    nextHandlers[0].replaceAll("\\", "/") !== "api/india-cities/route.ts"
  )
    throw new Error(
      "New Next.js route handler requires a security classification and test",
    );
  const nextHandler = readFileSync(
    join(root, "apps/web/app/api/india-cities/route.ts"),
    "utf8",
  );
  if (
    /export\s+(?:async\s+)?(?:function|const)\s+(POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/.test(
      nextHandler,
    )
  )
    throw new Error(
      "New Next.js API method requires a security classification and test",
    );
  routes.push(
    classify(
      "GET",
      "/api/india-cities",
      "apps/web/app/api/india-cities/route.ts",
    ),
  );
  routes.sort((a, b) =>
    `${a.method} ${a.path}`.localeCompare(`${b.method} ${b.path}`),
  );
  const seen = new Set<string>();
  for (const route of routes) {
    const key = `${route.method} ${route.path}`;
    if (seen.has(key)) throw new Error(`Duplicate route: ${key}`);
    seen.add(key);
  }
  for (const key of publicRoutes)
    if (!seen.has(key))
      throw new Error(
        `Public-route classification no longer matches a route: ${key}`,
      );
  return routes;
}
