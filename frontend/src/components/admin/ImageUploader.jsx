import { useRef, useState } from "react";
import { Image as ImageIcon, X } from "lucide-react";
import { uploadImages } from "../../api/upload.js";

/**
 * Compact single-image uploader with drag-and-drop + click-to-browse.
 *
 * Props:
 *   value     — current image URL (string)
 *   onChange  — fn(newUrl: string) called after successful upload
 *   onClear   — optional fn(); defaults to onChange('')
 *   label     — optional label rendered above the drop zone
 *   accept    — file input accept attr (default 'image/*')
 */
export default function ImageUploader({
  value = "",
  onChange,
  onClear,
  label,
  accept = "image/*",
}) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState("");

  async function handleFiles(files) {
    if (!files || !files.length) return;
    const file = files[0];
    setUploading(true);
    setError("");
    try {
      const urls = await uploadImages([file]);
      if (urls && urls.length) {
        onChange(urls[0]);
      } else {
        setError("Upload returned no URL");
      }
    } catch (err) {
      setError(err.response?.data?.error || "Upload failed. Please try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }

  function handleClear() {
    if (onClear) onClear();
    else onChange("");
  }

  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}
      <div className="flex items-start gap-3">
        {value && (
          <div className="relative group flex-shrink-0">
            <img
              src={value}
              alt=""
              className="w-[88px] h-[88px] rounded-xl object-cover border border-gray-200 bg-gray-100"
              onError={(e) => {
                e.target.style.opacity = "0.2";
              }}
            />
            <button
              type="button"
              onClick={handleClear}
              className="absolute -top-2 -right-2 p-1 bg-red-500 text-white rounded-full shadow hover:bg-red-600"
              aria-label="Clear image"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileRef.current?.click()}
          className={`flex-1 border-2 border-dashed rounded-xl px-4 py-5 text-center transition-colors ${
            uploading
              ? "cursor-wait border-brand-blue bg-blue-50"
              : dragOver
                ? "border-brand-blue bg-blue-50 cursor-copy"
                : "border-gray-300 bg-gray-50 hover:border-brand-blue cursor-pointer"
          }`}
        >
          <input
            ref={fileRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          {uploading ? (
            <>
              <div className="animate-spin h-5 w-5 border-4 border-brand-blue border-t-transparent rounded-full mx-auto mb-1" />
              <p className="text-xs font-medium text-gray-600">Uploading…</p>
            </>
          ) : (
            <>
              <ImageIcon className="h-6 w-6 text-gray-300 mx-auto mb-1" />
              <p className="text-xs font-medium text-gray-600">
                {value ? "Replace image" : "Drag & drop or click to browse"}
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">
                PNG/JPG/WebP — auto-converted
              </p>
            </>
          )}
        </div>
      </div>
      {error && (
        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}
