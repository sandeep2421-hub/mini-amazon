import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#05070e",
        slateDeep: "#0b1120",
      },
      backgroundImage: {
        "glass-gradient":
          "linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.02) 100%)",
        "radial-glow":
          "radial-gradient(circle at 20% 20%, rgba(56, 189, 248, 0.14), transparent 45%), radial-gradient(circle at 80% 10%, rgba(168, 85, 247, 0.14), transparent 40%), radial-gradient(circle at 50% 85%, rgba(16, 185, 129, 0.10), transparent 45%)",
      },
      boxShadow: {
        glass: "0 8px 32px 0 rgba(0, 0, 0, 0.45)",
        "glass-glow":
          "0 8px 32px 0 rgba(0, 0, 0, 0.5), 0 0 24px -4px rgba(56, 189, 248, 0.25)",
      },
      backdropBlur: {
        xs: "2px",
      },
    },
  },
  plugins: [],
};

export default config;
