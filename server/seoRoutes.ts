import crypto from "crypto";
import type { Express, Request, Response, NextFunction } from "express";

export const PUBLIC_CANONICAL_ORIGIN = "https://synex-ai.ai.studio";

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function normalizeEnvString(raw: string | undefined): string {
  return (raw || "").trim().replace(/^["']|["']$/g, "");
}

function isInternalCloudRunHost(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.hostname.endsWith(".run.app") ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1"
    );
  } catch {
    return true;
  }
}

export function resolvePublicBaseUrl(_req?: Request): string {
  const explicit = normalizeEnvString(process.env.PUBLIC_CANONICAL_URL);
  if (
    explicit &&
    (explicit.startsWith("https://") || explicit.startsWith("http://")) &&
    !isInternalCloudRunHost(explicit)
  ) {
    return explicit.replace(/\/+$/, "");
  }

  return PUBLIC_CANONICAL_ORIGIN;
}

export function getGoogleSiteVerificationConfig(): {
  metaContent: string | null;
  htmlFilename: string | null;
} {
  const raw = normalizeEnvString(process.env.GOOGLE_SITE_VERIFICATION);
  const rawFile = normalizeEnvString(process.env.GOOGLE_SITE_VERIFICATION_FILE);

  let htmlFilename: string | null = null;
  let metaContent: string | null = null;

  const isPlaceholder = (v: string) =>
    !v ||
    v === "MY_GOOGLE_SITE_VERIFICATION" ||
    v.toLowerCase().includes("your_token") ||
    v.toLowerCase().includes("placeholder");

  if (!isPlaceholder(rawFile) && /^google[A-Za-z0-9_-]{6,128}\.html$/.test(rawFile)) {
    htmlFilename = rawFile;
  }

  if (!isPlaceholder(raw)) {
    if (/^google[A-Za-z0-9_-]{6,128}\.html$/.test(raw)) {
      htmlFilename = htmlFilename || raw;
    } else if (/^[A-Za-z0-9_-]{6,200}$/.test(raw)) {
      metaContent = raw;
    }
  }

  return { metaContent, htmlFilename };
}

export function isPrivateOrAdminPath(urlPath: string): boolean {
  const clean = (urlPath || "/").split("?")[0].split("#")[0] || "/";
  return (
    clean === "/api" ||
    clean.startsWith("/api/") ||
    clean === "/admin" ||
    clean.startsWith("/admin/") ||
    clean === "/login" ||
    clean.startsWith("/login/")
  );
}

export function injectSeoHeadTags(html: string, req: Request): string {
  const baseUrl = resolvePublicBaseUrl(req);
  const pathname = (req.originalUrl || req.url || "/").split("?")[0] || "/";
  const isPrivate = isPrivateOrAdminPath(pathname);
  const { metaContent } = getGoogleSiteVerificationConfig();

  const escapedBaseUrl = escapeHtmlAttr(baseUrl);
  const canonicalUrl = `${escapedBaseUrl}/`;
  const ogImageUrl = `${escapedBaseUrl}/src/assets/images/synex_og_card_1796994443701.jpg`;

  let out = html;

  if (isPrivate) {
    out = out.replace(
      /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
      '<meta name="robots" content="noindex, nofollow, noarchive" />'
    );
    out = out.replace(/\s*<!--\s*CANONICAL_LINK_TAG\s*-->/i, "");
    out = out.replace(/\s*<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, "");
  } else {
    if (/<!--\s*CANONICAL_LINK_TAG\s*-->/i.test(out)) {
      out = out.replace(
        /<!--\s*CANONICAL_LINK_TAG\s*-->/i,
        `<link rel="canonical" href="${canonicalUrl}" />`
      );
    } else if (/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i.test(out)) {
      out = out.replace(
        /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
        `<link rel="canonical" href="${canonicalUrl}" />`
      );
    }
  }

  out = out.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${canonicalUrl}" />`
  );

  out = out.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${ogImageUrl}" />`
  );

  out = out.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${ogImageUrl}" />`
  );

  if (!/"url"\s*:/.test(out)) {
    out = out.replace(
      '"@type": "WebApplication",',
      `"@type": "WebApplication",\n        "url": ${JSON.stringify(`${baseUrl}/`)},`
    );
  }

  if (metaContent && !isPrivate) {
    out = out.replace(
      "<!-- GOOGLE_SITE_VERIFICATION_META -->",
      `<meta name="google-site-verification" content="${escapeHtmlAttr(metaContent)}" />`
    );
  } else {
    out = out.replace(/\s*<!-- GOOGLE_SITE_VERIFICATION_META -->/, "");
  }

  return out;
}

function noIndexMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  next();
}

export function registerSeoRoutes(app: Express) {
  // Explicitly block search engines from indexing API responses, admin console, or login paths
  app.use(["/api", "/admin", "/login"], noIndexMiddleware);

  app.get("/robots.txt", (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const body = [
      "User-agent: Googlebot",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin/",
      "Disallow: /login",
      "",
      "User-agent: *",
      "Allow: /",
      "Disallow: /api/",
      "Disallow: /admin",
      "Disallow: /admin/",
      "Disallow: /login",
      "",
      `Sitemap: ${baseUrl}/sitemap.xml`,
      "",
    ].join("\n");

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(body);
  });

  app.get("/sitemap.xml", (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const lastmod = new Date().toISOString().slice(0, 10);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${escapeXml(baseUrl)}/</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(xml);
  });

  // Google Search Console HTML file verification (only active when GOOGLE_SITE_VERIFICATION matches google<id>.html)
  app.get(/^\/(google[A-Za-z0-9_-]{6,128}\.html)$/, (req, res) => {
    const requestedFile = req.params[0] || "";
    const { htmlFilename } = getGoogleSiteVerificationConfig();

    if (!htmlFilename) {
      res.status(404).type("text/plain").send("Not found");
      return;
    }

    const expectedBuf = Buffer.from(htmlFilename, "utf8");
    const actualBuf = Buffer.from(requestedFile, "utf8");
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      res.status(404).type("text/plain").send("Not found");
      return;
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(`google-site-verification: ${htmlFilename}`);
  });
}
