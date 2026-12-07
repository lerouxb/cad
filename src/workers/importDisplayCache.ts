import type { BodyMesh, KernelStepImportFeature } from "../core/kernel/protocol";
import project from "../../package.json";

export const displayTolerance = 0.05;
const database = "cad-import-display";
const store = "assemblies";

// One replaceable assembly per origin. Store only draw buffers and stable role
// references. Kernel hashes and group origins belong to the live OCCT instance.
type StoredMesh = Omit<BodyMesh, "faceGroups" | "edgeGroups" | "diff"> & {
  faceGroups: Omit<BodyMesh["faceGroups"][number], "faceId" | "origin">[];
  edgeGroups: Omit<BodyMesh["edgeGroups"][number], "edgeId">[];
};
interface Entry { key: string; meshes: Map<string, StoredMesh> }

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store).createIndex("key", "key");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openDisplayCache(feature: KernelStepImportFeature) {
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(feature.source));
    const key = JSON.stringify([2, project.dependencies["occt-wasm"], project.dependencies.brepjs, displayTolerance, Array.from(new Uint8Array(digest)), feature.featureId, feature.partKeys]);
    const db = await openDatabase();
    try {
      const entry = await new Promise<Entry | undefined>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).index("key").get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return new ImportDisplayCache(db, key, entry?.meshes ?? new Map());
    } catch (error) {
      db.close();
      throw error;
    }
  } catch {
    // A denied, evicted or unavailable store is an ordinary cold build.
    return undefined;
  }
}

export class ImportDisplayCache {
  hits = 0;
  private dirty = false;
  private nextDisplayId = -1;

  private db: IDBDatabase;
  private key: string;
  private meshes: Map<string, StoredMesh>;

  constructor(db: IDBDatabase, key: string, meshes: Map<string, StoredMesh>) {
    this.db = db;
    this.key = key;
    this.meshes = meshes;
  }

  get(id: string): BodyMesh | undefined {
    const stored = this.meshes.get(id);
    if (!stored) return undefined;
    this.hits++;
    return { ...stored, stats: { ...stored.stats },
      faceGroups: stored.faceGroups.map(group => ({ ...group, faceId: this.nextDisplayId--, origin: 0 })),
      edgeGroups: stored.edgeGroups.map(group => ({ ...group, edgeId: this.nextDisplayId-- })),
    };
  }

  put(id: string, mesh: BodyMesh) {
    this.dirty = true;
    const { positions, indices, normals, edgePositions, stats } = mesh;
    this.meshes.set(id, { positions, indices, normals, edgePositions, stats,
      faceGroups: mesh.faceGroups.map(({ start, count, ref, geometrySource }) => ({ start, count, ref, geometrySource })),
      edgeGroups: mesh.edgeGroups.map(({ start, count, ref, closed, geometrySources }) => ({ start, count, ref, closed, geometrySources })),
    });
  }

  async finish() {
    try {
      if (!this.dirty) return;
      await new Promise<void>((resolve, reject) => {
        const tx = this.db.transaction(store, "readwrite");
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore(store).put({ key: this.key, meshes: this.meshes } satisfies Entry, "latest");
      });
    } catch {
      // Quota and clone failures only affect reuse on the next visit.
    } finally { this.db.close(); }
  }
}
