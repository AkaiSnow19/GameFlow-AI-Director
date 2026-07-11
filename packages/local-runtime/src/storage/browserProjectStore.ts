import { validateProject, type ProjectRecord } from "@gameflow/core";

const databaseName = "gameflow-ai-director";
const databaseVersion = 1;
const projectStoreName = "projects";
const currentProjectKey = "current";
const legacyLocalStorageKey = "gameflow.currentProject.v1";

export type ProjectStore = {
  loadProject: () => Promise<ProjectRecord | null>;
  saveProject: (project: ProjectRecord) => Promise<void>;
  clearProject: () => Promise<void>;
};

export function createBrowserProjectStore(): ProjectStore {
  clearLegacyLocalStorageProject();

  if (!("indexedDB" in window)) {
    return createMemoryProjectStore();
  }

  return {
    async loadProject() {
      const db = await openDatabase();
      const project = await requestToPromise<unknown>(
        db
          .transaction(projectStoreName, "readonly")
          .objectStore(projectStoreName)
          .get(currentProjectKey),
      );

      db.close();

      if (!project) {
        return null;
      }

      return validateProject(project);
    },
    async saveProject(project) {
      const db = await openDatabase();
      const transaction = db.transaction(projectStoreName, "readwrite");
      transaction
        .objectStore(projectStoreName)
        .put(validateProject(project), currentProjectKey);
      await transactionToPromise(transaction);
      db.close();
    },
    async clearProject() {
      const db = await openDatabase();
      const transaction = db.transaction(projectStoreName, "readwrite");
      transaction.objectStore(projectStoreName).delete(currentProjectKey);
      await transactionToPromise(transaction);
      db.close();
    },
  };
}

function clearLegacyLocalStorageProject(): void {
  try {
    window.localStorage.removeItem(legacyLocalStorageKey);
  } catch {
    // Local storage may be blocked. IndexedDB remains the primary store.
  }
}

function createMemoryProjectStore(): ProjectStore {
  let project: ProjectRecord | null = null;

  return {
    async loadProject() {
      return project;
    },
    async saveProject(nextProject) {
      project = validateProject(nextProject);
    },
    async clearProject() {
      project = null;
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, databaseVersion);

    request.addEventListener("upgradeneeded", () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(projectStoreName)) {
        db.createObjectStore(projectStoreName);
      }
    });

    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () =>
      reject(new Error("The local project database could not be opened.")),
    );
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result));
    request.addEventListener("error", () =>
      reject(new Error("The local project database request failed.")),
    );
  });
}

function transactionToPromise(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve());
    transaction.addEventListener("abort", () =>
      reject(new Error("The local project save was aborted.")),
    );
    transaction.addEventListener("error", () =>
      reject(new Error("The local project save failed.")),
    );
  });
}
