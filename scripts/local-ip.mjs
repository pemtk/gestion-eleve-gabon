#!/usr/bin/env node
/**
 * Adresse IPv4 locale de la machine (celle que joignent les appareils sur le même réseau),
 * ou « localhost » hors ligne. Utilisé par `npm run dev:mobile` pour que l'application
 * atteigne l'API sans avoir à figer l'adresse dans .env (le DHCP la change régulièrement).
 */
import os from 'node:os';

// Interfaces physiques d'abord (Wi-Fi en0/en1, Ethernet eth0…) : les VPN et ponts passent après.
const PREFERRED = ['en0', 'en1', 'eth0', 'wlan0', 'Wi-Fi', 'Ethernet'];

function ipv4Of(name) {
  return (os.networkInterfaces()[name] ?? []).find((n) => n.family === 'IPv4' && !n.internal)
    ?.address;
}

let ip = PREFERRED.map(ipv4Of).find(Boolean);
if (!ip) {
  for (const list of Object.values(os.networkInterfaces())) {
    ip = (list ?? []).find((n) => n.family === 'IPv4' && !n.internal)?.address;
    if (ip) break;
  }
}
console.log(ip ?? 'localhost');
