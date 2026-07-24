import "./globals.css";

export const metadata = {
  title: "Kiraya Khata — Shop Rent Register",
  description: "10 dukaan kirayedaron ka rent register aur receipt banane ka app",
};

export default function RootLayout({ children }) {
  return (
    <html lang="hi">
      {/* suppressHydrationWarning prevents false errors from browser extensions
          (e.g. Grammarly, ColorZilla) that inject attributes into <body> */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
