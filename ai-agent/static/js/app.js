// =========================================================
// app.js — Logique de la page de démo des agents IA
// (code déplacé depuis la balise <script> de index.html)
// =========================================================

// Mode actuel : "chat", "compare", "dialogue" ou "jira"
let mode = "chat";

// Vrai pendant qu'une requête est en cours : empêche le double envoi
let enCours = false;

// ---------------------------------------------------------
// 1) BRANCHEMENT DES ÉVÉNEMENTS
//    (remplace les anciens attributs onclick / onchange du HTML)
// ---------------------------------------------------------

// Bouton "+" : ouvre le sélecteur de fichier (qui est caché)
document.getElementById("plusBtn").addEventListener("click", function () {
  document.getElementById("fichierInput").click();
});

// Quand un fichier est choisi : on l'envoie au serveur
document
  .getElementById("fichierInput")
  .addEventListener("change", televerserFichier);

// Bouton du mode : ouvre / ferme le menu
document.getElementById("modeButton").addEventListener("click", toggleMenu);

// Chaque option du menu : on lit son attribut data-mode
document.querySelectorAll(".mode-option").forEach(function (option) {
  option.addEventListener("click", function () {
    choisirMode(option.dataset.mode);
  });
});

// Bouton Envoyer
document.getElementById("sendBtn").addEventListener("click", envoyer);

// Touche Entrée dans la question : Entrée = envoyer, Shift + Entrée = nouvelle ligne
document.getElementById("question").addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault(); // empêche le retour à la ligne
    envoyer();
  }
});

// Touche Entrée dans la clé du ticket (mode Jira) : envoyer
document.getElementById("cleTicket").addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    e.preventDefault();
    envoyer();
  }
});

// ---------------------------------------------------------
// 2) MENU DES MODES
// ---------------------------------------------------------

function toggleMenu() {
  document.getElementById("modeMenu").classList.toggle("open");
}

// Change le mode et affiche / cache les bons champs.
// classList.toggle("cache", condition) : ajoute la classe "cache"
// si la condition est vraie, l'enlève sinon.
function choisirMode(m) {
  mode = m;
  const labelsCourts = {
    chat: "Agent",
    compare: "Comparer",
    dialogue: "Dialogue",
    jira: "Jira",
  };
  document.getElementById("modeLabel").textContent = labelsCourts[m];
  document.getElementById("modeMenu").classList.remove("open");

  // Le choix de l'agent n'a de sens qu'en mode Agent et Jira
  document
    .getElementById("agentSelect")
    .classList.toggle("cache", !(m === "chat" || m === "jira"));
  // La clé du ticket n'apparaît qu'en mode Jira
  document.getElementById("cleTicket").classList.toggle("cache", m !== "jira");
  // La question est cachée en mode Jira (on saisit une clé à la place)
  document.getElementById("question").classList.toggle("cache", m === "jira");
}

// ---------------------------------------------------------
// 3) UPLOAD DE FICHIER (route /api/upload)
// ---------------------------------------------------------

async function televerserFichier() {
  const input = document.getElementById("fichierInput");
  const fichier = input.files[0];
  if (!fichier) return;

  document.getElementById("fichierNom").textContent =
    "Envoi de " + fichier.name + "...";

  // FormData : format utilisé pour envoyer un fichier en HTTP
  const formData = new FormData();
  formData.append("fichier", fichier);

  try {
    const reponse = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await reponse.json();

    if (!reponse.ok) {
      throw new Error(data.erreur || "Erreur lors de l'envoi.");
    }

    document.getElementById("fichierNom").textContent =
      fichier.name + " ajouté (" + data.chunks_ajoutes + " segments)";
  } catch (erreur) {
    document.getElementById("fichierNom").textContent =
      "Erreur : " + erreur.message;
  }

  // Vide le champ pour pouvoir renvoyer le même fichier
  input.value = "";
}

// ---------------------------------------------------------
// 4) ENVOI D'UNE QUESTION
// ---------------------------------------------------------

async function envoyer() {
  // Pas de double envoi : si une requête est déjà en cours, on ignore
  if (enCours) return;

  const champQuestion = document.getElementById("question");
  const champCle = document.getElementById("cleTicket");
  const question = champQuestion.value.trim();
  const cleTicket = champCle.value.trim();

  // Vérification des champs vides
  if (mode !== "jira" && !question) return;
  if (mode === "jira" && !cleTicket) {
    afficherErreur("Merci de saisir une clé de ticket.");
    return;
  }

  // a) On affiche tout de suite la question de l'utilisateur (avant l'API)
  if (mode === "jira") {
    afficherQuestion("Ticket " + cleTicket);
  } else {
    afficherQuestion(question);
  }

  // b) On vide le champ de saisie
  champQuestion.value = "";
  champCle.value = "";

  // c) On bloque le bouton pendant l'attente
  enCours = true;
  const btn = document.getElementById("sendBtn");
  btn.disabled = true;
  btn.textContent = "Patientez...";

  // d) Appel de la bonne route selon le mode
  try {
    if (mode === "chat") {
      const agent = document.getElementById("agentSelect").value;
      const data = await appelApi("/api/chat", { question, agent });
      afficherMessage(agent, data.reponse, data.tokens_total);
    } else if (mode === "compare") {
      const data = await appelApi("/api/compare", { question });
      afficherMessage(
        "gemini",
        data.agent_1_gemini.reponse,
        data.agent_1_gemini.tokens_total,
        data.agent_1_gemini.cout_usd,
      );
      afficherMessage(
        "llama",
        data.agent_2_llama.reponse,
        data.agent_2_llama.tokens_total,
        data.agent_2_llama.cout_si_api_payante_usd,
      );
    } else if (mode === "dialogue") {
      const data = await appelApi("/api/dialogue", {
        sujet: question,
        nombre_tours: 2,
      });
      data.historique.forEach(function (entree) {
        const agentType = entree.agent.includes("Gemini") ? "gemini" : "llama";
        afficherMessage(agentType, entree.message, entree.tokens);
      });
    } else if (mode === "jira") {
      const agentCible = document.getElementById("agentSelect").value;
      const data = await appelApi("/api/jira", {
        cle_ticket: cleTicket,
        agent_cible: agentCible,
      });
      afficherMessage(
        agentCible,
        "[Ticket " +
          data.ticket.cle +
          " - " +
          data.intention_detectee +
          "]\n\n" +
          data.reponse_agent,
        data.tokens_total,
      );
    }
  } catch (erreur) {
    afficherErreur(erreur.message);
  } finally {
    // e) Quoi qu'il arrive (succès ou erreur), on débloque le bouton
    enCours = false;
    btn.disabled = false;
    btn.textContent = "Envoyer";
    champQuestion.focus();
  }
}

// Envoie une requête POST en JSON et renvoie la réponse décodée.
// Si le serveur répond une erreur, on lance une exception avec son message.
async function appelApi(url, corps) {
  const reponse = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corps),
  });
  if (!reponse.ok) {
    const erreur = await reponse.json();
    throw new Error(erreur.erreur || "Erreur serveur");
  }
  return reponse.json();
}

// ---------------------------------------------------------
// 5) AFFICHAGE DES MESSAGES
//    #resultats est en "column-reverse" : prepend() ajoute l'élément
//    au début du HTML, donc il s'affiche EN BAS de l'écran.
//    Ordre obtenu : question, puis réponse(s) en dessous.
// ---------------------------------------------------------

// Ajoute un message dans le fil puis défile jusqu'en bas
function ajouterAuFil(div) {
  document.getElementById("resultats").prepend(div);
  defilerEnBas();
}

// Fait défiler la page jusqu'au dernier message (en bas)
function defilerEnBas() {
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
}

// Bulle de l'utilisateur, à droite.
// textContent (et non innerHTML) : le texte est affiché tel quel,
// une balise <script> tapée par l'utilisateur ne sera jamais exécutée (protection XSS).
function afficherQuestion(texte) {
  const div = document.createElement("div");
  div.className = "message utilisateur";
  div.textContent = texte;
  ajouterAuFil(div);
}

// Réponse d'un agent : le Markdown est converti en HTML par marked
function afficherMessage(agent, texte, tokens, cout) {
  const div = document.createElement("div");
  div.className = "message " + agent;
  let meta = "Tokens: " + tokens;
  if (cout !== undefined) meta += "  |  Coût: $" + cout;

  const texteHtml = marked.parse(texte);

  div.innerHTML =
    '<div class="agent-label">' +
    (agent === "gemini" ? "Agent 1 — Gemini (RAG)" : "Agent 2 — Llama") +
    "</div>" +
    texteHtml +
    '<div class="meta">' +
    meta +
    "</div>";
  ajouterAuFil(div);
}

// Message d'erreur (bordure gauche rouge via la classe CSS "erreur")
function afficherErreur(texte) {
  const div = document.createElement("div");
  div.className = "message erreur";
  const p = document.createElement("p");
  p.textContent = "Erreur : " + texte; // textContent : protection XSS
  div.appendChild(p);
  ajouterAuFil(div);
}
