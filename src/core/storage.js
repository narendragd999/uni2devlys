import { openDB } from "idb";

export const TPL_STORAGE_KEY = "devlys_tpl_v1";
export const DRAFTS_STORAGE_KEY = "devlys_drafts_v1";

const DB_NAME = "uni2devlys_db";
const DB_VERSION = 2;

let dbPromise = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("profiles")) {
          db.createObjectStore("profiles", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("drafts")) {
          db.createObjectStore("drafts", { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta");
        }
        if (!db.objectStoreNames.contains("custom_templates")) {
          db.createObjectStore("custom_templates", { keyPath: "id" });
        }
      }
    });
  }
  return dbPromise;
}

export async function initStorageAndMigrate() {
  const db = await getDb();
  const migrated = await db.get("meta", "migrated_ls_v1");
  if (!migrated) {
    try {
      const legacyTpl = JSON.parse(localStorage.getItem(TPL_STORAGE_KEY) || "null");
      if (legacyTpl) {
        await db.put("profiles", { id: "default", name: "Default Office", ...legacyTpl });
        await db.put("meta", "default", "active_profile_id");
      }
      const legacyDrafts = JSON.parse(localStorage.getItem(DRAFTS_STORAGE_KEY) || "[]");
      if (Array.isArray(legacyDrafts)) {
        for (let i = 0; i < legacyDrafts.length; i++) {
          const d = legacyDrafts[i];
          await db.put("drafts", {
            id: `legacy_${Date.now()}_${i}`,
            title: d.title || "Untitled Draft",
            time: d.time || "",
            updatedAt: Date.now() - i * 1000,
            html: d.html || "",
            content: d.content || ""
          });
        }
      }
    } catch (_) {}
    await db.put("meta", true, "migrated_ls_v1");
  }

  const profiles = await db.getAll("profiles");
  if (!profiles.length) {
    await db.put("profiles", { id: "default", name: "Default Office" });
    await db.put("meta", "default", "active_profile_id");
  }
  return db;
}

export async function listProfiles() {
  const db = await getDb();
  const list = await db.getAll("profiles");
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getActiveProfileId() {
  const db = await getDb();
  return (await db.get("meta", "active_profile_id")) || "default";
}

export async function setActiveProfileId(id) {
  const db = await getDb();
  await db.put("meta", id, "active_profile_id");
}

export async function getProfile(id) {
  const db = await getDb();
  return (await db.get("profiles", id)) || null;
}

export async function saveProfile(profile) {
  const db = await getDb();
  await db.put("profiles", profile);
}

export async function deleteProfile(id) {
  const db = await getDb();
  await db.delete("profiles", id);
}

export async function listDrafts() {
  const db = await getDb();
  const all = await db.getAll("drafts");
  return all.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveDraft(draft) {
  const db = await getDb();
  await db.put("drafts", draft);
}

export async function deleteDraft(id) {
  const db = await getDb();
  await db.delete("drafts", id);
}

export async function getActiveDoc() {
  const db = await getDb();
  return (await db.get("meta", "active_doc")) || null;
}

export async function saveActiveDoc(doc) {
  const db = await getDb();
  await db.put("meta", doc, "active_doc");
}

export async function listCustomTemplates() {
  const db = await getDb();
  const list = await db.getAll("custom_templates");
  return list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
}

export async function saveCustomTemplate(tpl) {
  const db = await getDb();
  await db.put("custom_templates", tpl);
}

export async function deleteCustomTemplate(id) {
  const db = await getDb();
  await db.delete("custom_templates", id);
}

export async function exportAllData() {
  const db = await getDb();
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    activeProfileId: await getActiveProfileId(),
    profiles: await db.getAll("profiles"),
    customTemplates: await db.getAll("custom_templates"),
    drafts: await db.getAll("drafts"),
    aiTraining: await getAiTraining()
  };
}

export async function importAllData(payload) {
  if (!payload || typeof payload !== "object") throw new Error("Invalid backup file.");
  const db = await getDb();
  if (Array.isArray(payload.profiles)) {
    for (const p of payload.profiles) {
      if (p && p.id) await db.put("profiles", p);
    }
  }
  if (Array.isArray(payload.customTemplates)) {
    for (const t of payload.customTemplates) {
      if (t && t.id) await db.put("custom_templates", t);
    }
  }
  if (Array.isArray(payload.drafts)) {
    for (const d of payload.drafts) {
      if (d && d.id) await db.put("drafts", d);
    }
  }
  if (payload.activeProfileId) {
    await db.put("meta", payload.activeProfileId, "active_profile_id");
  }
  if (payload.aiTraining && typeof payload.aiTraining === "object") {
    await saveAiTraining(payload.aiTraining);
  }
}

export async function getAiSettings() {
  const db = await getDb();
  return (await db.get("meta", "ai_settings")) || {
    provider: "gemini",
    model: "gemini-3.8-flash",
    apiKey: "",
    customBaseUrl: "",
    rememberKey: true
  };
}

export async function saveAiSettings(settings) {
  const db = await getDb();
  const toStore = {
    provider: settings.provider || "gemini",
    model: settings.model || "",
    customBaseUrl: settings.customBaseUrl || "",
    rememberKey: Boolean(settings.rememberKey),
    apiKey: settings.rememberKey ? (settings.apiKey || "") : ""
  };
  await db.put("meta", toStore, "ai_settings");
}

export async function getSavedSignature() {
  const db = await getDb();
  return (await db.get("meta", "saved_signature")) || null;
}

export async function saveSignatureData(sig) {
  const db = await getDb();
  if (!sig) {
    await db.delete("meta", "saved_signature");
    return;
  }
  await db.put("meta", sig, "saved_signature");
}

export async function getAiTraining() {
  const db = await getDb();
  return (await db.get("meta", "ai_training")) || {
    enabled: true,
    styleRules: "",
    samples: []
  };
}

export async function saveAiTraining(training) {
  const db = await getDb();
  await db.put("meta", {
    enabled: typeof training?.enabled === "boolean" ? training.enabled : true,
    styleRules: training?.styleRules || "",
    samples: Array.isArray(training?.samples) ? training.samples : []
  }, "ai_training");
}
