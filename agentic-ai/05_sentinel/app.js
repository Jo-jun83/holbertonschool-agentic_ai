const refreshButton = document.querySelector("#refresh-button");
const feedback = document.querySelector("#feedback");
const issuesList = document.querySelector("#issues-list");
const totalCount = document.querySelector("#total-count");
const openCount = document.querySelector("#open-count");
const closedCount = document.querySelector("#closed-count");
const updatedAt = document.querySelector("#updated-at");

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC"
});

function createIssueElement(issue) {
  const article = document.createElement("article");
  article.className = "issue";

  const details = document.createElement("div");
  const title = document.createElement("a");
  title.className = "issue-title";
  title.href = issue.url;
  title.target = "_blank";
  title.rel = "noopener noreferrer";

  const number = document.createElement("span");
  number.className = "issue-number";
  number.textContent = `#${issue.number}`;

  const titleText = document.createElement("span");
  titleText.textContent = issue.title;
  title.append(number, titleText);

  const date = document.createElement("p");
  date.className = "issue-date";
  date.textContent = `Créée le ${dateFormatter.format(new Date(issue.created_at))} UTC`;
  details.append(title, date);

  const state = document.createElement("span");
  state.className = `state state-${issue.state}`;
  state.textContent = issue.state === "open" ? "Ouverte" : "Fermée";

  article.append(details, state);
  return article;
}

async function loadIssues() {
  refreshButton.disabled = true;
  feedback.hidden = false;
  feedback.dataset.type = "loading";
  feedback.textContent = "Chargement des issues depuis GitHub…";
  issuesList.hidden = true;
  updatedAt.textContent = "";

  try {
    const response = await fetch("/api/issues");
    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || `Erreur HTTP ${response.status}`);
    }

    if (!Array.isArray(result.issues)) {
      throw new Error("Réponse inattendue du serveur.");
    }

    const issues = result.issues;
    totalCount.textContent = String(issues.length);
    openCount.textContent = String(issues.filter(issue => issue.state === "open").length);
    closedCount.textContent = String(issues.filter(issue => issue.state === "closed").length);
    updatedAt.textContent = `Actualisé à ${dateFormatter.format(new Date())} UTC`;

    if (issues.length === 0) {
      feedback.dataset.type = "empty";
      feedback.textContent = "Aucune issue n'a été retournée par GitHub.";
      return;
    }

    issuesList.replaceChildren(...issues.map(createIssueElement));
    issuesList.hidden = false;
    feedback.hidden = true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur inconnue.";
    feedback.dataset.type = "error";
    feedback.textContent = `Impossible de charger les issues : ${message}`;
    totalCount.textContent = "—";
    openCount.textContent = "—";
    closedCount.textContent = "—";
  } finally {
    refreshButton.disabled = false;
  }
}

refreshButton.addEventListener("click", loadIssues);
loadIssues();
