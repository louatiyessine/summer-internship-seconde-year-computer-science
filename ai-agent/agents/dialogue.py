import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(__file__)))

from utils.agent_client import appeler_agent_interne
# Rôle donné à chaque agent pendant la discussion
ROLES = {
    "gemini": "Tu défends le sujet : apporte des arguments et des exemples concrets.",
    "llama": "Tu es critique : apporte des limites, des risques ou des nuances.",
}

NOMS = {
    "gemini": "Agent 1 (Gemini + RAG)",
    "llama": "Agent 2 (Llama, sans RAG)",
}


def construire_prompt_dialogue(sujet, agent, historique):
    """Construit le prompt d'un agent : sujet + rôle + messages précédents."""
    if historique:
        echanges = "\n\n".join(f"{e['agent']} : {e['message']}" for e in historique)
        consigne = "Réponds directement au dernier message, puis ajoute une idée nouvelle."
    else:
        echanges = "(aucun message, c'est toi qui commences)"
        consigne = "Ouvre la discussion avec ton premier argument."

    return f"""Tu es {NOMS[agent]} et tu discutes avec un autre agent IA.

SUJET : {sujet}

TON RÔLE : {ROLES[agent]}

MESSAGES PRÉCÉDENTS :
{echanges}

CONSIGNE : {consigne}
Réponds en français, en 3 ou 4 phrases, sans saluer et sans répéter ce qui a été dit.
Tu peux utiliser tes connaissances générales."""


def lancer_dialogue(sujet, nombre_tours=3):
    """Fait dialoguer Agent 1 (Gemini+RAG) et Agent 2 (Llama, sans RAG) sur un sujet donné."""
    historique = []
    stats_totales = {"gemini_tokens": 0, "llama_tokens": 0}

    for tour in range(nombre_tours):
        for agent in ("gemini", "llama"):
            prompt = construire_prompt_dialogue(sujet, agent, historique)
            resultat = appeler_agent_interne(agent, prompt)

            historique.append({
                "tour": tour + 1,
                "agent": NOMS[agent],
                "message": resultat["reponse"],
                "tokens": resultat["tokens_total"],
            })
            stats_totales[f"{agent}_tokens"] += resultat["tokens_total"]

    return {
        "historique": historique,
        "stats_totales": stats_totales,
    }
if __name__ == "__main__":
    sujet_test = "Parle-moi de la politique de congés de l'entreprise."
    resultat = lancer_dialogue(sujet_test, nombre_tours=2)

    print("=== DIALOGUE ENTRE LES AGENTS ===")
    print("Sujet initial :", sujet_test)
    print()

    for entree in resultat["historique"]:
        print(f"[Tour {entree['tour']}] {entree['agent']} ({entree['tokens']} tokens) :")
        print(entree["message"])
        print()

    print("=== STATISTIQUES TOTALES ===")
    print("Tokens consommés par Gemini :", resultat["stats_totales"]["gemini_tokens"])
    print("Tokens consommés par Llama :", resultat["stats_totales"]["llama_tokens"])