export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/_next/static/", "/_next/image"],
        disallow: [
          "/api/",
          "/admin/",
          "/_error/",
          "/unsubscribe",
          "/feedback",
          "/campaigns/",
        ],
      },
    ],
    sitemap: "https://www.skillyards.in/sitemap.xml",
  };
}
