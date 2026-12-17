/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#EFE9FD",
          600: "#6C32E1",
          700: "#5B25C9",
          950: "#06030E",
        },
        ink: "#14112B",
        body: "#3B3A56",
        muted: "#5F5E7A",
      },
      borderRadius: {
        card: "24px",
        control: "14px",
      },
    },
  },
  plugins: [],
};
