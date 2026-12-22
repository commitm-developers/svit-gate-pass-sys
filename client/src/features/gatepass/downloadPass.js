import QRCode from "qrcode";
import { sgpsIcon as logoMarkUrl } from "../../assets/index.js";
import { formatDate } from "../../utils/formatDate.js";

const IMAGE_WIDTH = 800;
const IMAGE_HEIGHT = 1000;

export function getPassDownloadFilename(pass) {
  const safeNumber = String(pass?.passNumber || "")
    .trim()
    .replace(/[^\w-]+/g, "-");
  return `${safeNumber || "gate-pass"}.png`;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  });
}

function getInitials(name) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function formatStatusLabel(status) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();
  return normalized ? normalized.replace(/^./, (char) => char.toUpperCase()) : "—";
}

// Renders the pass (photo, details, QR) onto a canvas and downloads
// it as a PNG named after the pass number. Photo load failures (e.g.
// CORS) degrade to an initials placeholder instead of failing the
// whole download, so the QR at the gate is never blocked by the photo.
export async function downloadPassAsImage({ pass, student, qrToken }) {
  const canvas = document.createElement("canvas");
  canvas.width = IMAGE_WIDTH;
  canvas.height = IMAGE_HEIGHT;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas is not available in this browser.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);

  let brandMark = null;
  try {
    brandMark = await loadImage(logoMarkUrl);
  } catch {
    brandMark = null;
  }

  if (brandMark) {
    context.drawImage(brandMark, 40, 32, 64, 64);
  }

  const headerX = brandMark ? 120 : 40;
  context.fillStyle = "#0f172a";
  context.font = "700 30px sans-serif";
  context.fillText("SGPS — SVIT Gate Pass System", headerX, 62);

  context.font = "600 26px sans-serif";
  context.fillText(pass.passNumber || "Gate pass", headerX, 100);

  const displayName = student?.fullName || student?.name || "";
  const roomLabel = [
    student?.hostelBlock || student?.hostelName,
    student?.roomNumber || student?.roomNo,
  ]
    .filter(Boolean)
    .join(" · ");

  let photo = null;
  if (student?.photoUrl) {
    try {
      photo = await loadImage(student.photoUrl);
    } catch {
      photo = null;
    }
  }

  if (photo) {
    const side = Math.min(photo.width || 160, photo.height || 160);
    const sourceX = Math.max(0, ((photo.width || side) - side) / 2);
    const sourceY = Math.max(0, ((photo.height || side) - side) / 2);
    context.drawImage(photo, sourceX, sourceY, side, side, 40, 140, 160, 160);
  } else {
    context.fillStyle = "#e2e8f0";
    context.fillRect(40, 140, 160, 160);
    context.fillStyle = "#475569";
    context.font = "600 56px sans-serif";
    context.textAlign = "center";
    context.fillText(getInitials(displayName) || "?", 120, 235);
    context.textAlign = "left";
  }

  const details = [
    `Name: ${displayName || "—"}`,
    `Room: ${roomLabel || "—"}`,
    `Purpose: ${pass.purpose || pass.reason || "—"}`,
    `Status: ${formatStatusLabel(pass.status)}`,
    `Out: ${formatDate(pass.validFrom)}`,
    `Expected return: ${formatDate(pass.expectedReturnAt)}`,
    `Valid until: ${formatDate(pass.validTo)}`,
  ];

  context.fillStyle = "#0f172a";
  context.font = "400 24px sans-serif";
  details.forEach((line, index) => {
    context.fillText(line, 230, 170 + index * 36);
  });

  if (qrToken) {
    try {
      const qrDataUrl = await QRCode.toDataURL(qrToken, {
        width: 512,
        margin: 1,
        errorCorrectionLevel: "M",
      });
      const qrImage = await loadImage(qrDataUrl);
      context.drawImage(qrImage, 270, 500, 260, 260);
    } catch {
      // QR generation/loading failed: still download the details.
    }
  }

  context.fillStyle = "#64748b";
  context.font = "400 20px sans-serif";
  context.textAlign = "center";
  context.fillText("Show this image at the campus gate.", IMAGE_WIDTH / 2, 820);
  context.textAlign = "left";

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Could not create pass image"))),
      "image/png",
    );
  });

  const filename = getPassDownloadFilename(pass);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);

  return filename;
}
