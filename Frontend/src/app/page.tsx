import { Hero } from "@/components/Hero";
import { CampusRouteMap } from "@/components/CampusRouteMap";
import { VerifySection } from "@/components/VerifySection";
import { SlipSection } from "@/components/SlipSection";
import { NoticesSection } from "@/components/NoticesSection";
import { CtaSection } from "@/components/CtaSection";
import { Footer } from "@/components/Footer";
import { FadeIn } from "@/components/ui/MotionPrimitives";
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
        <FadeIn>
          <CampusRouteMap routes={routes ?? []} fares={fares ?? []} />
        </FadeIn>
        <FadeIn delay={0.04}>
          <VerifySection />
        </FadeIn>
        <FadeIn delay={0.04}>
          <SlipSection />
        </FadeIn>
        <FadeIn delay={0.04}>
          <NoticesSection notices={notices} preview />
        </FadeIn>
        <FadeIn delay={0.04}>
          <CtaSection fares={fares ?? []} />
        </FadeIn>
      </main>
      <Footer />
    </>
  );
}
