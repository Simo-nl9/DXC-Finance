// PostCSS configuration for Vite + Tailwind
// This file is required so Tailwind's directives in `src/index.css` are
// processed into actual CSS during dev and build. Remove if not using Tailwind.
module.exports = {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
};
