import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { NoticesSection } from "@/components/NoticesSection";
import { getNotices } from "@/lib/server-data";

export const metadata: Metadata = {
  title: "Service notices · KeCaS",
  description: "Current FUNAAB campus transport notices, route changes, and schedule updates.",
};

export default async function NoticesPage() {
  const notices = await getNotices();

  return (
    <>
      <main id="top">
        <NoticesSection notices={notices} />
      </main>
      <Footer />
    </>
  );
}
