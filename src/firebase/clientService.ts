import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './config';

export type ClientCreditTier = 'standard' | 'preferred' | 'enterprise';
export type ClientStatus = 'active' | 'on-hold' | 'archived';

export interface ClientAccount {
  id: string;
  ownerId: string;
  clientCode: string;
  companyName: string;
  contactName: string;
  email: string;
  phone?: string;
  industry?: string;
  country?: string;
  creditTier: ClientCreditTier;
  status: ClientStatus;
  notes?: string;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

export interface ClientProjectRecord {
  id: string;
  ownerId: string;
  clientId: string;
  projectCode: string;
  name: string;
  status: 'draft' | 'active' | 'in-production' | 'completed' | 'archived';
  currency: string;
  estimatedCost: number;
  partCount: number;
  createdAt?: Timestamp | string | null;
  updatedAt?: Timestamp | string | null;
}

// Synchronized verbatim with firebase-blueprint.json constraints
export const BLUEPRINT_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]{1,128}$/,
  clientCodeRegex: /^[A-Z0-9-]{2,32}$/,
  projectCodeRegex: /^[A-Z0-9-]{2,32}$/,
  currencyRegex: /^[A-Z]{3}$/,
  maxClientCode: 32,
  maxCompanyName: 120,
  maxContactName: 100,
  maxEmail: 160,
  maxPhone: 40,
  maxIndustry: 80,
  maxCountry: 80,
  maxNotes: 500,
  maxProjectName: 140,
} as const;

export interface ClientFormInput {
  clientCode: string;
  companyName: string;
  contactName: string;
  email: string;
  phone?: string;
  industry?: string;
  country?: string;
  creditTier: ClientCreditTier;
  status: ClientStatus;
  notes?: string;
}

export function validateAndSanitizeClientInput(input: ClientFormInput): ClientFormInput {
  const clientCode = input.clientCode.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.maxClientCode);
  const companyName = input.companyName.trim().slice(0, BLUEPRINT_LIMITS.maxCompanyName);
  const contactName = input.contactName.trim().slice(0, BLUEPRINT_LIMITS.maxContactName);
  const email = input.email.trim().slice(0, BLUEPRINT_LIMITS.maxEmail);
  const phone = (input.phone || '').trim().slice(0, BLUEPRINT_LIMITS.maxPhone);
  const industry = (input.industry || '').trim().slice(0, BLUEPRINT_LIMITS.maxIndustry);
  const country = (input.country || '').trim().slice(0, BLUEPRINT_LIMITS.maxCountry);
  const notes = (input.notes || '').trim().slice(0, BLUEPRINT_LIMITS.maxNotes);

  if (!BLUEPRINT_LIMITS.clientCodeRegex.test(clientCode)) {
    throw new Error('Client code must be 2–32 uppercase letters, digits, or hyphens.');
  }
  if (companyName.length < 2) {
    throw new Error('Company name must be at least 2 characters.');
  }
  if (contactName.length < 2) {
    throw new Error('Contact person name must be at least 2 characters.');
  }
  if (email.length < 3 || !email.includes('@')) {
    throw new Error('Provide a valid client email address.');
  }
  if (!['standard', 'preferred', 'enterprise'].includes(input.creditTier)) {
    throw new Error('Invalid credit tier.');
  }
  if (!['active', 'on-hold', 'archived'].includes(input.status)) {
    throw new Error('Invalid client status.');
  }

  return {
    clientCode,
    companyName,
    contactName,
    email,
    phone,
    industry,
    country,
    creditTier: input.creditTier,
    status: input.status,
    notes,
  };
}

export async function ensureEngineerProfile(uid: string, displayName: string): Promise<void> {
  if (!BLUEPRINT_LIMITS.idRegex.test(uid)) return;
  const profilePath = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const cleanName = (displayName || 'Workshop Engineer').trim().slice(0, 100) || 'Workshop Engineer';
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName: cleanName,
        role: 'engineer',
        createdAt: serverTimestamp(),
      });
    } else if (snap.data()?.displayName !== cleanName) {
      await updateDoc(ref, { displayName: cleanName });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, profilePath);
  }
}

export interface FirestoreSnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

export function subscribeToUserClients(
  uid: string,
  onData: (clients: ClientAccount[], meta?: FirestoreSnapshotMeta) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'clients';
  const q = query(collection(db, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: ClientAccount[] = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClientAccount, 'id'>),
      }));
      items.sort((a, b) => {
        const ta = a.updatedAt && typeof a.updatedAt === 'object' && 'toMillis' in a.updatedAt ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt && typeof b.updatedAt === 'object' && 'toMillis' in b.updatedAt ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
      onData(items, {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function createClientAccount(
  uid: string,
  input: ClientFormInput
): Promise<string> {
  const sanitized = validateAndSanitizeClientInput(input);
  const clientId = `cli_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `clients/${clientId}`;
  try {
    await setDoc(doc(db, 'clients', clientId), {
      ownerId: uid,
      clientCode: sanitized.clientCode,
      companyName: sanitized.companyName,
      contactName: sanitized.contactName,
      email: sanitized.email,
      phone: sanitized.phone || '',
      industry: sanitized.industry || '',
      country: sanitized.country || '',
      creditTier: sanitized.creditTier,
      status: sanitized.status,
      notes: sanitized.notes || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return clientId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateClientAccount(
  clientId: string,
  input: ClientFormInput
): Promise<void> {
  if (!BLUEPRINT_LIMITS.idRegex.test(clientId)) {
    throw new Error('Invalid client document ID.');
  }
  const sanitized = validateAndSanitizeClientInput(input);
  const path = `clients/${clientId}`;
  try {
    await updateDoc(doc(db, 'clients', clientId), {
      clientCode: sanitized.clientCode,
      companyName: sanitized.companyName,
      contactName: sanitized.contactName,
      email: sanitized.email,
      phone: sanitized.phone || '',
      industry: sanitized.industry || '',
      country: sanitized.country || '',
      creditTier: sanitized.creditTier,
      status: sanitized.status,
      notes: sanitized.notes || '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteClientAccount(clientId: string): Promise<void> {
  if (!BLUEPRINT_LIMITS.idRegex.test(clientId)) {
    throw new Error('Invalid client document ID.');
  }
  const path = `clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'clients', clientId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeToClientProjects(
  uid: string,
  clientId: string,
  onData: (projects: ClientProjectRecord[], meta?: FirestoreSnapshotMeta) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `clients/${clientId}/projects`;
  const q = query(collection(db, 'clients', clientId, 'projects'), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClientProjectRecord, 'id'>),
      }));
      onData(list, {
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function syncProjectToClient(params: {
  uid: string;
  clientId: string;
  projectCode: string;
  name: string;
  status: 'draft' | 'active' | 'in-production' | 'completed' | 'archived';
  currency: string;
  estimatedCost: number;
  partCount: number;
}): Promise<string> {
  if (!BLUEPRINT_LIMITS.idRegex.test(params.clientId)) {
    throw new Error('Invalid clientId.');
  }
  const projectCode = params.projectCode.trim().toUpperCase().slice(0, BLUEPRINT_LIMITS.maxClientCode);
  const name = params.name.trim().slice(0, BLUEPRINT_LIMITS.maxProjectName);
  const currency = params.currency.trim().toUpperCase().slice(0, 3);
  if (!BLUEPRINT_LIMITS.projectCodeRegex.test(projectCode)) {
    throw new Error('Project code must be 2–32 uppercase letters, digits, or hyphens.');
  }
  if (name.length < 2) {
    throw new Error('Project name must be at least 2 characters.');
  }
  if (!BLUEPRINT_LIMITS.currencyRegex.test(currency)) {
    throw new Error('Currency must be a 3-letter ISO code.');
  }

  const projectId = `prj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `clients/${params.clientId}/projects/${projectId}`;
  try {
    await setDoc(doc(db, 'clients', params.clientId, 'projects', projectId), {
      ownerId: params.uid,
      clientId: params.clientId,
      projectCode,
      name,
      status: params.status,
      currency,
      estimatedCost: Math.max(0, Number(params.estimatedCost) || 0),
      partCount: Math.max(0, Math.trunc(Number(params.partCount) || 0)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return projectId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
