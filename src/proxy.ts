import { auth } from "@/auth";

export const proxy = auth;

export const config = {
  matcher: [
    "/studio/:path*",
    "/app/:path*",
    "/packstudio/:path*",
    "/cartonlab/:path*",
  ],
};
