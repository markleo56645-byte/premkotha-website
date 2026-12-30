/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["pg"],
  // Video/poster files live in separate storage + CDN later (see README).
  // Remote poster hosts can be allowed here when real posters are added.
  images: { remotePatterns: [{ protocol: "https", hostname: "**" }] },
};
export default nextConfig;
