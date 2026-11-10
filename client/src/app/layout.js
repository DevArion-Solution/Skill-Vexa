import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PublicOnly from "@/components/PublicOnly";
import ApiErrorNotice from "@/components/ApiErrorNotice";
import { siteConfig } from "@/config/SiteConfig";
import { SiteConfigProvider } from "@/providers/SiteConfigProvider";

export const metadata = {
  title: `${siteConfig.name} — Learn Skills. Build Your Future.`,
  description: siteConfig.tagline,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full min-w-0 flex flex-col bg-white text-[#0F172A]">
        <SiteConfigProvider>
          <PublicOnly>
            <Header />
          </PublicOnly>
          <div className="min-w-0 flex-grow">{children}</div>
          <ApiErrorNotice />
          <PublicOnly>
            <Footer />
          </PublicOnly>
        </SiteConfigProvider>
      </body>
    </html>
  );
}
