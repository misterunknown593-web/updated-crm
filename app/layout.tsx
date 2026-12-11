import Link from "next/link";
import "./globals.css";
export const metadata = {
  title: "Arceus CRM",
  description: "A secure, self-hosted CRM",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <header>
          <Link href="/" className="brand">
            Arceus CRM
          </Link>
          <nav>
            {[
              ["dashboard", "/", "Dashboard"],
              ["contacts", "/contacts", "Contacts"],
              ["follow-ups", "/followups", "Follow-ups"],
              ["scraper", "/scraper", "Scraper"],
              ["broadcast", "/broadcast", "Broadcast"],
              ["campaigns", "/campaigns", "Campaigns"],
              ["templates", "/templates", "Templates"],
              ["settings", "/settings", "Settings"],
            ].map(([id, href, label]) => (
              <Link key={id} data-testid={`nav-${id}`} href={href}>
                {label}
              </Link>
            ))}
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
