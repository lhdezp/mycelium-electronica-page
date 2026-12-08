"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";

const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024;
const MAX_SIDE = 1600;

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82),
    );
    if (!blob || blob.size >= file.size) return file;

    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
      type: "image/jpeg",
    });
  } catch {
    return file;
  }
}

export function ImageUploadField({ defaultValue }: { defaultValue?: string | null }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [existingUrl, setExistingUrl] = useState(defaultValue ?? "");
  const [preview, setPreview] = useState(defaultValue ?? "");
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    setError(null);

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("El archivo debe ser una imagen.");
      input.value = "";
      return;
    }

    setLoading(true);
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setExistingUrl("");

    const compressed = await compressImage(file);

    if (compressed.size > MAX_UPLOAD_BYTES) {
      setError("La imagen supera los 3.5 MB incluso después de comprimirla.");
      input.value = "";
      setFileName(null);
    } else if (compressed !== file) {
      const transfer = new DataTransfer();
      transfer.items.add(compressed);
      input.files = transfer.files;
      setFileName(compressed.name);
    } else {
      setFileName(file.name);
    }

    setLoading(false);
  }

  function clear() {
    if (preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview("");
    setExistingUrl("");
    setFileName(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="imageUrl" value={existingUrl} />
      <input
        ref={inputRef}
        type="file"
        name="imageFile"
        accept="image/*"
        onChange={onChange}
        className="block w-full min-w-0 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-blue file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
      />

      {preview ? (
        <div className="relative inline-block">
          <Image
            src={preview}
            alt="Vista previa"
            width={160}
            height={160}
            unoptimized
            className="h-40 w-40 rounded-xl border border-slate-200 object-cover"
          />
          <button
            type="button"
            onClick={clear}
            className="absolute -right-2 -top-2 rounded-full bg-white p-1 text-slate-500 shadow ring-1 ring-slate-200 hover:text-red-600"
            aria-label="Quitar imagen"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex h-40 w-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
          {loading ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <ImagePlus className="h-7 w-7" />
          )}
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        {fileName
          ? `${fileName} — se sube a Cloudinary al guardar.`
          : "La imagen se sube a Cloudinary cuando guardas el ítem."}
      </p>

      {error ? <p className="text-xs font-semibold text-red-600">{error}</p> : null}
    </div>
  );
}
