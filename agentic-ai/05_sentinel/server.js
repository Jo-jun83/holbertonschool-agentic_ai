import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({
  path: fileURLToPath(new URL("./.env", import.meta.url)),
  quiet: true
});

const port = Number(process.env.PORT ?? 3000);
const owner = "microsoft";
const repo = "vscode";
const issueLimit = 5;

const assets = new Map([
  ["/", ["./index.html", "text/html; charset=utf-8"]],
  ["/style.css", ["./style.css", "text/css; charset=utf-8"]],
  ["/app.js", ["./app.js", "text/javascript; charset=utf-8"]]
]);

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(data));
}

async function fetchLatestIssues() {
  const token = process.env.GITHUB_TOKEN;

  if (!token) {
    throw new Error("GITHUB_TOKEN manquant dans .env");
  }

  const issues = [];

  for (let page = 1; issues.length < issueLimit; page++) {
    const url = new URL(
      `https://api.github.com/repos/${owner}/${repo}/issues`
    );
    url.searchParams.set("state", "all");
    url.searchParams.set("sort", "created");
    url.searchParams.set("direction", "desc");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Sentinel-GitHub-Dashboard"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error(`Erreur GitHub API : HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Réponse GitHub inattendue");
    }

    const repositoryIssues = data.filter(issue => !issue.pull_request);

    for (const issue of repositoryIssues) {
      if (
        !Number.isInteger(issue.number) ||
        typeof issue.title !== "string" ||
        !["open", "closed"].includes(issue.state) ||
        typeof issue.created_at !== "string" ||
        typeof issue.html_url !== "string"
      ) {
        throw new Error("Données d'issue GitHub inattendues");
      }

      issues.push({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        created_at: issue.created_at,
        url: issue.html_url
      });
    }

    if (data.length < 100) {
      break;
    }
  }

  return issues.slice(0, issueLimit);
}

const server = createServer(async (request, response) => {
  const pathname = new URL(
    request.url,
    `http://${request.headers.host ?? "localhost"}`
  ).pathname;

  if (request.method !== "GET") {
    response.writeHead(405, { Allow: "GET" });
    response.end("Method Not Allowed");
    return;
  }

  if (pathname === "/api/issues") {
    try {
      const issues = await fetchLatestIssues();
      sendJson(response, 200, { issues });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erreur inconnue";
      console.error("Échec de récupération des issues :", message);
      sendJson(response, message.includes("GITHUB_TOKEN") ? 500 : 502, {
        error: message
      });
    }
    return;
  }

  const asset = assets.get(pathname);

  if (!asset) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not Found");
    return;
  }

  try {
    const content = await readFile(new URL(asset[0], import.meta.url));
    response.writeHead(200, {
      "Cache-Control": "no-cache",
      "Content-Type": asset[1],
      "X-Content-Type-Options": "nosniff"
    });
    response.end(content);
  } catch (error) {
    console.error("Échec de lecture d'un fichier du dashboard :", error);
    response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Erreur lors du chargement du dashboard.");
  }
});

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT doit être un nombre compris entre 1 et 65535.");
}

server.listen(port, "127.0.0.1", () => {
  console.log(`Dashboard Sentinel : http://127.0.0.1:${port}`);
});
