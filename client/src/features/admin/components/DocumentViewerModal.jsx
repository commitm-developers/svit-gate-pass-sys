import { useEffect, useState } from "react";
import { X } from "lucide-react";
import api from "../../../services/axios.js";
import Button from "../../../components/ui/Button.jsx";
import Loader from "../../../components/ui/Loader.jsx";

function isPdfDocument(doc, contentType = "") {
  if (!doc) return false;
  if (contentType.includes("application/pdf")) return true;
  if (doc.mimeType === "application/pdf" || doc.format === "pdf") return true;
  return /\.pdf(?:[?#]|$)/i.test(String(doc.url || ""));
}

export default function DocumentViewerModal({ document: doc, onClose }) {
  const [blobUrl, setBlobUrl] = useState("");
  const [contentType, setContentType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!doc?.url) {
      setBlobUrl("");
      setContentType("");
      setError("");
      setLoading(false);
      return undefined;
    }

    let active = true;
    let createdUrl = "";

    setLoading(true);
    setError("");
    setBlobUrl("");

    const requestPath = doc.url.replace(/^\/api\/v1/, "");
    api
      .get(requestPath, { responseType: "blob" })
      .then((response) => {
        if (!active) return;
        const mime =
          response.headers?.["content-type"] || doc.mimeType || response.data?.type || "";
        const blob =
          response.data instanceof Blob ? response.data : new Blob([response.data], { type: mime });
        createdUrl = URL.createObjectURL(blob);
        setContentType(mime);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load document preview.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [doc?.url, doc?.mimeType]);

  useEffect(() => {
    if (!doc) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPdf = isPdfDocument(doc, contentType);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={doc.label || "Document preview"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1200,
        display: "flex",
        flexDirection: "column",
        background: "#ffffff",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0.65rem 1rem",
          borderBottom: "1px solid rgba(0, 0, 0, 0.1)",
          flexShrink: 0,
        }}
      >
        <strong style={{ fontSize: "0.95rem" }}>{doc.label || "Document preview"}</strong>
        <Button type="button" variant="secondary" aria-label="Close document" onClick={onClose}>
          <X size={16} /> Close
        </Button>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f8fafc",
        }}
      >
        {loading ? (
          <Loader label="Loading document..." />
        ) : error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : isPdf ? (
          <iframe
            src={blobUrl}
            title={doc.label || "Document preview"}
            style={{ width: "100%", height: "100%", border: 0, display: "block" }}
          />
        ) : (
          <img
            src={blobUrl}
            alt={doc.label || "Document preview"}
            style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
          />
        )}
      </div>
    </div>
  );
}
