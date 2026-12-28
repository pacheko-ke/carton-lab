import { ImageResponse } from "next/og";

export const alt =
  "PackStudio turns package dimensions into carton keylines and box dielines.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "#f8fafc",
          backgroundColor: "#0b1020",
          backgroundImage:
            "radial-gradient(circle at 82% 36%, #29345a 0, #0b1020 48%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 46,
              height: 46,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              backgroundColor: "#b6ef66",
              color: "#0b1020",
              fontSize: 27,
              fontWeight: 800,
            }}
          >
            P
          </div>
          <span style={{ fontSize: 28, fontWeight: 700 }}>PackStudio</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <div
            style={{
              width: 610,
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >
            <div
              style={{
                color: "#b6ef66",
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 3,
              }}
            >
              CARTON KEYLINE &amp; BOX DIELINE STUDIO
            </div>
            <div
              style={{
                fontSize: 58,
                lineHeight: 1.12,
                fontWeight: 700,
                letterSpacing: -2,
              }}
            >
              From dimensions to production-ready keylines.
            </div>
            <div style={{ color: "#cbd5e1", fontSize: 22 }}>
              Design, customize, and export PDF, SVG, or DXF.
            </div>
          </div>
          <div
            style={{
              width: 300,
              height: 250,
              marginTop: 38,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "2px solid #4b5670",
              borderRadius: 18,
              backgroundColor: "#121a2c",
              transform: "rotate(-5deg)",
            }}
          >
            <div
              style={{
                width: 204,
                height: 128,
                display: "flex",
                border: "3px solid #b6ef66",
              }}
            >
              <div style={{ flex: 1, borderRight: "2px dashed #94a3b8" }} />
              <div style={{ flex: 1, borderRight: "2px dashed #94a3b8" }} />
              <div style={{ flex: 1, borderRight: "2px dashed #94a3b8" }} />
              <div style={{ flex: 1 }} />
            </div>
          </div>
        </div>
        <div style={{ color: "#94a3b8", fontSize: 18 }}>
          PACKAGING DESIGN · PDF · SVG · DXF
        </div>
      </div>
    ),
    { ...size },
  );
}
