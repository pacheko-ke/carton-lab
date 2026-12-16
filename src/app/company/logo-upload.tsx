"use client";

import { useState } from "react";

const MAX_LOGO_BYTES = 250 * 1024;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"];

export default function CompanyLogoUpload() {
  const [status, setStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  async function uploadLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setStatus("");
    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_LOGO_BYTES) {
      setStatus("Choose a PNG, JPEG, WebP or SVG logo under 250 KB.");
      input.value = "";
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.set("file", file);
      const response = await fetch("/api/company/logo", { method: "POST", body: formData });
      const responseText = await response.text();
      let result: { url?: string; error?: string };
      try {
        result = JSON.parse(responseText) as { url?: string; error?: string };
      } catch {
        throw new Error(`Logo upload failed (server returned ${response.status} without a valid response).`);
      }
      if (!response.ok || !result.url) throw new Error(result.error || "Logo upload failed.");
      setStatus("Logo uploaded and saved to your company profile.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Logo upload failed.");
    } finally {
      setUploading(false);
      input.value = "";
    }
  }

  return (
    <label className="account-profile-field" htmlFor="company-logo-file">
      Upload company logo
      <input
        accept="image/png,image/jpeg,image/webp"
        disabled={uploading}
        id="company-logo-file"
        onChange={uploadLogo}
        type="file"
      />
      <span>{status || "PNG, JPEG or WebP. Maximum 250 KB."}</span>
    </label>
  );
}
