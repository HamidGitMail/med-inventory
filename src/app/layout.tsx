import type { Metadata, Viewport } from"next";
import { Inter, DM_Sans, DM_Serif_Display } from"next/font/google";
import"./globals.css";
import { GuideProvider } from"@/components/guide/guide-provider";
import { HelpProvider } from"@/components/help/help-context";
import { HelpPanel } from"@/components/help/help-panel";

const inter = Inter({
 variable:"--font-inter",
 subsets: ["latin"],
});

const dmSans = DM_Sans({
 variable:"--font-dm-sans",
 subsets: ["latin"],
 weight: ["400","500","600","700"],
});

const dmSerif = DM_Serif_Display({
 variable:"--font-dm-serif",
 subsets: ["latin"],
 weight:"400",
});

export const metadata: Metadata = {
 title: {
 default:"HissaabBook",
 template:"%s · HissaabBook",
 },
 description:"Shop accounting for items, invoices, bills and payments.",
 manifest:"/manifest.json",
 appleWebApp: { capable: true, statusBarStyle:"default", title:"HissaabBook" },
};

export const viewport: Viewport = {
 themeColor: [
 { media:"(prefers-color-scheme: light)", color:"#EEF3F2" },
 { media:"(prefers-color-scheme: dark)", color:"#0F1716" },
 ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
 return (
 <html
 lang="en"
 className={`${inter.variable} ${dmSans.variable} ${dmSerif.variable} h-full antialiased`}
 suppressHydrationWarning
 >
 <body className="flex min-h-full flex-col font-sans text-[#1C2B35]">
 <HelpProvider>
 <GuideProvider>
 {children}
 </GuideProvider>
 <HelpPanel />
 </HelpProvider>
 <script dangerouslySetInnerHTML={{ __html: `document.cookie="tz="+Intl.DateTimeFormat().resolvedOptions().timeZone+";path=/;max-age=31536000";if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js")` }} />
 </body>
 </html>
 );
}
