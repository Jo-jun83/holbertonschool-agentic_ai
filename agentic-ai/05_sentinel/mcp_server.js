
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema
} from "@modelcontextprotocol/sdk/types.js";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";

config({
  path: fileURLToPath(new URL("./.env", import.meta.url)),
  quiet: true
});

// 1. Initialisation du serveur MCP
const server = new Server(
  { name: "sentinel-github-ops", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

// 2. Déclaration de l'outil
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "fetch_github_issues",
      description:
        "Récupère les 5 dernières issues GitHub d'un dépôt, hors pull requests.",
      inputSchema: {
        type: "object",
        properties: {
          owner: {
            type: "string",
            description: "Propriétaire du dépôt GitHub"
          },
          repo: {
            type: "string",
            description: "Nom du dépôt GitHub"
          }
        },
        required: ["owner", "repo"]
      }
    }
  ]
}));

// 3. Récupération des issues GitHub
async function fetchGithubIssues(owner, repo) {
  const token = process.env.GITHUB_TOKEN;

  if (!token) {
    throw new Error("GITHUB_TOKEN manquant dans .env");
  }

  const issues = [];
  let page = 1;

  while (issues.length < 5) {
    const url = new URL(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`
    );

    url.searchParams.set("state", "all");
    url.searchParams.set("sort", "created");
    url.searchParams.set("direction", "desc");
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", String(page));

    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Sentinel-GitHub-Ops"
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
      throw new Error(
        `Erreur GitHub API : HTTP ${response.status}`
      );
    }

    const data = await response.json();

    if (!Array.isArray(data)) {
      throw new Error("Réponse GitHub inattendue");
    }

    const filtered = data
      .filter(issue => !issue.pull_request)
      .map(issue => ({
        number: issue.number,
        title: issue.title,
        state: issue.state,
        created_at: issue.created_at,
        url: issue.html_url
      }));

    issues.push(...filtered);

    if (data.length < 100) {
      break;
    }

    page++;
  }

  return issues.slice(0, 5);
}

// 4. Exécution de l'outil
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== "fetch_github_issues") {
    throw new Error("Outil inconnu");
  }

  const { owner, repo } = request.params.arguments ?? {};

  if (
    typeof owner !== "string" ||
    typeof repo !== "string" ||
    !/^[a-zA-Z0-9-]+$/.test(owner) ||
    !/^[a-zA-Z0-9._-]+$/.test(repo) ||
    owner.length > 39 ||
    repo.length > 100 ||
    repo === "." ||
    repo === ".."
  ) {
    return {
      isError: true,
      content: [{
        type: "text",
        text: "Paramètres owner ou repo invalides."
      }]
    };
  }

  try {
    const issues = await fetchGithubIssues(owner, repo);

    return {
      content: [{
        type: "text",
        text: JSON.stringify(issues, null, 2)
      }]
    };
  } catch (error) {
    console.error("Erreur Sentinel :", error.message);

    return {
      isError: true,
      content: [{
        type: "text",
        text: `Impossible de récupérer les issues : ${error.message}`
      }]
    };
  }
});

// 5. Démarrage sur stdio
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Sentinel MCP démarré sur stdio");
}

main().catch(error => {
  console.error("Erreur fatale :", error);
  process.exit(1);
});
