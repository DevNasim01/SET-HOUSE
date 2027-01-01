import { MongoClient, Db } from 'mongodb';

const DEFAULT_DB_NAME = process.env.MONGODB_DB || 'sethouse';

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoDisabledUntil: number | undefined;
}

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim();
  return Boolean(
    uri &&
      uri.startsWith('mongodb') &&
      !uri.includes('<username>') &&
      !uri.includes('<password>')
  );
}

export async function getMongoDb(): Promise<Db | null> {
  if (!isMongoConfigured()) {
    return null;
  }

  // Avoid repeatedly blocking requests if Atlas is temporarily unreachable
  if (global._mongoDisabledUntil && Date.now() < global._mongoDisabledUntil) {
    return null;
  }

  const uri = process.env.MONGODB_URI!.trim();

  try {
    if (!global._mongoClientPromise) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      });
      global._mongoClientPromise = client.connect();
    }

    const connectedClient = await global._mongoClientPromise;
    return connectedClient.db(DEFAULT_DB_NAME);
  } catch {
    global._mongoClientPromise = undefined;
    global._mongoDisabledUntil = Date.now() + 30_000;
    return null;
  }
}
