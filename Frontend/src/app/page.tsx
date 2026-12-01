import { Hero } from "@/components/Hero";
import { CampusRouteMap } from "@/components/CampusRouteMap";
import { VerifySection } from "@/components/VerifySection";
import { SlipSection } from "@/components/SlipSection";
import { NoticesSection } from "@/components/NoticesSection";
import { CtaSection } from "@/components/CtaSection";
import { Footer } from "@/components/Footer";
import { getFares, getNotices, getRoutes } from "@/lib/server-data";
import { boardRows } from "@/lib/schemas";
import styles from "./page.module.css";

export default async function Home() {
  const [routes, fares, notices] = await Promise.all([
    getRoutes(),
    getFares(),
    getNotices(),
  ]);

  // The board joins the live routes with published fares; a route without a
  // fare shows "ask at the rank" rather than an invented amount.
  const rows = routes ? boardRows(routes, fares ?? []) : null;

  return (
    <>
      <main className={styles.main} id="top">
        <Hero rows={rows} />
        <CampusRouteMap routes={routes ?? []} fares={fares ?? []} />
        <VerifySection />
        <SlipSection />
        <NoticesSection notices={notices} preview />
        <CtaSection routes={routes} />
      </main>
      <Footer />
    </>
  );
}
