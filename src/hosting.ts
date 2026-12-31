/**
 * True when the site runs with its own Node server (server.ts). The published site on Firebase
 * Hosting has none: Firebase signs people in, stores the data and enforces the rules by itself.
 */
export const HAS_SERVER = import.meta.env.VITE_SERVERLESS !== 'true';
