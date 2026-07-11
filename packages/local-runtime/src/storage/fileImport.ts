import type { ImportedImageInput } from "@gameflow/core";

export async function readImageFileAsImportedInput(
  file: File,
): Promise<ImportedImageInput> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please import an image file.");
  }

  return {
    name: removeFileExtension(file.name),
    originalFileName: file.name,
    mimeType: file.type,
    dataUrl: await readFileAsDataUrl(file),
    tags: ["imported"],
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("The selected file could not be read as an image."));
    });

    reader.addEventListener("error", () => {
      reject(new Error("The selected image could not be imported."));
    });

    reader.readAsDataURL(file);
  });
}

function removeFileExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, "");
}
