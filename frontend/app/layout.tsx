import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

const title = "Talk to Your Data — CSV Signal Lab";
const description = "Explore a sample or upload a CSV. Review cleaning, ask questions in plain English, inspect the SQL and forecast monthly totals.";

export const metadata = {
  metadataBase: new URL(process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://localhost:3000")),
  title, description,
  openGraph: { title, description, type: "website", siteName: "Talk to Your Data", url: "/" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
