"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

/**
 * Settings logo picker. Unlike the catalog image field it never rasterizes the
 * file (that would destroy SVG and transparency); it only previews it and lets
 * the server action upload the original to Cloudinary.
 */
export function LogoUploadField({
  urlName,
  fileName,
  defaultValue,
  accept,
  allowedTypes,
}: {
  urlName: string;
  fileName: string;
  defaultValue?: string | null;
  accept: string;
  allowedTypes: string[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [existingUrl, setExistingUrl] = useState(defaultValue ?? "");
  const [preview, setPreview] = useState(defaultValue ?? "");
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Blob previews must be revoked, both when replaced and when the component
  // unmounts after the form is re-rendered with the saved URL.
  useEffect(() => {
    if (!preview.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    setError(null);

    if (!file) return;
    if (!allowedTypes.includes(file.type)) {
      setError("Formato no permitido para este logo.");
      input.value = "";
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setError("El archivo supera los 2 MB.");
      input.value = "";
      return;
    }

    setPreview(URL.createObjectURL(file));
    setExistingUrl("");
    setPickedName(file.name);
  }

  function clear() {
    setPreview("");
    setExistingUrl("");
    setPickedName(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name={urlName} value={existingUrl} />
      <input
        ref={inputRef}
        type="file"
        name={fileName}
        accept={accept}
        onChange={onChange}
        className="block w-full min-w-0 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-blue file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
      />

      <div className="flex items-center gap-3">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 text-slate-400">
          {preview ? (
            <Image
              src={preview}
              alt="Vista previa del logo"
              width={96}
              height={96}
              unoptimized
              className="h-24 w-24 object-contain p-2"
            />
          ) : (
            <ImagePlus className="h-7 w-7" />
          )}
        </div>
        {preview ? (
          <button
            type="button"
            onClick={clear}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-red-600"
          >
            <X className="h-3.5 w-3.5" />
            Quitar
          </button>
        ) : null}
      </div>

      <p className="text-[11px] text-slate-400">
        {pickedName
          ? `${pickedName} — se sube a Cloudinary al guardar.`
          : "Se sube a Cloudinary al guardar los ajustes."}
      </p>

      {error ? <p className="text-xs font-semibold text-red-600">{error}</p> : null}
    </div>
  );
}
