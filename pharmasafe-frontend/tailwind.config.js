// tailwind.config.js
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Pastel green scale — the ONLY accent family
        matcha: {
          50:  "#f3faf4",
          100: "#e3f4e6",
          200: "#c7e9cd",
          300: "#9dd7a7",
          400: "#6cbd7c",
          500: "#47a35b",
          600: "#358546",
          700: "#2b6b39",
          800: "#24552f",
          900: "#1e4628",
          950: "#0f2a17",
        },
        sage: {
          50:  "#f6f8f5",
          100: "#eaefe8",
          200: "#d5ded1",
          300: "#b3c3ac",
          400: "#8aa180",
          500: "#6b8460",
          600: "#54694b",
          700: "#42533c",
          800: "#374432",
          900: "#2f3a2c",
        },
        cream: {
          50:  "#fcfdfb",
          100: "#f7faf6",
          200: "#eef4ec",
        },
      },
      fontFamily: {
        display: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"Nunito"', "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 8px 30px -12px rgba(53, 133, 70, 0.18)",
        leaf: "0 20px 60px -25px rgba(53, 133, 70, 0.35)",
      },
      keyframes: {
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-10px)" },
        },
        "fade-up": {
          from: { opacity: "0", transform: "translateY(24px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        "soft-pulse": {
          "0%,100%": { opacity: "0.5", transform: "scale(1)" },
          "50%": { opacity: "0.85", transform: "scale(1.05)" },
        },
        sway: {
          "0%,100%": { transform: "translateX(0)" },
          "50%": { transform: "translateX(8px)" },
        },
      },
      animation: {
        float: "float 6s ease-in-out infinite",
        "fade-up": "fade-up .8s cubic-bezier(.22,.9,.3,1.15) both",
        "soft-pulse": "soft-pulse 8s ease-in-out infinite",
        sway: "sway 7s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};