import type {
  AssistantConsentPrefs,
  ConversationState,
  ConversationTurn,
} from "./types";

export const ASSISTANT_PREFS_KEY = "sehat_v1_assistant_prefs";
export const ASSISTANT_MEMORY_KEY = "sehat_v1_assistant_memory";
const MAX_STORED_TURNS = 20;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface StoredAssistantMemory {
  version: 1;
  savedAt: string;
  turns: ConversationTurn[];
  state?: ConversationState;
}

export interface MemoryInspection {
  storageAvailable: boolean;
  hasStoredData: boolean;
  turnCount: number;
  savedAt?: string;
  symptoms: string[];
  bodyLocations: string[];
  duration?: string;
  preferredReplyLang?: string;
  turnsPreview: Array<{
    role: "user" | "assistant";
    originalText: string;
    timestamp: string;
  }>;
}

export function getDefaultConsentPrefs(): AssistantConsentPrefs {
  return {
    localMemoryConsent: false,
    cloudAiConsent: false,
    sendHistoryToCloudConsent: false,
    updatedAt: new Date(0).toISOString(),
  };
}

function resolveStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Checks safely whether browser localStorage can be read and written without errors.
 */
export function isBrowserStorageAvailable(override?: StorageLike | null): boolean {
  const store = resolveStorage(override);
  if (!store) return false;
  const probeKey = "__sehat_storage_probe__";
  try {
    store.setItem(probeKey, "1");
    store.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

export function loadConsentPrefs(
  storageOverride?: StorageLike | null
): { prefs: AssistantConsentPrefs; storageAvailable: boolean } {
  const store = resolveStorage(storageOverride);
  if (!store) {
    return { prefs: getDefaultConsentPrefs(), storageAvailable: false };
  }
  try {
    const raw = store.getItem(ASSISTANT_PREFS_KEY);
    if (!raw) {
      return {
        prefs: getDefaultConsentPrefs(),
        storageAvailable: isBrowserStorageAvailable(store),
      };
    }
    const parsed = JSON.parse(raw) as Partial<AssistantConsentPrefs>;
    return {
      prefs: {
        localMemoryConsent: Boolean(parsed.localMemoryConsent),
        cloudAiConsent: Boolean(parsed.cloudAiConsent),
        sendHistoryToCloudConsent:
          Boolean(parsed.cloudAiConsent) &&
          Boolean(parsed.sendHistoryToCloudConsent),
        updatedAt:
          typeof parsed.updatedAt === "string"
            ? parsed.updatedAt
            : new Date().toISOString(),
      },
      storageAvailable: true,
    };
  } catch {
    return { prefs: getDefaultConsentPrefs(), storageAvailable: false };
  }
}

/**
 * Saves consent preferences if any opt-in exists or resets cleanly if all flags are false.
 * Turning cloudAiConsent off automatically forces sendHistoryToCloudConsent to false.
 */
export function saveConsentPrefs(
  next: AssistantConsentPrefs,
  storageOverride?: StorageLike | null
): { saved: boolean; prefs: AssistantConsentPrefs; storageAvailable: boolean } {
  const sanitized: AssistantConsentPrefs = {
    localMemoryConsent: Boolean(next.localMemoryConsent),
    cloudAiConsent: Boolean(next.cloudAiConsent),
    sendHistoryToCloudConsent:
      Boolean(next.cloudAiConsent) && Boolean(next.sendHistoryToCloudConsent),
    updatedAt: new Date().toISOString(),
  };

  const store = resolveStorage(storageOverride);
  if (!store) {
    return { saved: false, prefs: sanitized, storageAvailable: false };
  }

  try {
    if (
      !sanitized.localMemoryConsent &&
      !sanitized.cloudAiConsent &&
      !sanitized.sendHistoryToCloudConsent
    ) {
      store.removeItem(ASSISTANT_PREFS_KEY);
    } else {
      store.setItem(ASSISTANT_PREFS_KEY, JSON.stringify(sanitized));
    }
    return { saved: true, prefs: sanitized, storageAvailable: true };
  } catch {
    return { saved: false, prefs: sanitized, storageAvailable: false };
  }
}

export function loadSavedConversation(
  storageOverride?: StorageLike | null
): { memory: StoredAssistantMemory | null; storageAvailable: boolean } {
  const store = resolveStorage(storageOverride);
  if (!store) {
    return { memory: null, storageAvailable: false };
  }
  const { prefs, storageAvailable } = loadConsentPrefs(store);
  if (!prefs.localMemoryConsent) {
    return { memory: null, storageAvailable };
  }

  try {
    const raw = store.getItem(ASSISTANT_MEMORY_KEY);
    if (!raw) return { memory: null, storageAvailable: true };
    const parsed = JSON.parse(raw) as Partial<StoredAssistantMemory>;
    if (
      parsed.version !== 1 ||
      !Array.isArray(parsed.turns) ||
      typeof parsed.savedAt !== "string"
    ) {
      return { memory: null, storageAvailable: true };
    }
    return {
      memory: {
        version: 1,
        savedAt: parsed.savedAt,
        turns: parsed.turns.slice(-MAX_STORED_TURNS),
        state: parsed.state,
      },
      storageAvailable: true,
    };
  } catch {
    return { memory: null, storageAvailable: false };
  }
}

/**
 * Persists minimum bounded conversation context ONLY when localMemoryConsent === true.
 * Never writes anything to storage while local memory consent is disabled.
 */
export function saveConversationSnapshot(
  turns: ConversationTurn[],
  state: ConversationState | undefined,
  prefs: AssistantConsentPrefs,
  storageOverride?: StorageLike | null
): { persisted: boolean; storageAvailable: boolean } {
  if (!prefs.localMemoryConsent) {
    return {
      persisted: false,
      storageAvailable: isBrowserStorageAvailable(storageOverride),
    };
  }

  const store = resolveStorage(storageOverride);
  if (!store) {
    return { persisted: false, storageAvailable: false };
  }

  const minimalTurns: ConversationTurn[] = turns.slice(-MAX_STORED_TURNS).map((t) => ({
    id: t.id,
    role: t.role,
    originalText: t.originalText,
    normalizedText: t.normalizedText,
    replyLang: t.replyLang,
    timestamp: t.timestamp,
  }));

  const payload: StoredAssistantMemory = {
    version: 1,
    savedAt: new Date().toISOString(),
    turns: minimalTurns,
    state,
  };

  try {
    store.setItem(ASSISTANT_MEMORY_KEY, JSON.stringify(payload));
    return { persisted: true, storageAvailable: true };
  } catch {
    return { persisted: false, storageAvailable: false };
  }
}

/**
 * Returns an inspectable summary of whatever assistant memory currently exists in browser storage.
 */
export function inspectSavedMemory(
  storageOverride?: StorageLike | null
): MemoryInspection {
  const store = resolveStorage(storageOverride);
  if (!store) {
    return {
      storageAvailable: false,
      hasStoredData: false,
      turnCount: 0,
      symptoms: [],
      bodyLocations: [],
      turnsPreview: [],
    };
  }

  try {
    const raw = store.getItem(ASSISTANT_MEMORY_KEY);
    if (!raw) {
      return {
        storageAvailable: isBrowserStorageAvailable(store),
        hasStoredData: false,
        turnCount: 0,
        symptoms: [],
        bodyLocations: [],
        turnsPreview: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<StoredAssistantMemory>;
    const turns = Array.isArray(parsed.turns) ? parsed.turns : [];
    const facts = parsed.state?.facts;
    return {
      storageAvailable: true,
      hasStoredData: true,
      turnCount: turns.length,
      savedAt: parsed.savedAt,
      symptoms: facts?.symptoms ?? [],
      bodyLocations: facts?.bodyLocations ?? [],
      duration: facts?.duration,
      preferredReplyLang: parsed.state?.preferredReplyLang,
      turnsPreview: turns.slice(-10).map((t) => ({
        role: t.role,
        originalText: t.originalText,
        timestamp: t.timestamp,
      })),
    };
  } catch {
    return {
      storageAvailable: false,
      hasStoredData: false,
      turnCount: 0,
      symptoms: [],
      bodyLocations: [],
      turnsPreview: [],
    };
  }
}

/**
 * Deletes only the saved conversation memory entry while keeping consent choices intact.
 */
export function deleteSavedMemory(
  storageOverride?: StorageLike | null
): { deleted: boolean; storageAvailable: boolean } {
  const store = resolveStorage(storageOverride);
  if (!store) return { deleted: false, storageAvailable: false };
  try {
    store.removeItem(ASSISTANT_MEMORY_KEY);
    return { deleted: true, storageAvailable: true };
  } catch {
    return { deleted: false, storageAvailable: false };
  }
}

/**
 * Clears all stored assistant memory and consent preference keys from browser storage.
 */
export function deleteAllAssistantData(
  storageOverride?: StorageLike | null
): { deleted: boolean; storageAvailable: boolean } {
  const store = resolveStorage(storageOverride);
  if (!store) return { deleted: false, storageAvailable: false };
  try {
    store.removeItem(ASSISTANT_MEMORY_KEY);
    store.removeItem(ASSISTANT_PREFS_KEY);
    return { deleted: true, storageAvailable: true };
  } catch {
    return { deleted: false, storageAvailable: false };
  }
}
