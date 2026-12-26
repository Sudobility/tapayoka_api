import admin from "firebase-admin";
import { getEnv } from "../lib/env-helper.ts";

let firebaseApp: admin.app.App | null = null;

/** Get or initialize the Firebase Admin SDK */
export function getFirebaseAdmin(): admin.app.App {
  if (firebaseApp) return firebaseApp;

  const projectId = getEnv("FIREBASE_PROJECT_ID");
  const clientEmail = getEnv("FIREBASE_CLIENT_EMAIL");
  const privateKey = getEnv("FIREBASE_PRIVATE_KEY")?.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    firebaseApp = admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
  } else {
    // Fallback: use application default credentials
    firebaseApp = admin.initializeApp();
  }

  return firebaseApp;
}

/**
 * Verify a Firebase ID token. This is the ORIGINAL verifier: it accepts only
 * real Firebase logins. Route middleware uses the MCP-wrapped version (see
 * `src/middleware/firebaseAuth.ts`); the MCP approval endpoint must keep using
 * this one, so an MCP access token can never approve a new connection.
 */
export function verifyFirebaseIdToken(
  token: string
): Promise<admin.auth.DecodedIdToken> {
  return getFirebaseAdmin().auth().verifyIdToken(token);
}
