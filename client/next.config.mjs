/** @type {import('next').NextConfig} */
const isProduction = process.env.NODE_ENV === "production";
const backendUrl = process.env.BACKEND_URL || (isProduction ? "" : "http://localhost:4000");
let backendOrigin;

if (!backendUrl) {
  throw new Error("BACKEND_URL is required for production builds; set it to the deployed backend's HTTPS origin.");
}

try {
  const parsedBackendUrl = new URL(backendUrl);
  const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(parsedBackendUrl.hostname);
  if (
    !["http:", "https:"].includes(parsedBackendUrl.protocol) ||
    parsedBackendUrl.username ||
    parsedBackendUrl.password ||
    parsedBackendUrl.pathname !== "/" ||
    parsedBackendUrl.search ||
    parsedBackendUrl.hash ||
    (isProduction && (parsedBackendUrl.protocol !== "https:" || isLocalHost))
  ) {
    throw new Error("invalid origin");
  }
  backendOrigin = parsedBackendUrl.origin;
} catch {
  throw new Error("BACKEND_URL must be a backend origin; production builds require a public HTTPS URL.");
}

const nextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendOrigin}/api/:path*`,
      },
    ];
  },
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: "inline",
  },
  allowedDevOrigins: [
    "*.ngrok-free.app",
    "*.ngrok-free.dev",
    "*.ngrok.io",
    "*.ngrok.app",
  ],
};

export default nextConfig;
