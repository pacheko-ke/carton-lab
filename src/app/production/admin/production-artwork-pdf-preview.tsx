"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

const PDF_OPTIONS = { withCredentials: true };

export default function ProductionArtworkPdfPreview({
  src,
  downloadUrl,
  zoom = 100,
  fitViewport = false,
}: {
  src: string;
  downloadUrl: string;
  zoom?: number;
  fitViewport?: boolean;
}) {
  const viewerRef = useRef<HTMLDivElement>(null);
  const [pageWidth, setPageWidth] = useState(720);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [pageAspectRatio, setPageAspectRatio] = useState(1);
  const [viewerSize, setViewerSize] = useState({ width: 720, height: 360 });

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        const maxWidth = fitViewport ? 1800 : 900;
        const width = Math.max(
          180,
          Math.floor(Math.min(maxWidth, entry.contentRect.width - 12)),
        );
        setViewerSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
        setPageWidth(fitViewport
          ? Math.max(180, Math.floor(Math.min(width, entry.contentRect.height * pageAspectRatio - 12)))
          : width);
      }
    });
    observer.observe(viewer);

    return () => observer.disconnect();
  }, [fitViewport, pageAspectRatio]);

  return (
    <div
      aria-label="PDF artwork preview"
      className="production-artwork-pdf-preview"
    >
      <div className="production-artwork-pdf-canvas" ref={viewerRef}>
        <Document
          className="production-artwork-pdf-document"
          error={(
            <p className="production-artwork-pdf-error" role="alert">
              Could not render the PDF preview.{" "}
              <a download href={downloadUrl}>Download attached artwork</a>
            </p>
          )}
          file={src}
          loading={<p className="production-chart-empty" role="status">Loading PDF artwork…</p>}
          onLoadSuccess={(pdf) => {
            setPageCount(pdf.numPages);
            setPageNumber(1);
            void pdf.getPage(1).then((page) => {
              const viewport = page.getViewport({ scale: 1 });
              const aspectRatio = viewport.width / viewport.height;
              setPageAspectRatio(aspectRatio);
              if (fitViewport) {
                setPageWidth(Math.max(
                  180,
                  Math.floor(Math.min(
                    viewerSize.width - 12,
                    viewerSize.height * aspectRatio - 12,
                  )),
                ));
              }
            }).catch((error: unknown) => {
              console.error("Could not measure the artwork PDF page:", error);
            });
          }}
          options={PDF_OPTIONS}
          suspense={false}
        >
          {pageCount > 0 && (
            <Page
              pageNumber={pageNumber}
              renderAnnotationLayer={false}
              renderTextLayer={false}
              scale={zoom / 100}
              width={pageWidth}
            />
          )}
        </Document>
      </div>
      {pageCount > 1 && (
        <nav aria-label="PDF pages" className="production-artwork-pdf-controls">
          <button
            aria-label="First PDF page"
            className="production-table-action"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber(1)}
            type="button"
          >
            First
          </button>
          <button
            aria-label="Previous PDF page"
            className="production-table-action"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((current) => current - 1)}
            type="button"
          >
            Previous
          </button>
          <span aria-live="polite">Page {pageNumber} of {pageCount}</span>
          <button
            aria-label="Next PDF page"
            className="production-table-action"
            disabled={pageNumber >= pageCount}
            onClick={() => setPageNumber((current) => current + 1)}
            type="button"
          >
            Next
          </button>
          <button
            aria-label="Last PDF page"
            className="production-table-action"
            disabled={pageNumber >= pageCount}
            onClick={() => setPageNumber(pageCount)}
            type="button"
          >
            Last
          </button>
        </nav>
      )}
    </div>
  );
}
