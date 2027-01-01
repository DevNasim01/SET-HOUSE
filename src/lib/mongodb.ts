import { MongoClient, Db } from 'mongodb';

export class MongoUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MongoUnavailableError';
  }
}

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoDisabledUntil: number | undefined;
}

export function isMongoConfigured(): boolean {
  const uri = process.env.MONGODB_URI?.trim();
  const database = process.env.MONGODB_DB?.trim();
  return Boolean(
    uri &&
      uri.startsWith('mongodb') &&
      !uri.includes('<username>') &&
      !uri.includes('<password>') &&
      database
  );
}

export async function getMongoDb(): Promise<Db> {
  if (!isMongoConfigured()) {
    throw new MongoUnavailableError(
      'MongoDB is required. Configure MONGODB_URI and MONGODB_DB.'
    );
  }

  if (global._mongoDisabledUntil && Date.now() < global._mongoDisabledUntil) {
    throw new MongoUnavailableError(
      'MongoDB is temporarily unavailable. Check its connection and network access.'
    );
  }

  const uri = process.env.MONGODB_URI!.trim();
  const database = process.env.MONGODB_DB!.trim();

  try {
    if (!global._mongoClientPromise) {
      const client = new MongoClient(uri, {
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
      });
      global._mongoClientPromise = client.connect();
    }

    const connectedClient = await global._mongoClientPromise;
    return connectedClient.db(database);
  } catch {
    global._mongoClientPromise = undefined;
    global._mongoDisabledUntil = Date.now() + 30_000;
    throw new MongoUnavailableError(
      'Unable to connect to MongoDB. Check MONGODB_URI and database network access.'
    );
  }
}
