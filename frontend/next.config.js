const fs = require("fs");
const path = require("path");

const withMDX = require("@next/mdx")({
  extension: /\.mdx?$/,
  options: {
    // If you use remark-gfm, you'll need to use next.config.mjs
    // as the package is ESM only
    // https://github.com/remarkjs/remark-gfm#install
    remarkPlugins: [],
    rehypePlugins: [],
    // If you use `MDXProvider`, uncomment the following line.
    // providerImportSource: "@mdx-js/react",
  },
});

// Only the files that exist, so the redirect and 404s under /images stay
// uncached.
const publicImages = fs
  .readdirSync(path.join(__dirname, "public/images"))
  .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  .join("|");

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["js", "jsx", "ts", "tsx", "md", "mdx"],
  reactStrictMode: true,
  turbopack: {},
  experimental: {
    // The proxy only redirects to canonical URLs, so a link has nothing to
    // learn from asking it ahead of the click: prefetch the page's code only.
    proxyPrefetch: "strict",
  },
  headers: async () => {
    return [
      {
        source: `/images/:file(${publicImages})`,
        // A day, not a year: these file names carry no content hash, so a
        // replaced image must still reach returning visitors.
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        // Rewritten by each build; a day-old list is fine in the footer.
        source: "/contributors.json",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        source: "/:icon(favicon\\.ico|apple-touch-icon(?:-precomposed)?\\.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
    ];
  },
  rewrites: async () => {
    return [
      {
        // iOS asks for this name first when a page is saved or previewed.
        source: "/apple-touch-icon-precomposed.png",
        destination: "/apple-touch-icon.png",
      },
    ];
  },
  redirects: async () => {
    return [
      {
        source: "/chrome",
        destination:
          "https://chromewebstore.google.com/detail/gopher-grades-past-grades/lhekbajaehiokcacoaeicphgdnmeaedp",
        permanent: true,
      },
      {
        source: "/firefox",
        destination:
          "https://addons.mozilla.org/en-US/firefox/addon/gophergrades/",
        permanent: true,
      },
      {
        source: "/social-coding",
        destination: "https://www.socialcoding.net/",
        permanent: true,
      },
      {
        source: "/ext",
        destination: "/firefox",
        permanent: false,
        has: [
          {
            type: "header",
            key: "User-Agent",
            value: "(.*Firefox.*)",
          },
        ],
      },
      {
        source: "/ext",
        destination: "/chrome",
        permanent: false,
      },
      {
        source: "/images/advert-small.png",
        destination: "/images/share-preview.png",
        permanent: false,
      },
      {
        source: "/prof/:profCode*",
        destination: "/inst/:profCode*",
        permanent: false,
      },
    ];
  },
};

module.exports = withMDX(nextConfig);
