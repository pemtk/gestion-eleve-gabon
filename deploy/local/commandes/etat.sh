# Vue d'ensemble du serveur.
# shellcheck shell=bash
exiger_installation
dire "Scovia $(reglage SCOVIA_VERSION) : https://$(reglage SCOVIA_ADRESSE)"
compose ps --format 'table {{.Service}}\t{{.Status}}'
dire
dire "Dernière sauvegarde : $(cat etat/sauvegarde.json 2>/dev/null || echo 'aucune')"
dire "Espace libre : $(df -h --output=avail "$DOSSIER" | tail -n 1 | tr -d ' ')"
