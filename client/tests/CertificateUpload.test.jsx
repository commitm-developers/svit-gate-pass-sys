import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CertificateUpload from "../src/features/profile/components/CertificateUpload.jsx";

describe("CertificateUpload", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:http://localhost/mock-preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  it("shows an image preview for PNG/JPG files and calls onChange", () => {
    const onChange = vi.fn();
    render(<CertificateUpload onChange={onChange} />);

    const input = screen.getByLabelText(/hostel certificate/i);
    const pngFile = new File(["img"], "receipt.png", { type: "image/png" });
    fireEvent.change(input, { target: { files: [pngFile] } });

    expect(onChange).toHaveBeenCalledWith(pngFile);
    expect(screen.getByAltText(/selected hostel certificate preview/i)).toHaveAttribute(
      "src",
      "blob:http://localhost/mock-preview",
    );
    expect(screen.getByText(/selected file: receipt\.png/i)).toBeInTheDocument();
  });

  it("shows a PDF preview iframe for PDF files and calls onChange", () => {
    const onChange = vi.fn();
    render(<CertificateUpload onChange={onChange} />);

    const input = screen.getByLabelText(/hostel certificate/i);
    const pdfFile = new File(["%PDF-1.4"], "hostel-letter.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [pdfFile] } });

    expect(onChange).toHaveBeenCalledWith(pdfFile);
    expect(screen.getByTitle(/selected hostel certificate pdf preview/i)).toHaveAttribute(
      "src",
      "blob:http://localhost/mock-preview",
    );
    expect(screen.getByText(/selected file: hostel-letter\.pdf/i)).toBeInTheDocument();
  });

  it("shows saved PDF inline viewer button when existingCertificate is a PDF", () => {
    render(
      <CertificateUpload
        existingCertificate={{
          url: "https://example.com/cert.pdf",
          mimeType: "application/pdf",
        }}
        viewUrl="/api/v1/profile/documents/hostelCertificate"
      />,
    );

    expect(
      screen.getByRole("button", { name: /view uploaded pdf certificate/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /update certificate/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /view uploaded pdf/i })).not.toBeInTheDocument();
  });

  it("shows a fallback error message when a saved image fails to load", () => {
    render(
      <CertificateUpload
        existingCertificate={{
          url: "https://example.com/missing.png",
          mimeType: "image/png",
        }}
      />,
    );

    fireEvent.error(screen.getByAltText(/uploaded hostel certificate/i));
    expect(screen.getByText(/document unavailable — please re-upload\./i)).toBeInTheDocument();
  });

  it("shows an error for unsupported file types without calling onChange", () => {
    const onChange = vi.fn();
    render(<CertificateUpload onChange={onChange} />);

    const input = screen.getByLabelText(/hostel certificate/i);
    const txtFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.change(input, { target: { files: [txtFile] } });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/must be a pdf, jpg, or png file/i)).toBeInTheDocument();
  });

  it("shows an error for files over 5 MB without calling onChange", () => {
    const onChange = vi.fn();
    render(<CertificateUpload onChange={onChange} />);

    const input = screen.getByLabelText(/hostel certificate/i);
    const bigFile = new File(["x"], "large.pdf", { type: "application/pdf" });
    Object.defineProperty(bigFile, "size", { value: 5 * 1024 * 1024 + 1 });
    fireEvent.change(input, { target: { files: [bigFile] } });

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(/5 mb or smaller/i)).toBeInTheDocument();
  });

  it("displays upload progress bar when isUploading is true", () => {
    render(<CertificateUpload isUploading uploadProgress={65} />);

    const progress = screen.getByRole("progressbar", { name: /certificate upload progress/i });
    expect(progress).toHaveAttribute("aria-valuenow", "65");
    expect(screen.getByText("65%")).toBeInTheDocument();
  });
});
