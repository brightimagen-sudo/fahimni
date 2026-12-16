import { Studio } from "@/components/ui/Studio";
import type { Metadata, Viewport } from "next";
import { Aref_Ruqaa, Readex_Pro } from "next/font/google";
import "katex/dist/katex.min.css";
import "./globals.css";
import "./shelf.css";

// Readex Pro: a clear Arabic + Latin text face. Aref Ruqaa: the Ruq'ah hand students write notes in,
// used only for page numbers and headings.
const arabic = Readex_Pro({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

const display = Aref_Ruqaa({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-display",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "فَهِّمني — افهم محاضرتك الجامعية بالعربية",
    template: "%s | فَهِّمني",
  },
  description:
    "ارفع محاضرة PDF واحصل على شرح عربي لكل صفحة، وترجمة كاملة، وامتحان من محاضرتك، ومحادثة تجيب عن أسئلتك.",
  applicationName: "فَهِّمني",
  keywords: [
    "فهمني",
    "شرح محاضرات",
    "ملخص محاضرة",
    "مساعد دراسي",
    "ذكاء اصطناعي للطلاب",
    "ترجمة محاضرات",
    "PDF",
    "Fahimni",
    "AI study assistant",
  ],
  authors: [{ name: "Fahimni" }],
  creator: "Fahimni",
  openGraph: {
    title: "فَهِّمني — افهم محاضرتك الجامعية بالعربية",
    description:
      "شرح عربي لكل صفحة، ترجمة كاملة، وامتحان من محاضرتك.",
    locale: "ar_AR",
    type: "website",
    siteName: "فَهِّمني",
  },
  twitter: {
    card: "summary_large_image",
    title: "فَهِّمني — افهم محاضرتك الجامعية بالعربية",
    description:
      "شرح عربي لكل صفحة، ترجمة كاملة، وامتحان من محاضرتك.",
  },
  robots: {
    index: true,
    follow: true,
  },
  // يمنع إضافات/إعدادات "الوضع الداكن التلقائي" من قلب ألوان الموقع
  other: { "darkreader-lock": "" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#EEF0F5",
  colorScheme: "only light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${arabic.variable} ${display.variable} night`}
    >
      <body>{children}
        <Studio /></body>
    </html>
  );
}
