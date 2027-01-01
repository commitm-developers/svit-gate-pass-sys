import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import api from "../../../services/axios.js";
import Button from "../../../components/ui/Button.jsx";
import Loader from "../../../components/ui/Loader.jsx";

const PDFJS_MODULE_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs";
const PDFJS_WORKER_URL = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs";

let pdfjsPromise = null;

function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ PDFJS_MODULE_URL).then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

function isPdfDocument(doc, contentType = "") {
  if (!doc) return false;
  if (contentType.includes("application/pdf")) return true;
  if (doc.mimeType === "application/pdf" || doc.format === "pdf") return true;
  return /\.pdf(?:[?#]|$)/i.test(String(doc.url || ""));
}

function PdfCanvasViewer({ data, label }) {
  const containerRef = useRef(null);
  const [error, setError] = useState("");
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container || !data) return undefined;

    container.innerHTML = "";
    setError("");
    setRendering(true);

    async function renderPages() {
      try {
        const pdfjs = await loadPdfJs();
        if (cancelled) return;

        const pdf = await pdfjs.getDocument({ data: data.slice(0) }).promise;
        if (cancelled) {
          await pdf.destroy();
          return;
        }

        const availableWidth = Math.max(container.clientWidth || window.innerWidth, 300);
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          const page = await pdf.getPage(pageNumber);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const scale = availableWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });

          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          canvas.width = Math.floor(viewport.width * pixelRatio);
          canvas.height = Math.floor(viewport.height * pixelRatio);
          canvas.style.width = "100%";
          canvas.style.height = "auto";
          canvas.style.display = "block";
          canvas.style.background = "#ffffff";
          canvas.setAttribute("aria-label", `${label} page ${pageNumber}`);

          context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
          await page.render({ canvasContext: context, viewport }).promise;
          if (cancelled) break;

          container.appendChild(canvas);
        }
      } catch {
        if (!cancelled) {
          setError("Could not render PDF preview.");
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    renderPages();

    return () => {
      cancelled = true;
    };
  }, [data, label]);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        overflowY: "auto",
        WebkitOverflowScrolling: "touch",
        background: "#e2e8f0",
      }}
    >
      {rendering && (
        <div style={{ padding: "2rem", textAlign: "center" }}>
          <Loader label="Rendering document..." />
        </div>
      )}
      {error && (
        <p className="field-error" role="alert" style={{ padding: "1.5rem", textAlign: "center" }}>
          {error}
        </p>
      )}
      <div
        ref={containerRef}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          width: "100%",
        }}
      />
    </div>
  );
}

export default function DocumentViewerModal({ document: doc, onClose }) {
  const [blobUrl, setBlobUrl] = useState("");
  const [pdfData, setPdfData] = useState(null);
  const [contentType, setContentType] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const docUrl = doc?.url;
    const docMimeType = doc?.mimeType;
    const docFormat = doc?.format;

    if (!docUrl) {
      setBlobUrl("");
      setPdfData(null);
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
    setPdfData(null);

    const requestPath = docUrl.replace(/^\/api\/v1/, "");
    api
      .get(requestPath, { responseType: "arraybuffer" })
      .then((response) => {
        if (!active) return;
        const mime = response.headers?.["content-type"] || docMimeType || "";
        const bytes = new Uint8Array(response.data);
        setContentType(mime);

        if (isPdfDocument({ url: docUrl, mimeType: docMimeType, format: docFormat }, mime)) {
          setPdfData(bytes);
        } else {
          const blob = new Blob([bytes], { type: mime || "image/jpeg" });
          createdUrl = URL.createObjectURL(blob);
          setBlobUrl(createdUrl);
        }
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
  }, [doc]);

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
          overflow: "hidden",
        }}
      >
        {loading ? (
          <Loader label="Loading document..." />
        ) : error ? (
          <p className="field-error" role="alert">
            {error}
          </p>
        ) : isPdf ? (
          <PdfCanvasViewer data={pdfData} label={doc.label || "Document"} />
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
