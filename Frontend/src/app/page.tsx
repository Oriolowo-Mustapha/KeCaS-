import { Hero } from "@/components/Hero";
import { CampusRouteMap } from "@/components/CampusRouteMap";
import { VerifySection } from "@/components/VerifySection";
import { SlipSection } from "@/components/SlipSection";
import { NoticesSection } from "@/components/NoticesSection";
import { CtaSection } from "@/components/CtaSection";
import { Footer } from "@/components/Footer";
import { getFares, getNotices, getRoutes } from "@/lib/server-data";
import styles from "./page.module.css";

export default async function Home() {
  const [routes, fares, notices] = await Promise.all([
    getRoutes(),
    getFares(),
    getNotices(),
  ]);

  return (
    <>
      <main className={styles.main} id="top">
        <Hero fares={fares ?? []} />
        <CampusRouteMap routes={routes ?? []} fares={fares ?? []} />
        <VerifySection />
        <SlipSection />
        <NoticesSection notices={notices} preview />
        <CtaSection fares={fares ?? []} />
      </main>
      <Footer />
    </>
  );
}
